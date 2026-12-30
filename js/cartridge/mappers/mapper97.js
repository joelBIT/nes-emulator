import { BankedMapper } from "./bankedMapper.js";
import { Mirror } from "../../mirror.js";

/**
 * Mapper 97 is the Irem TAM-S1. Unlike most boards it has the fixed PRG ROM bank at $8000.
 *
 * CPU $8000-$BFFF: 16 KB PRG ROM bank, fixed to the last bank
 * CPU $C000-$FFFF: 16 KB switchable PRG ROM bank
 *
 * Example games:
 *
 * Kaiketsu Yanchamaru
 */
export class MapperNinetySeven extends BankedMapper {
  id = 97;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  /**
   * $8000-$BFFF
   * 7  bit  0
   * ---- ----
   * MxxP PPPP
   * |  | ||||
   * |  +-++++- PRG bank
   * +--------- Mirroring (0: horizontal; 1: vertical)
   */
  mapWriteByCPU(address, data) {
    if (address >= 0x8000 && address <= 0xBFFF) {
      this.setProgram16(1, data & 0x1F);
      this.mirrorMode = data & 0x80 ? Mirror.VERTICAL : Mirror.HORIZONTAL;
    }
  }

  reset() {
    super.reset();
    this.setProgram16(0, this.programBanks - 1);
  }
}
