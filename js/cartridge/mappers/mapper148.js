import { MapperSeventyNine } from "./mapper79.js";

/**
 * Mapper 148 is used by the Sachen SA-008-A and Tengen 800008 boards. They work like the boards of Mapper 79, with the
 * bank select register at $8000-$FFFF instead.
 *
 * CPU $8000-$FFFF: 32 KB switchable PRG ROM bank
 * PPU $0000-$1FFF: 8 KB switchable CHR ROM bank
 */
export class MapperOneHundredFortyEight extends MapperSeventyNine {
  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  /**
   * Bank select ($8000-$FFFF)
   * 7  bit  0
   * ---- ----
   * xxxx PCCC
   *      ||||
   *      |+++- Select 8 KB CHR ROM bank for PPU $0000-$1FFF
   *      +---- Select 32 KB PRG ROM bank for CPU $8000-$FFFF
   */
  mapWriteByCPU(address, data) {
    if (address >= 0x8000) {
      super.writeRegister(0x4100, data);
    }
  }

  writeRegister(address, data) {
    // Nothing at $4100-$5FFF, where Mapper 79 has its register
  }
}
