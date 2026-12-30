import { MapperTwentyOne } from "./mapper21.js";

/**
 * Mapper 23 is Konami's VRC2b (submapper 3), VRC4e (submapper 2) and VRC4f (submapper 1). See Mapper 21 for the VRC2
 * and VRC4.
 *
 * Example games:
 *
 * Wai Wai World
 * Boku Dracula-kun
 * Tiny Toon Adventures (Japan)
 */
export class MapperTwentyThree extends MapperTwentyOne {
  id = 23;

  constructor(programBanks, characterBanks, submapper = 0) {
    super(programBanks, characterBanks, submapper);
    this.isVRC2 = submapper === 3;
    // VRC2b and VRC4f: A0 and A1, VRC4e: A2 and A3
    this.select0 = submapper === 2 ? 0x04 : (submapper !== 0 ? 0x01 : 0x05);
    this.select1 = submapper === 2 ? 0x08 : (submapper !== 0 ? 0x02 : 0x0A);
  }

}
