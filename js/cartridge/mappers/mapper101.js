import { BankedMapper } from "./bankedMapper.js";

/**
 * Mapper 101 is the Jaleco JF-10 with its CHR ROM banks in order, which Mapper 87 has swapped.
 *
 * CPU $6000-$7FFF: CHR bank register
 * CPU $8000-$FFFF: 32 KB PRG ROM, not switched
 * PPU $0000-$1FFF: 8 KB switchable CHR ROM bank
 *
 * Example games:
 *
 * Urusei Yatsura: Lum no Wedding Bell
 */
export class MapperOneHundredOne extends BankedMapper {
  id = 101;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  mapWriteByCPU(address, data) {
    if (address >= 0x6000 && address <= 0x7FFF) {
      this.setCharacter(8, 0, data);
    }
  }

  handlesProgramRAM() {
    return true;
  }
}
