import { Mapper } from "./mapper.js";
import { Mirror } from "../../mirror.js";

/**
 * Mapper 33 is used by boards with Taito's TC0190.
 *
 * CPU $8000-$9FFF: 8 KB switchable PRG ROM bank
 * CPU $A000-$BFFF: 8 KB switchable PRG ROM bank
 * CPU $C000-$FFFF: Two 8 KB PRG ROM banks, fixed to the last two banks
 * PPU $0000-$0FFF: Two 2 KB switchable CHR ROM banks
 * PPU $1000-$1FFF: Four 1 KB switchable CHR ROM banks
 *
 * Example games:
 *
 * Akira
 * Don Doko Don
 * Insector X
 *
 */
export class MapperThirtyThree extends Mapper {
  id = 33;
  mirrorMode = Mirror.HARDWARE;
  programBank = new Uint8Array(2);
  characterBank = new Uint8Array(6);     // Two of 2 KB, then four of 1 KB

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  mapReadByCPU(address) {
    if (address < 0x8000) {
      return -1;      // Nothing there
    }
    const slot = (address - 0x8000) >> 13;
    const bank = slot < 2 ? this.programBank[slot] : this.programBanks * 2 - 4 + slot;
    return bank * this.EIGHT_KILOBYTES_BANK + (address & 0x1FFF);
  }

  handlesProgramRAM() {
    return true;      // The board has none
  }

  /**
   * Only address bits 0, 1, 13, 14 and 15 are decoded.
   *
   * $8000: xMPP PPPP, the PRG ROM bank at $8000, and the mirroring in bit 6 (0: vertical, 1: horizontal)
   * $8001: xxPP PPPP, the PRG ROM bank at $A000
   * $8002, $8003: the 2 KB CHR ROM banks at $0000 and $0800, numbered in 2 KB units
   * $A000 - $A003: the 1 KB CHR ROM banks at $1000, $1400, $1800 and $1C00
   */
  mapWriteByCPU(address, data) {
    const register = address & 0x03;
    switch (address & 0xE000) {
      case 0x8000:
        if (register === 0) {
          this.programBank[0] = data & 0x3F;
          this.mirrorMode = data & 0x40 ? Mirror.HORIZONTAL : Mirror.VERTICAL;
        } else if (register === 1) {
          this.programBank[1] = data & 0x3F;
        } else {
          this.characterBank[register - 2] = data;
        }
        break;
      case 0xA000:
        this.characterBank[2 + register] = data;
        break;
    }
  }

  mapReadByPPU(address) {
    if (address < 0x1000) {
      return this.characterBank[address >> 11] * this.TWO_KILOBYTES_BANK + (address & 0x07FF);
    }
    return this.characterBank[(address >> 10) - 2] * this.ONE_KILOBYTE_BANK + (address & 0x03FF);
  }

  mirror() {
    return this.mirrorMode;
  }

  reset() {
    this.mirrorMode = Mirror.HARDWARE;
    this.programBank.set([0, 1]);
    this.characterBank.set([0, 1, 4, 5, 6, 7]);
  }
}
