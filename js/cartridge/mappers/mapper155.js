import { MapperOne } from "./mapper1.js";

/**
 * Mapper 155 is the MMC1A, an earlier version of the MMC1 of Mapper 1. Its PRG RAM cannot be disabled. Instead, bit 4 of
 * the PRG register makes bit 3 of it drive the highest PRG address line, also for the fixed bank.
 *
 * Example games:
 *
 * The Money Game
 * Tatakae!! Ramen Man
 */
export class MapperOneHundredFiftyFive extends MapperOne {
  id = 155;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  isProgramRAMEnabled() {
    return true;
  }

  mapReadByCPU(address) {
    const offset = super.mapReadByCPU(address);
    if (offset < 0 || !(this.programRegister[0] & 0x10)) {
      return offset;
    }
    return (offset & ~0x20000) | ((this.programRegister[0] & 0x08) << 14);
  }
}
