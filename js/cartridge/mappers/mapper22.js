import { MapperTwentyOne } from "./mapper21.js";

/**
 * Mapper 22 is Konami's VRC2a. See Mapper 21 for the VRC2 and VRC4. It has the chip's register select inputs on A1 and
 * A0, and ignores the lowest bit of the CHR bank numbers.
 *
 * Example games:
 *
 * Ganbare Pennant Race
 * TwinBee 3
 */
export class MapperTwentyTwo extends MapperTwentyOne {
  id = 22;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
    this.isVRC2 = true;
    this.characterShift = 1;
    this.select0 = 0x02;
    this.select1 = 0x01;
  }

}
