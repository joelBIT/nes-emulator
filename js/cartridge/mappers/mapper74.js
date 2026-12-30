import { MapperFour } from "./mapper4.js";

/**
 * Mapper 74 is a board used by Waixing, mostly for translations of games into Chinese. It is an MMC3 (Mapper 4) with
 * 2 KB of CHR RAM besides the CHR ROM: banks 8 and 9 are the RAM, where the translation draws its characters. PRG ROM
 * can also be larger than the MMC3 itself can address.
 *
 * Example games:
 *
 * Di 4 Ci - Ji Qi Ren Dai Zhan
 *
 */
export class MapperSeventyFour extends MapperFour {
  id = 74;
  FIRST_RAM_BANK = 8;       // 1 KB banks
  RAM_BANKS = 2;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  isCharacterRAM(address) {
    const bank = super.mapReadByPPU(address) >> 10;
    return bank >= this.FIRST_RAM_BANK && bank < this.FIRST_RAM_BANK + this.RAM_BANKS;
  }

  mapCharacterRAM(address) {
    return super.mapReadByPPU(address) - this.FIRST_RAM_BANK * this.ONE_KILOBYTE_BANK;
  }

  reset() {
    super.reset();
    this.bankRegister.programBanksMask = 0xFF;      // All eight bits of a PRG bank number are wired
  }
}
