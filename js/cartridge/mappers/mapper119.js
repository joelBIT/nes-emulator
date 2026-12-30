import { MapperFour } from "./mapper4.js";

/**
 * Mapper 119 is Nintendo's TQROM board. It is an MMC3 (Mapper 4) with both CHR ROM and 8 KB of CHR RAM, and bit 6 of a
 * character bank number picks the RAM. That leaves 64 KB for CHR ROM.
 *
 * Example games:
 *
 * High Speed
 * Pin Bot
 *
 */
export class MapperOneHundredNineteen extends MapperFour {
  id = 119;
  // The banks are kept as positions, where bit 6 of a register has become the bit worth 64 KB
  CHARACTER_RAM_BIT = 0x10000;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  isCharacterRAM(address) {
    return (super.mapReadByPPU(address) & this.CHARACTER_RAM_BIT) !== 0;
  }

  mapReadByPPU(address) {
    return super.mapReadByPPU(address) & (this.CHARACTER_RAM_BIT - 1);
  }

  mapCharacterRAM(address) {
    return this.mapReadByPPU(address) & (this.EIGHT_KILOBYTES_BANK - 1);
  }
}
