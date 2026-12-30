import { Region } from "../region.js";
import { ppu } from '../ppu/ppu.js';
import { cpu } from '../cpu/cpu.js';
import { DMA } from './dma.js';
import { SystemClock } from "./systemClock.js";
import { FrameCounter } from "../apu/frameCounter.js";
import { ApuStatus } from "../apu/apuStatus.js";

const DMC_PAGES = [0x8000, 0xC000, 0xE000];     // The parts of cartridge memory the DMC can reach

/**
 * A bus is used for communication between NES components such as CPU, Memory, and PPU (i.e., the communication that
 * takes place within the actual NES console). When a cartridge has been inserted into the console, the bus is used for
 * communicating with the cartridge as well.
 */
export class Bus {
  controllerState = new Uint8Array(2);        // Internal cache of controller state
  CONTROLLER_1 = 0;
  CONTROLLER_2 = 1;
  strobe = false;                             // Bit 0 of the last $4016 write
  writes = [];                                // Contain writes made by the CPU to the APU
  cpuCycle = 0;                               // CPU cycles since reset, the timestamp of those writes
  dma = new DMA();
  systemClock = new SystemClock();
  frameCounter = new FrameCounter();
  apuStatus = new ApuStatus();
  dmcEnabled = false;                         // Bit 4 of the last $4015 write
  dmcSources = [];                            // Where the DMC's copy of cartridge memory was taken from, per 4 KB
  dmcPages = [];                              // The bytes of that copy, per 8 KB page
  stallCycles = 0;                            // CPU cycles left to wait for the DMC to read a sample byte
  openBus = 0;                                // The last value on the CPU's data bus, read where nothing drives it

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
    this.ppu.setRegion(cartridge.region);
    this.systemClock.setRegion(cartridge.region);
    this.frameCounter.setRegion(cartridge.region);
    this.apuStatus.setRegion(cartridge.region);
  }

  addController(controller) {
    this.controllers.push(controller);
  }

  hasController() {
    return this.controllers.length > 0;
  }

  clock() {
    if (this.writes.length > 0) {      // A new array only when the last one was used, this runs for every dot
      this.writes = [];
    }
    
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

    // Some mappers count CPU cycles to time their IRQ. The mapper divides these ticks by 3, also during DMA. On NTSC
    // there is one for each dot. PAL has 3.2 dots to a CPU cycle, so there all three are given along with the CPU.
    const mapper = this.cartridge.getMapper();
    const tickEachDot = this.systemClock.region === Region.NTSC;
    if (tickEachDot && mapper.hasCycleCounter()) {
      mapper.tickCycleCounter();
    }

    if (this.systemClock.isTimeToClockCPU()) {
      if (!tickEachDot && mapper.hasCycleCounter()) {
        for (let i = 0; i < 3; i++) {
          mapper.tickCycleCounter();
        }
      }
      this.frameCounter.clock();      // Keeps running while DMA halts the CPU
      this.apuStatus.clock(this.frameCounter.halfFrame);
      if (this.apuStatus.fetched) {
        // Usually 4 cycles. During OAM DMA it costs 2, which also keeps that DMA's reads and writes on their cycles.
        this.stallCycles = this.dma.isTransfer() ? 2 : 4;
      }
      if (this.stallCycles > 0) {
        this.stallCycles--;
      } else if (this.dma.isTransfer()) {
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
        // The mapper, frame counter and DMC hold the IRQ line until acknowledged. The CPU polls it during each instruction.
        cpu.setIRQLine(this.cartridge.irqState() || this.frameCounter.irq || this.apuStatus.irq);
        cpu.clock();
      }
    }

    if (this.systemClock.isTimeToClockCPU()) {
      for (const write of this.writes) {
        write.cycle = this.cpuCycle;
      }
      this.cpuCycle++;
    }

    this.systemClock.increment();
    return this.writes;
  }

  /**
   *  The RAM is addressed within an 8-kilobyte range. Every 2 kilobyte is mirrored. The CPU invokes this read(..) method.
   */
  read(address) {
    if (address === 0x4015) {
      // Inside the CPU, so the data bus is neither driving bit 5 nor changed by the read
      return this.apuStatus.readStatus() | this.frameCounter.readStatus() | (this.openBus & 0x20);
    }

    let data;       // Stays undefined where nothing answers
    if (address >= 0x0000 && address <= 0x1FFF) {
      data = this.internalRAM[address & 0x07FF];
    } else if (address >= 0x2000 && address <= 0x3FFF) {
      data = this.ppu.readRegister(address & 0x0007);          // PPU Address range, mirrored every 8
    } else if (address === 0x4016) {
      data = this.readController(this.CONTROLLER_1);
    } else if (address === 0x4017) {
      data = this.readController(this.CONTROLLER_2);
    } else if (address >= 0x4020) {
      data = this.cartridge.readByCPU(address);
    }
    this.openBus = data ?? this.openBus;
    return this.openBus;
  }

  /**
   * Reads out the MSB of the controller status word. Ones are shifted in, so reads after the eighth return 1. While the
   * strobe is high the controller keeps reloading the word, so every read returns the A button as it is now. A
   * controller only drives the low bits, the top three keep what was on the bus.
   */
  readController(port) {
    if (this.strobe) {
      this.latchController(port);
    }
    const bit = (this.controllerState[port] & 0x80) >> 7;
    this.controllerState[port] = (this.controllerState[port] << 1) | 1;
    return (this.openBus & 0xE0) | bit;
  }

  latchController(port) {
    this.controllerState[port] = this.controllers[port].getActiveButton();
  }

  /**
   *  The RAM is addressed within an 8-kilobyte range even though there are only 2 kilobytes available. Every 2 kilobyte
   *  is mirrored. The CPU invokes this write(..) method.
   *
   *  followsWrite is true for a write made on the cycle right after another write to the same address.
   */
  write(address, data, followsWrite = false) {
    this.openBus = data;
    if (address >= 0x0000 && address <= 0x1FFF) {
      this.internalRAM[address & 0x07FF] = data;
    } else if (address >= 0x2000 && address <= 0x3FFF) {    // PPU Address range. The PPU only has 8 primary registers and these are repeated throughout this range.
      this.ppu.writeRegister(address & 0x0007, data);          // bitwise AND operation to mask the bottom 3 bits, which is the equivalent of addr % 8.
    } else if ((address >= 0x4000 && address <= 0x4013) || address === 0x4015) {
      this.apuStatus.write(address, data);
      const write = {address: address, data: data};
      if (address === 0x4015) {
        this.dmcEnabled = (data & 0x10) !== 0;
        if (this.dmcEnabled) {
          write.pages = this.changedDMCPages(true);
        }
      }
      this.writes.push(write);      // Postpone write to the APU
    } else if (address === 0x4014) {
      this.dma.enableTransfer(data);
    } else if (address === 0x4016) {
      const strobe = (data & 0x01) !== 0;
      if (strobe || this.strobe) {      // The buttons held as the strobe goes low are the ones that get read out
        this.latchController(this.CONTROLLER_1);
        this.latchController(this.CONTROLLER_2);
      }
      this.strobe = strobe;
    } else if (address === 0x4017) {
      this.frameCounter.write(data, this.systemClock.isTimeToReadBus());
      this.writes.push({address: address, data: data});     // The APU in the audio thread follows the same sequence
    } else if (address >= 0x4020) {     // Cartridge space, some mappers have registers low in it
      this.cartridge.writeByCPU(address, data, followsWrite);
      const soundWrite = this.cartridge.getMapper().soundWrite(address, data);
      if (soundWrite) {
        this.writes.push(soundWrite);     // For the channels in the audio thread
      }
      if (this.dmcEnabled) {      // The write may have switched banks under a sample that is playing
        const pages = this.changedDMCPages();
        if (pages.length > 0) {
          this.writes.push({address: 0x5001, pages: pages});
        }
      }
    }
  }

  /**
   *  The DMC runs in the audio thread, which cannot read cartridge memory, so it keeps a copy. This returns the 8 KB
   *  pages that have changed since they were last sent. Samples start in $C000-$FFFF and can wrap to $8000. Mappers
   *  switch banks as small as 4 KB, so both halves of a page are checked.
   *
   *  @param checkRAM   also compare the contents of pages in cartridge RAM, which change without any bank switch
   */
  changedDMCPages(checkRAM = false) {
    const pages = [];
    DMC_PAGES.forEach((address, i) => {
      const low = this.dmcSource(address);
      const high = this.dmcSource(address + 0x1000);
      const switched = low !== this.dmcSources[2 * i] || high !== this.dmcSources[2 * i + 1];
      if (!switched && !(checkRAM && (low < -1 || high < -1))) {
        return;
      }
      this.dmcSources[2 * i] = low;
      this.dmcSources[2 * i + 1] = high;
      const bytes = new Uint8Array(0x2000);
      for (let offset = 0; offset < bytes.length; offset++) {
        bytes[offset] = this.cartridge.readByCPU(address + offset);   // Not a CPU read, the data bus is left alone
      }
      if (switched || bytes.some((byte, offset) => byte !== this.dmcPages[i][offset])) {
        this.dmcPages[i] = bytes;
        pages.push({address, bytes});
      }
    });
    return pages;
  }

  /**
   *  @returns {number}   where an address is read from: an offset in program ROM, -1 for nothing, or below -1 for an
   *                      offset in cartridge RAM
   */
  dmcSource(address) {
    const mapper = this.cartridge.getMapper();
    const ramOffset = mapper.mapProgramRAM(address);
    return ramOffset >= 0 ? -2 - ramOffset : mapper.mapReadByCPU(address);
  }

  reset() {
    this.cartridge.reset();
    this.cpu.reset();
    this.ppu.reset();
    this.dma.reset();
    this.frameCounter.reset();
    this.apuStatus.reset();
    this.dmcEnabled = false;
    this.dmcSources = [];
    this.dmcPages = [];
    this.stallCycles = 0;
    this.openBus = 0;
    this.strobe = false;
    this.controllerState.fill(0);     // Otherwise what the last game had not read out is left for the next one
    this.cpuCycle = 0;
    for (let i = 0; i < this.controllers.length; i++) {
      this.controllers[i].reset();
    }
    this.systemClock.reset();
    this.internalRAM = new Uint8Array(2048);
  }
}
