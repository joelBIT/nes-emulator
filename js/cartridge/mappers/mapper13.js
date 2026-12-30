import { Mapper } from "./mapper.js";

/**
 * Mapper 13 is Nintendo's CPROM board, which has 16 KB of character memory to draw in.
 *
 * CPU $8000-$FFFF: 32 KB PRG ROM, not switchable
 * PPU $0000-$0FFF: 4 KB CHR RAM bank, fixed to the first bank
 * PPU $1000-$1FFF: 4 KB switchable CHR RAM bank
 *
 * Example games:
 *
 * Videomation
 *
 */
export class MapperThirteen extends Mapper {
  id = 13;
  characterBank = 0;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  mapReadByCPU(address) {
    return address & 0x7FFF;
  }

  /**
   * Bank select ($8000-$FFFF)
   * 7  bit  0
   * ---- ----
   * xxxx xxCC
   *        ||
   *        ++- Select 4 KB CHR RAM bank for PPU $1000-$1FFF
   */
  mapWriteByCPU(address, data) {
    this.characterBank = data & 0x03;
  }

  mapReadByPPU(address) {
    return address;
  }

  mapCharacterRAM(address) {
    if (address < 0x1000) {
      return address;
    }
    return this.characterBank * this.FOUR_KILOBYTES_BANK + (address & 0x0FFF);
  }

  reset() {
    this.characterBank = 0;
  }
}
