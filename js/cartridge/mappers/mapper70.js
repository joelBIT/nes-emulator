import { BankedMapper } from "./bankedMapper.js";

/**
 * Mapper 70 is a board of Bandai's made from ordinary logic chips.
 *
 * CPU $8000-$BFFF: 16 KB switchable PRG ROM bank
 * CPU $C000-$FFFF: 16 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$1FFF: 8 KB switchable CHR ROM bank
 *
 * Example games:
 *
 * Family Trainer: Manhattan Police
 * Kamen Rider Club
 * Space Shadow
 */
export class MapperSeventy extends BankedMapper {
  id = 70;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  /**
   * $8000-$FFFF
   * 7  bit  0
   * ---- ----
   * PPPP CCCC
   * |||| ||||
   * |||| ++++- CHR bank
   * ++++------ PRG bank
   */
  mapWriteByCPU(address, data) {
    if (address >= 0x8000) {
      this.setProgram16(0, data >> 4);
      this.setCharacter(8, 0, data & 0x0F);
    }
  }

  reset() {
    super.reset();
    this.setProgram16(1, this.programBanks - 1);
  }
}
