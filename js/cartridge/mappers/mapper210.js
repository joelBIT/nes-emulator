import { Mapper } from "./mapper.js";
import { Mirror } from "../../mirror.js";

// Selected by bits 6 and 7 of $E000 on the Namco 340
const MIRRORING = [Mirror.SINGLE_SCREEN_LOW, Mirror.VERTICAL, Mirror.SINGLE_SCREEN_HIGH, Mirror.HORIZONTAL];

/**
 * Mapper 210 is used by two cut down versions of the Namco 163. Neither has its sound channels or its IRQ.
 *
 * CPU $6000-$7FFF: PRG RAM, only on boards with the Namco 175
 * CPU $8000-$DFFF: Three 8 KB switchable PRG ROM banks
 * CPU $E000-$FFFF: 8 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$1FFF: Eight 1 KB switchable CHR ROM banks
 *
 * The Namco 175 (submapper 1) has the mirroring wired and its PRG RAM can be turned on and off. The Namco 340
 * (submapper 2) selects the mirroring itself and has no PRG RAM.
 *
 * Example games:
 *
 * Family Circuit '91 (Namco 175)
 * Splatterhouse: Wanpaku Graffiti (Namco 340)
 * Wagyan Land 2 (Namco 340)
 *
 */
export class MapperTwoHundredTen extends Mapper {
  id = 210;
  isNamco175;
  ramSize;
  ramEnabled = false;
  mirrorMode = Mirror.HARDWARE;
  programBank = new Uint8Array(3);
  characterBank = new Uint8Array(8);

  constructor(programBanks, characterBanks, isNamco175, ramSize = 0x2000) {
    super(programBanks, characterBanks);
    this.isNamco175 = isNamco175;
    this.ramSize = ramSize;
  }

  getId() {
    return this.id;
  }

  mapReadByCPU(address) {
    if (address < 0x8000) {
      return -1;      // No PRG RAM here, or it is turned off
    }
    const slot = (address - 0x8000) >> 13;
    const bank = slot < 3 ? this.programBank[slot] : this.programBanks * 2 - 1;
    return bank * this.EIGHT_KILOBYTES_BANK + (address & 0x1FFF);
  }

  /**
   * RAM smaller than the window is repeated through it.
   */
  mapProgramRAM(address) {
    if (address >= 0x8000 || !this.ramEnabled) {
      return -1;
    }
    return address & (this.ramSize - 1);
  }

  handlesProgramRAM() {
    return !this.ramEnabled;
  }

  /**
   * Each register takes up $800 addresses.
   *
   * $8000-$BFFF: the eight 1 KB CHR ROM banks, from PPU $0000 upwards
   * $C000-$C7FF: bit 0 turns the PRG RAM on (Namco 175)
   * $E000-$E7FF: bits 0-5 select the PRG ROM bank at $8000, bits 6-7 the mirroring (Namco 340)
   * $E800-$EFFF: bits 0-5 select the PRG ROM bank at $A000
   * $F000-$F7FF: bits 0-5 select the PRG ROM bank at $C000
   */
  mapWriteByCPU(address, data) {
    if (address < 0x8000) {
      return;
    }
    const register = (address - 0x8000) >> 11;
    if (register < 8) {
      this.characterBank[register] = data;
    } else if (register === 8) {
      this.ramEnabled = this.isNamco175 && (data & 0x01) !== 0;
    } else if (register >= 12 && register <= 14) {
      this.programBank[register - 12] = data & 0x3F;
      if (register === 12 && !this.isNamco175) {
        this.mirrorMode = MIRRORING[data >> 6];
      }
    }
  }

  mapReadByPPU(address) {
    return this.characterBank[address >> 10] * this.ONE_KILOBYTE_BANK + (address & 0x03FF);
  }

  mirror() {
    return this.mirrorMode;
  }

  reset() {
    this.ramEnabled = false;
    this.mirrorMode = Mirror.HARDWARE;
    this.programBank.set([0, 1, 2]);
    this.characterBank.set([0, 1, 2, 3, 4, 5, 6, 7]);
  }
}
