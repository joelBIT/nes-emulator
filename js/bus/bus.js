import { ppu } from '../ppu/ppu.js';
import { cpu } from '../cpu/cpu.js';
import { DMA } from './dma.js';
import { SystemClock } from "./systemClock.js";
import { FrameCounter } from "../apu/frameCounter.js";

/**
 * A bus is used for communication between NES components such as CPU, Memory, and PPU (i.e., the communication that
 * takes place within the actual NES console). When a cartridge has been inserted into the console, the bus is used for
 * communicating with the cartridge as well.
 */
export class Bus {
  controllerState = new Uint8Array(2);        // Internal cache of controller state
  CONTROLLER_1 = 0;
  CONTROLLER_2 = 1;
  writes = [];                                // Contain writes made by the CPU to the APU
  dma = new DMA();
  systemClock = new SystemClock();
  frameCounter = new FrameCounter();
  dmcSampleAddress = 0;                       // Last values written to $4012 and $4013
  dmcSampleLength = 0;

  // NES components
  cpu;
  ppu;
  cartridge;
  controllers = [];
  internalRAM = new Uint8Array(0x800);

  constructor(cpu, ppu) {
    this.cpu = cpu;
    this.ppu = ppu;
    this.cpu.connectBus(this);
  }

  insertCartridge(cartridge) {
    this.cartridge = cartridge;
    this.ppu.connectCartridge(cartridge);
  }

  addController(controller) {
    this.controllers.push(controller);
  }

  hasController() {
    return this.controllers.length > 0;
  }

  clock() {
    this.writes = [];
    
    ppu.clock();

    // The PPU is capable of emitting an interrupt to indicate the vertical blanking period has been entered. If it has, the irq is sent to the CPU.
    if (this.ppu.isNMI()) {
      this.ppu.clearNMI();
      cpu.invokeNMI();
    }

    if (this.ppu.nmiCancelled) {
      this.ppu.nmiCancelled = false;
      cpu.cancelNMI();
    }

    // Some mappers count CPU cycles to time their IRQ. The mapper divides these PPU ticks by 3, also during DMA.
    const mapper = this.cartridge.getMapper();
    if (mapper.hasCycleCounter()) {
      mapper.tickCycleCounter();
    }

    if (this.systemClock.isTimeToClockCPU()) {
      this.frameCounter.clock();      // Keeps running while DMA halts the CPU
      if (this.dma.isTransfer()) {
        if (this.dma.isDummy()) {
          if (this.systemClock.isTimeToAllowDMA()) {
            this.dma.setDummy(false);
          }
        } else {
          if (this.systemClock.isTimeToReadBus()) {
            this.dma.setData(this.read((this.dma.getPage() << 8) | this.dma.getAddress()));
          } else {
            this.write(0x2004, this.dma.getData());
            this.dma.incrementAddress();
            if (this.dma.isWrapping()) {
              this.dma.endTransfer();
            }
          }
        }
      } else {
        // The mapper and frame counter hold the IRQ line until acknowledged. The CPU polls it during each instruction.
        cpu.setIRQLine(this.cartridge.irqState() || this.frameCounter.irq);
        cpu.clock();
      }
    }

    this.systemClock.increment();
    return this.writes;
  }

  /**
   *  The RAM is addressed within an 8-kilobyte range. Every 2 kilobyte is mirrored. The CPU invokes this read(..) method.
   */
  read(address) {
    if (address >= 0x0000 && address <= 0x1FFF) {
      return this.internalRAM[address & 0x07FF];
    } else if (address >= 0x2000 && address <= 0x3FFF) {
      return this.ppu.readRegister(address & 0x0007);          // PPU Address range, mirrored every 8
    } else if (address === 0x4015) {
      return this.frameCounter.readStatus();
    } else if (address === 0x4016) {
      const data = (this.controllerState[this.CONTROLLER_1] & 0x80) >> 7;
      this.controllerState[this.CONTROLLER_1] <<= 1;      // Read out the MSB of the controller status word
      return data;
    } else if (address === 0x4017) {
      const data = (this.controllerState[this.CONTROLLER_2] & 0x80) >> 7;
      this.controllerState[this.CONTROLLER_2] <<= 1;      // Read out the MSB of the controller status word
      return data;
    } else if (address >= 0x6000) {
      return this.cartridge.readByCPU(address);
    }
  }

  /**
   *  The RAM is addressed within an 8-kilobyte range even though there are only 2 kilobytes available. Every 2 kilobyte
   *  is mirrored. The CPU invokes this write(..) method.
   */
  write(address, data) {
    if (address >= 0x0000 && address <= 0x1FFF) {
      this.internalRAM[address & 0x07FF] = data;
    } else if (address >= 0x2000 && address <= 0x3FFF) {    // PPU Address range. The PPU only has 8 primary registers and these are repeated throughout this range.
      this.ppu.writeRegister(address & 0x0007, data);          // bitwise AND operation to mask the bottom 3 bits, which is the equivalent of addr % 8.
    } else if ((address >= 0x4000 && address <= 0x4013) || address === 0x4015) {
      const write = {address: address, data: data};
      if (address === 0x4012) {
        this.dmcSampleAddress = data;
      } else if (address === 0x4013) {
        this.dmcSampleLength = data;
      } else if (address === 0x4015 && (data & 0x10)) {
        write.sample = this.readDMCSample();
      }
      this.writes.push(write);      // Postpone write to the APU
    } else if (address === 0x4014) {
      this.dma.enableTransfer(data);
    } else if (address === 0x4016) {
      if (this.controllers[this.CONTROLLER_1].getActiveButton()) {
        this.controllerState[this.CONTROLLER_1] = this.controllers[this.CONTROLLER_1].getActiveButton();
      }
      if (this.controllers[this.CONTROLLER_2].getActiveButton()) {
        this.controllerState[this.CONTROLLER_2] = this.controllers[this.CONTROLLER_2].getActiveButton();
      }
    } else if (address === 0x4017) {
      this.frameCounter.write(data, this.systemClock.isTimeToReadBus());
    } else if (address >= 0x6000) {
      this.cartridge.writeByCPU(address, data);
    }
  }

  /**
   *  The DMC runs in the audio thread, which cannot read cartridge memory. Its sample is therefore read here, from the
   *  banks that are switched in when the game starts it, and sent along with the write that starts it.
   */
  readDMCSample() {
    const start = 0xC000 + this.dmcSampleAddress * 64;
    const sample = new Uint8Array(this.dmcSampleLength * 16 + 1);
    for (let i = 0; i < sample.length; i++) {
      const address = start + i;
      sample[i] = this.read(address > 0xFFFF ? address - 0x8000 : address);    // Wraps from $FFFF to $8000
    }
    return sample;
  }

  reset() {
    this.cartridge.reset();
    this.cpu.reset();
    this.ppu.reset();
    this.dma.reset();
    this.frameCounter.reset();
    this.dmcSampleAddress = this.dmcSampleLength = 0;
    for (let i = 0; i < this.controllers.length; i++) {
      this.controllers[i].reset();
    }
    this.systemClock.reset();
    this.internalRAM = new Uint8Array(2048);
  }
}
