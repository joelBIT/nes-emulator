import { Mapper } from "./mapper.js";

/**
 * Mapper 185 is a CNROM board (Mapper 3) with copy protection. It has a single 8 KB bank of character memory, and what
 * the game writes decides whether that memory answers at all. A game checks that it can turn the graphics off, which
 * a copy on an ordinary board cannot.
 *
 * CPU $8000-$FFFF: 16 or 32 KB PRG ROM, not switchable
 * PPU $0000-$1FFF: 8 KB CHR ROM, which can be disabled
 *
 * Example games:
 *
 * Spy vs. Spy (Japan)
 * Seicross
 * Mighty Bomb Jack
 *
 */
export class MapperOneHundredEightyFive extends Mapper {
  id = 185;
  submapper;
  characterEnabled = true;

  constructor(programBanks, characterBanks, submapper = 0) {
    super(programBanks, characterBanks);
    this.submapper = submapper;
  }

  getId() {
    return this.id;
  }

  mapReadByCPU(address) {
    return address & 0x7FFF;      // A 16 KB ROM appears twice, as reads wrap at the end of the ROM
  }

  /**
   * Character memory switch ($8000-$FFFF)
   *
   * The boards differ in which value turns the memory on. Submappers 4 - 7 say that the two low bits have to be 0 - 3.
   * Without one of those, any value with a bit set in the low four turns it on, except $13, which suits the known games.
   */
  mapWriteByCPU(address, data) {
    if (this.submapper >= 4 && this.submapper <= 7) {
      this.characterEnabled = (data & 0x03) === this.submapper - 4;
    } else {
      this.characterEnabled = (data & 0x0F) !== 0 && data !== 0x13;
    }
  }

  mapReadByPPU(address) {
    return this.characterEnabled ? address : -1;      // Nothing answers while it is off
  }

  reset() {
    this.characterEnabled = true;
  }
}
