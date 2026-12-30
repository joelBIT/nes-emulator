import { BankedMapper } from "./bankedMapper.js";
import { MIRROR_MODES } from "./bankedMapper.js";
import { VrcIrq } from "./vrcIrq.js";

/**
 * Mappers 21, 22, 23 and 25 are Konami's VRC2 and VRC4. The chips have two register select inputs, which each board
 * connects to different address lines. A submapper tells which, and without one both of a mapper's wirings are decoded,
 * as the VRC4.
 *
 * CPU $6000-$7FFF: 8 KB PRG RAM (optional)
 * CPU $8000-$9FFF: 8 KB PRG ROM bank, switchable or fixed to the second last bank (VRC4)
 * CPU $A000-$BFFF: 8 KB switchable PRG ROM bank
 * CPU $C000-$DFFF: 8 KB PRG ROM bank, fixed to the second last bank or switchable (VRC4)
 * CPU $E000-$FFFF: 8 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$1FFF: Eight 1 KB switchable CHR ROM banks
 *
 * Mapper 21 is the VRC4a and VRC4c.
 *
 * Example games:
 *
 * Wai Wai World 2
 * Ganbare Goemon Gaiden 2
 */
export class MapperTwentyOne extends BankedMapper {
  id = 21;
  select0;                // The address lines that are the chip's A0, and A1
  select1;
  isVRC2;
  characterShift = 0;
  submapper;
  irq = new VrcIrq();

  characterRegister = new Array(8);
  programRegister = 0;
  swapMode = false;
  latch = 0;              // The VRC2's one bit at $6000

  constructor(programBanks, characterBanks, submapper = 0) {
    super(programBanks, characterBanks);
    this.submapper = submapper;
    this.isVRC2 = false;
    // VRC4a: A1 and A2, VRC4c: A6 and A7
    this.select0 = submapper === 1 ? 0x02 : (submapper === 2 ? 0x40 : 0x42);
    this.select1 = submapper === 1 ? 0x04 : (submapper === 2 ? 0x80 : 0x84);
  }

  getId() {
    return this.id;
  }

  /**
   * $8000: PRG bank, $9000: mirroring, $9002: PRG swap mode (VRC4), $A000: PRG bank
   * $B000-$E003: CHR banks, each in two halves
   * $F000-$F003: IRQ latch low, latch high, control, acknowledge (VRC4)
   */
  mapWriteByCPU(address, data) {
    if (address < 0x8000) {
      if (address < 0x7000) {
        this.latch = data & 0x01;
      }
      return;
    }
    const register = (address & this.select0 ? 1 : 0) | (address & this.select1 ? 2 : 0);
    switch (address & 0xF000) {
      case 0x8000:
        this.programRegister = data & 0x1F;
        this.updateProgramBanks();
        break;
      case 0x9000:
        if (this.isVRC2) {
          this.mirrorMode = MIRROR_MODES[data & 0x01];
        } else if (register < 2) {
          // Without a submapper a VRC2 game is taken for a VRC4 one, and Wai Wai World writes $FF here
          if (this.submapper !== 0 || data !== 0xFF) {
            this.mirrorMode = MIRROR_MODES[data & 0x03];
          }
        } else {
          this.swapMode = (data & 0x02) !== 0;
          this.updateProgramBanks();
        }
        break;
      case 0xA000:
        this.programBank[1] = data & 0x1F;
        break;
      case 0xF000:
        if (!this.isVRC2) {
          this.writeIrqRegister(register, data);
        }
        break;
      default: {
        const slot = ((address >> 12) - 0xB) * 2 + (register >> 1);
        const bank = this.characterRegister[slot];
        this.characterRegister[slot] = register & 0x01
            ? (bank & 0x0F) | ((data & (this.isVRC2 ? 0x0F : 0x1F)) << 4)
            : (bank & 0x1F0) | (data & 0x0F);
        this.characterBank[slot] = this.characterRegister[slot] >> this.characterShift;
      }
    }
  }

  writeIrqRegister(register, data) {
    if (register === 0) {
      this.irq.latch = (this.irq.latch & 0xF0) | (data & 0x0F);
    } else if (register === 1) {
      this.irq.latch = (this.irq.latch & 0x0F) | ((data & 0x0F) << 4);
    } else if (register === 2) {
      this.irq.writeControl(data);
    } else {
      this.irq.acknowledge();
    }
  }

  updateProgramBanks() {
    const secondLast = this.lastProgramBank() - 1;
    this.programBank[0] = this.swapMode ? secondLast : this.programRegister;
    this.programBank[2] = this.swapMode ? this.programRegister : secondLast;
  }

  /**
   * A VRC2 without RAM gives back the bit last written to $6000, which some games check.
   */
  readInProgramRAMArea(address) {
    if (this.isVRC2 && address < 0x7000) {
      return ((address >> 8) & 0xFE) | this.latch;
    }
  }

  handlesProgramRAM() {
    return this.isVRC2;
  }

  hasCycleCounter() {
    return !this.isVRC2;
  }

  cpuCycle() {
    this.irq.clock();
  }

  irqState() {
    return this.irq.active;
  }

  irqClear() {
    this.irq.active = false;
  }

  reset() {
    super.reset();
    this.characterRegister = [0, 1, 2, 3, 4, 5, 6, 7].map(bank => bank << this.characterShift);
    this.programRegister = this.latch = 0;
    this.swapMode = false;
    this.irq.reset();
    this.updateProgramBanks();
  }
}
