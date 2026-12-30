import { MapperTwentyFour } from "./mapper24.js";

/**
 * Mapper 26 is Konami's VRC6b. It is the VRC6a of Mapper 24 with the address lines A0 and A1 swapped.
 *
 * Example games:
 *
 * Madara
 * Esper Dream 2
 */
export class MapperTwentySix extends MapperTwentyFour {
  id = 26;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
    this.swapLines = true;
  }

}
