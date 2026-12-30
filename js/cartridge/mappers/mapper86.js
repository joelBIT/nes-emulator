import { BankedMapper } from "./bankedMapper.js";

/**
 * Mapper 86 is the Jaleco JF-13. Its registers are where the PRG RAM usually is.
 *
 * CPU $8000-$FFFF: 32 KB switchable PRG ROM bank
 * PPU $0000-$1FFF: 8 KB switchable CHR ROM bank
 *
 * The sample player on the board is not implemented.
 *
 * Example games:
 *
 * Moero!! Pro Yakyuu
 */
export class MapperEightySix extends BankedMapper {
  id = 86;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  /**
   * $6000-$6FFF
   * 7  bit  0
   * ---- ----
   * xCPP xxCC
   *  |||   ||
   *  |||   ++- CHR bank, low bits
   *  |++------ PRG bank
   *  +-------- CHR bank, high bit
   */
  mapWriteByCPU(address, data) {
    if (address >= 0x6000 && address <= 0x6FFF) {
      this.setProgram32((data >> 4) & 0x03);
      this.setCharacter(8, 0, (data & 0x03) | ((data >> 4) & 0x04));
    }
  }

  handlesProgramRAM() {
    return true;
  }

  reset() {
    super.reset();
    this.setProgram32(0);
  }
}
