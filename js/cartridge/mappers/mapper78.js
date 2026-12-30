import { BankedMapper } from "./bankedMapper.js";
import { Mirror } from "../../mirror.js";

/**
 * Mapper 78 is two boards that differ in their mirroring: Holy Diver's (submapper 3) switches between horizontal and
 * vertical, and Uchuusen's (submapper 1) between the two screens.
 *
 * CPU $8000-$BFFF: 16 KB switchable PRG ROM bank
 * CPU $C000-$FFFF: 16 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$1FFF: 8 KB switchable CHR ROM bank
 *
 * Example games:
 *
 * Holy Diver
 * Uchuusen: Cosmo Carrier
 */
export class MapperSeventyEight extends BankedMapper {
  id = 78;
  isHolyDiver;

  constructor(programBanks, characterBanks, isHolyDiver = false) {
    super(programBanks, characterBanks);
    this.isHolyDiver = isHolyDiver;
  }

  getId() {
    return this.id;
  }

  /**
   * $8000-$FFFF
   * 7  bit  0
   * ---- ----
   * CCCC MPPP
   * |||| ||||
   * |||| |+++- PRG bank
   * |||| +---- Mirroring
   * ++++------ CHR bank
   */
  mapWriteByCPU(address, data) {
    if (address < 0x8000) {
      return;
    }
    this.setProgram16(0, data & 0x07);
    this.setCharacter(8, 0, data >> 4);
    const second = (data & 0x08) !== 0;
    if (this.isHolyDiver) {
      this.mirrorMode = second ? Mirror.VERTICAL : Mirror.HORIZONTAL;
    } else {
      this.mirrorMode = second ? Mirror.SINGLE_SCREEN_HIGH : Mirror.SINGLE_SCREEN_LOW;
    }
  }

  reset() {
    super.reset();
    this.setProgram16(1, this.programBanks - 1);
  }
}
