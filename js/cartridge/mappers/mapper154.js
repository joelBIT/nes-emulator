import { MapperEightyEight } from "./mapper88.js";
import { Mirror } from "../../mirror.js";

/**
 * Mapper 154 is the board of Mapper 88 with a bit added that chooses which screen is shown.
 *
 * Example games:
 *
 * Devil Man
 */
export class MapperOneHundredFiftyFour extends MapperEightyEight {
  id = 154;
  mirrorMode = Mirror.SINGLE_SCREEN_LOW;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  /**
   * Bit 6 of a write anywhere in $8000-$FFFF selects the nametable.
   */
  mapWriteByCPU(address, data) {
    if (address >= 0x8000) {
      this.mirrorMode = data & 0x40 ? Mirror.SINGLE_SCREEN_HIGH : Mirror.SINGLE_SCREEN_LOW;
      super.mapWriteByCPU(address, data);
    }
  }

  mirror() {
    return this.mirrorMode;
  }

  reset() {
    super.reset();
    this.mirrorMode = Mirror.SINGLE_SCREEN_LOW;
  }
}
