import { MapperSeventy } from "./mapper70.js";
import { Mirror } from "../../mirror.js";

/**
 * Mapper 152 is the board of Mapper 70 with one of its PRG bank bits used to choose which screen is shown.
 *
 * Example games:
 *
 * Arkanoid II (Japan)
 * Gegege no Kitarou 2
 */
export class MapperOneHundredFiftyTwo extends MapperSeventy {
  id = 152;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  /**
   * $8000-$FFFF
   * 7  bit  0
   * ---- ----
   * MPPP CCCC
   * |||| ||||
   * |||| ++++- CHR bank
   * |+++------ PRG bank
   * +--------- Which of the console's nametables to show
   */
  mapWriteByCPU(address, data) {
    if (address >= 0x8000) {
      super.mapWriteByCPU(address, data & 0x7F);
      this.mirrorMode = data & 0x80 ? Mirror.SINGLE_SCREEN_HIGH : Mirror.SINGLE_SCREEN_LOW;
    }
  }
}
