import { BankedMapper } from "./bankedMapper.js";
import { Mirror } from "../../mirror.js";

/**
 * Mapper 89 is the Sunsoft-2 chip on the Sunsoft-3 board.
 *
 * CPU $8000-$BFFF: 16 KB switchable PRG ROM bank
 * CPU $C000-$FFFF: 16 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$1FFF: 8 KB switchable CHR ROM bank
 *
 * Example games:
 *
 * Tenka no Goikenban: Mito Koumon
 */
export class MapperEightyNine extends BankedMapper {
  id = 89;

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
   * CPPP MCCC
   * |||| ||||
   * |||| |+++- CHR bank, low bits
   * |||| +---- Which of the console's nametables to show
   * |+++------ PRG bank
   * +--------- CHR bank, high bit
   */
  mapWriteByCPU(address, data) {
    if (address >= 0x8000) {
      this.setProgram16(0, (data >> 4) & 0x07);
      this.setCharacter(8, 0, (data & 0x07) | ((data >> 4) & 0x08));
      this.mirrorMode = data & 0x08 ? Mirror.SINGLE_SCREEN_HIGH : Mirror.SINGLE_SCREEN_LOW;
    }
  }

  reset() {
    super.reset();
    this.setProgram16(1, this.programBanks - 1);
  }
}
