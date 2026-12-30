import { Mapper } from "./mapper.js";
import { Mirror } from "../../mirror.js";

/**
 * Mapper 80 is used by boards with Taito's X1-005. Its registers are where other boards have their PRG RAM, and the
 * chip has 128 bytes of RAM of its own.
 *
 * CPU $7EF0-$7EFF: Registers
 * CPU $7F00-$7FFF: 128 bytes of RAM, which appear twice
 * CPU $8000-$DFFF: Three 8 KB switchable PRG ROM banks
 * CPU $E000-$FFFF: 8 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$0FFF: Two 2 KB switchable CHR ROM banks
 * PPU $1000-$1FFF: Four 1 KB switchable CHR ROM banks
 *
 * Example games:
 *
 * Kyonshiizu 2
 * Minelvaton Saga
 * Taito Grand Prix
 *
 */
export class MapperEighty extends Mapper {
  id = 80;
  RAM_KEY = 0xA3;       // Written to $7EF8 to open the RAM
  mirrorMode = Mirror.HARDWARE;
  ramEnabled = false;
  programBank = new Uint8Array(3);
  characterBank = new Uint8Array(6);     // Two of 2 KB, then four of 1 KB, all numbered in 1 KB units

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  mapReadByCPU(address) {
    if (address < 0x8000) {
      return -1;      // The registers cannot be read, and the RAM is closed or elsewhere
    }
    const slot = (address - 0x8000) >> 13;
    const bank = slot < 3 ? this.programBank[slot] : this.programBanks * 2 - 1;
    return bank * this.EIGHT_KILOBYTES_BANK + (address & 0x1FFF);
  }

  mapProgramRAM(address) {
    return this.ramEnabled && address >= 0x7F00 && address <= 0x7FFF ? address & 0x7F : -1;
  }

  handlesProgramRAM() {
    return true;
  }

  /**
   * Address bit 7 is not decoded, so the registers also appear at $7E70-$7E7F.
   *
   * $7EF0, $7EF1: the 2 KB CHR ROM banks at $0000 and $0800, in 1 KB units with the lowest bit ignored
   * $7EF2 - $7EF5: the 1 KB CHR ROM banks at $1000, $1400, $1800 and $1C00
   * $7EF6: bit 0 selects the mirroring (0: horizontal, 1: vertical)
   * $7EF8, $7EF9: the RAM is open while $A3 is written here
   * $7EFA, $7EFC, $7EFE: the PRG ROM banks at $8000, $A000 and $C000, each also at the odd address after it
   */
  mapWriteByCPU(address, data) {
    if ((address & 0xFF70) !== 0x7E70) {
      return;
    }
    const register = address & 0x0F;
    if (register < 2) {
      this.characterBank[register] = data & 0xFE;
    } else if (register < 6) {
      this.characterBank[register] = data;
    } else if (register === 6) {
      this.mirrorMode = data & 0x01 ? Mirror.VERTICAL : Mirror.HORIZONTAL;
    } else if (register === 8 || register === 9) {
      this.ramEnabled = data === this.RAM_KEY;
    } else if (register >= 10) {
      this.programBank[(register - 10) >> 1] = data & 0x3F;
    }
  }

  mapReadByPPU(address) {
    if (address < 0x1000) {
      return this.characterBank[address >> 11] * this.ONE_KILOBYTE_BANK + (address & 0x07FF);
    }
    return this.characterBank[(address >> 10) - 2] * this.ONE_KILOBYTE_BANK + (address & 0x03FF);
  }

  mirror() {
    return this.mirrorMode;
  }

  reset() {
    this.mirrorMode = Mirror.HARDWARE;
    this.ramEnabled = false;
    this.programBank.set([0, 1, 2]);
    this.characterBank.set([0, 2, 4, 5, 6, 7]);
  }
}
