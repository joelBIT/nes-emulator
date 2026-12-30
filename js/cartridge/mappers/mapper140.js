import { Mapper } from "./mapper.js";

/**
 * Mapper 140 is used by the Jaleco JF-11 and JF-14 boards. They work like the GxROM boards (Mapper 66), with the bank
 * select register where other boards have their PRG RAM, and with more character banks.
 *
 * CPU $8000-$FFFF: 32 KB switchable PRG ROM bank
 * PPU $0000-$1FFF: 8 KB switchable CHR ROM bank
 *
 * Example games:
 *
 * Bio Senshi Dan
 * Mississippi Satsujin Jiken (Japan)
 *
 */
export class MapperOneHundredForty extends Mapper {
  id = 140;
  characterBank = 0;
  programBank = 0;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  mapReadByCPU(address) {
    if (address < 0x8000) {
      return -1;      // The register cannot be read, and there is no RAM
    }
    return this.programBank * this.THIRTY_TWO_KILOBYTES_BANK + (address & 0x7FFF);
  }

  handlesProgramRAM() {
    return true;
  }

  /**
   * Bank select ($6000-$7FFF)
   * 7  bit  0
   * ---- ----
   * xxPP CCCC
   *   || ||||
   *   || ++++- Select 8 KB CHR ROM bank for PPU $0000-$1FFF
   *   ++------ Select 32 KB PRG ROM bank for CPU $8000-$FFFF
   */
  mapWriteByCPU(address, data) {
    if (address >= 0x6000 && address <= 0x7FFF) {
      this.characterBank = data & 0x0F;
      this.programBank = (data >> 4) & 0x03;
    }
  }

  mapReadByPPU(address) {
    return this.characterBank * this.EIGHT_KILOBYTES_BANK + address;
  }

  reset() {
    this.characterBank = 0;
    this.programBank = 0;
  }
}
