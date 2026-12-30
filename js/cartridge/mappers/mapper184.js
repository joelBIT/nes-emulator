import { BankedMapper } from "./bankedMapper.js";

/**
 * Mapper 184 is the Sunsoft-1.
 *
 * CPU $6000-$7FFF: CHR bank register
 * CPU $8000-$FFFF: 32 KB PRG ROM, not switched
 * PPU $0000-$0FFF: 4 KB switchable CHR ROM bank
 * PPU $1000-$1FFF: 4 KB switchable CHR ROM bank, one of banks 4 - 7
 *
 * Example games:
 *
 * Atlantis no Nazo
 * The Wing of Madoola
 */
export class MapperOneHundredEightyFour extends BankedMapper {
  id = 184;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  /**
   * $6000-$7FFF
   * 7  bit  0
   * ---- ----
   * xxHH xLLL
   *   ||  |||
   *   ||  +++- Bank at PPU $0000
   *   ++------ Bank at PPU $1000, with 4 added
   */
  mapWriteByCPU(address, data) {
    if (address >= 0x6000 && address <= 0x7FFF) {
      this.setCharacter(4, 0, data & 0x07);
      this.setCharacter(4, 1, 0x04 | ((data >> 4) & 0x03));
    }
  }

  handlesProgramRAM() {
    return true;
  }

  reset() {
    super.reset();
    this.setCharacter(4, 1, 4);
  }
}
