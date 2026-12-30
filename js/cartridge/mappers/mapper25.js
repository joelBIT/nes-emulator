import { MapperTwentyOne } from "./mapper21.js";

/**
 * Mapper 25 is Konami's VRC2c (submapper 3), VRC4b (submapper 1) and VRC4d (submapper 2). See Mapper 21 for the VRC2
 * and VRC4.
 *
 * Example games:
 *
 * Gradius II (Japan)
 * Bio Miracle Bokutte Upa
 * Ganbare Goemon Gaiden
 */
export class MapperTwentyFive extends MapperTwentyOne {
  id = 25;

  constructor(programBanks, characterBanks, submapper = 0) {
    super(programBanks, characterBanks, submapper);
    this.isVRC2 = submapper === 3;
    // VRC2c and VRC4b: A1 and A0, VRC4d: A3 and A2
    this.select0 = submapper === 2 ? 0x08 : (submapper !== 0 ? 0x02 : 0x0A);
    this.select1 = submapper === 2 ? 0x04 : (submapper !== 0 ? 0x01 : 0x05);
  }

}
