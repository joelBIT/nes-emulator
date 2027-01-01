import { Mapper } from "./mapper.js";

/**
 * Mapper 96 is the Bandai board of the Oeka Kids drawing games. It has 32 KB of CHR RAM, and picks the bank at $0000 by
 * which part of a nametable the PPU was last at, so that each quarter of the screen can have tiles of its own.
 *
 * CPU $8000-$FFFF: 32 KB switchable PRG ROM bank
 * PPU $0000-$0FFF: 4 KB switchable CHR RAM bank
 * PPU $1000-$1FFF: 4 KB CHR RAM bank, the last one of the 16 KB in use
 *
 * The games are played with the Oeka Kids tablet, which the emulator does not have, so they cannot be played properly.
 *
 * Example games:
 *
 * Oeka Kids: Anpanman no Hiragana Daisuki
 * Oeka Kids: Anpanman to Oekaki Shiyou!!
 *
 */
export class MapperNinetySix extends Mapper {
  programBank = 0;
  outerBank = 0;            // Which 16 KB of the CHR RAM is in use
  innerBank = 0;            // Which 4 KB of those is at $0000
  atNameTable = false;      // True while the PPU's address is in $2000-$2FFF

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  mapReadByCPU(address) {
    return this.programBank * this.THIRTY_TWO_KILOBYTES_BANK + (address & 0x7FFF);
  }

  /**
   * Bank select ($8000-$FFFF)
   * 7  bit  0
   * ---- ----
   * xxxx xCPP
   *       |||
   *       |++- Select 32 KB PRG ROM bank for CPU $8000-$FFFF
   *       +--- Select 16 KB of CHR RAM
   */
  mapWriteByCPU(address, data) {
    if (address >= 0x8000) {
      this.programBank = data & 0x03;
      this.outerBank = (data >> 2) & 0x01;
    }
  }

  watchesAddresses() {
    return true;
  }

  /**
   * As the address moves into $2000-$2FFF from anywhere else, its bits 8 and 9 are latched as the inner bank. While the
   * screen is drawn this happens at each nametable byte, but not at the attribute byte that follows it.
   */
  addressChanged(address) {
    const atNameTable = (address & 0x3000) === 0x2000;
    if (atNameTable && !this.atNameTable) {
      this.innerBank = (address >> 8) & 0x03;
    }
    this.atNameTable = atNameTable;
  }

  mapCharacterRAM(address) {
    const bank = this.outerBank * 4 + (address < 0x1000 ? this.innerBank : 3);
    return bank * this.FOUR_KILOBYTES_BANK + (address & 0x0FFF);
  }

  reset() {
    this.programBank = 0;
    this.outerBank = 0;
    this.innerBank = 0;
    this.atNameTable = false;
  }
}
