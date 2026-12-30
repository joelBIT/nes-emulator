import { MapperTwoHundredSix } from "./mapper206.js";

/**
 * Mapper 88 is a Namco 108, as on Mapper 206, wired so that the pattern table at $0000 takes its banks from the first
 * 64 KB of CHR ROM and the one at $1000 from the second.
 *
 * Example games:
 *
 * Quinty
 * Namcot Mahjong 3
 * Dragon Spirit: Aratanaru Densetsu
 */
export class MapperEightyEight extends MapperTwoHundredSix {
  id = 88;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  mapReadByPPU(address) {
    const offset = super.mapReadByPPU(address) & 0xFFFF;
    return address < 0x1000 ? offset : offset | 0x10000;
  }
}
