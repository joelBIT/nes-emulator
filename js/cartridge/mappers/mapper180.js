import { Mapper } from "./mapper.js";

/**
 * Mapper 180 is UxROM (Mapper 2) wired the other way round: the first bank is the fixed one, and the upper half of
 * cartridge memory is switched.
 *
 * CPU $8000-$BFFF: 16 KB PRG ROM bank, fixed to the first bank
 * CPU $C000-$FFFF: 16 KB switchable PRG ROM bank
 * PPU $0000-$1FFF: 8 KB CHR RAM
 *
 * Example games:
 *
 * Crazy Climber (Japan)
 *
 */
export class MapperOneHundredEighty extends Mapper {
  id = 180;
  programBank = 0;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  mapReadByCPU(address) {
    const bank = address >= 0xC000 ? this.programBank : 0;
    return bank * this.SIXTEEN_KILOBYTES_BANK + (address & 0x3FFF);
  }

  /**
   * Bank select ($8000-$FFFF)
   * 7  bit  0
   * ---- ----
   * xxxx xPPP
   *       |||
   *       +++- Select 16 KB PRG ROM bank for CPU $C000-$FFFF. Bits beyond the size of the ROM are ignored.
   */
  mapWriteByCPU(address, data) {
    this.programBank = data % this.programBanks;
  }

  mapReadByPPU(address) {
    return address;
  }

  reset() {
    this.programBank = 0;
  }
}
