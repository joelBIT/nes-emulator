import { MapperSeventyTwo } from "./mapper72.js";

/**
 * Mapper 92 is the Jaleco JF-19. It is the board of Mapper 72 with the first PRG ROM bank fixed at $8000, and the
 * switchable one at $C000.
 *
 * Example games:
 *
 * Moero!! Pro Soccer
 * Moero!! Pro Yakyuu '88 - Ketteiban
 */
export class MapperNinetyTwo extends MapperSeventyTwo {
  id = 92;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  selectProgram(bank) {
    this.setProgram16(1, bank);
  }

  reset() {
    super.reset();
    this.setProgram16(0, 0);
  }
}
