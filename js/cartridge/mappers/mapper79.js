import { Mapper } from "./mapper.js";

/**
 * Mapper 79 is used by the NINA-03 and NINA-06 boards of American Video Entertainment, which other unlicensed
 * publishers copied.
 *
 * CPU $8000-$FFFF: 32 KB switchable PRG ROM bank
 * PPU $0000-$1FFF: 8 KB switchable CHR ROM bank
 *
 * Example games:
 *
 * Krazy Kreatures
 * Deathbots
 * Tiles of Fate
 *
 */
export class MapperSeventyNine extends Mapper {
  id = 79;
  characterBank = 0;
  programBank = 0;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  mapReadByCPU(address) {
    return this.programBank * this.THIRTY_TWO_KILOBYTES_BANK + (address & 0x7FFF);
  }

  /**
   * Bank select, at the addresses in $4100-$5FFF that have bit 8 set
   * 7  bit  0
   * ---- ----
   * xxxx PCCC
   *      ||||
   *      |+++- Select 8 KB CHR ROM bank for PPU $0000-$1FFF
   *      +---- Select 32 KB PRG ROM bank for CPU $8000-$FFFF
   */
  writeRegister(address, data) {
    if ((address & 0xE100) === 0x4100) {
      this.characterBank = data & 0x07;
      this.programBank = (data >> 3) & 0x01;
    }
  }

  mapReadByPPU(address) {
    return this.characterBank * this.EIGHT_KILOBYTES_BANK + address;
  }

  reset() {
    this.characterBank = 0;
    this.programBank = 0;
  }
}
