import { MapperEightyTwo } from "./mapper82.js";

/**
 * Mapper 552 is the board of Mapper 82, with Taito's X1-017, numbered the way the program ROM chips are really wired.
 * Mapper 82 was defined before that was known, so its dumps have the program banks in another order. A number this high
 * takes a NES 2.0 header.
 *
 * Example games:
 *
 * SD Keiji - Blader
 * Kyuukyoku Harikiri Stadium
 *
 */
export class MapperFiveHundredFiftyTwo extends MapperEightyTwo {
  id = 552;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  /**
   * $7EFA - $7EFC
   * 7  bit  0
   * ---- ----
   * xxAB CDEF
   *   || ||||
   *   || |||+- Bit 5 of the 8 KB PRG ROM bank
   *   || ||+-- Bit 4
   *   || |+--- Bit 3
   *   || +---- Bit 2
   *   |+------ Bit 1
   *   +------- Bit 0
   */
  programBankNumber(data) {
    let bank = 0;
    for (let bit = 0; bit < 6; bit++) {
      bank |= ((data >> bit) & 0x01) << (5 - bit);
    }
    return bank;
  }
}
