import { BankedMapper } from "./bankedMapper.js";

/**
 * Mapper 72 is the Jaleco JF-17. A bank is taken as the top bit of its register goes from 0 to 1.
 *
 * CPU $8000-$BFFF: 16 KB switchable PRG ROM bank
 * CPU $C000-$FFFF: 16 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$1FFF: 8 KB switchable CHR ROM bank
 *
 * The sample player that some of these boards also have is not implemented.
 *
 * Example games:
 *
 * Pinball Quest (Japan)
 * Moero!! Pro Tennis
 */
export class MapperSeventyTwo extends BankedMapper {
  id = 72;
  lastValue = 0;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  /**
   * $8000-$FFFF
   * 7  bit  0
   * ---- ----
   * PCxx BBBB
   * ||   ||||
   * ||   ++++- Bank number
   * |+-------- A rise takes it as the CHR bank
   * +--------- A rise takes it as the PRG bank
   */
  mapWriteByCPU(address, data) {
    if (address < 0x8000) {
      return;
    }
    const rising = data & ~this.lastValue;
    if (rising & 0x80) {
      this.selectProgram(data & 0x0F);
    }
    if (rising & 0x40) {
      this.setCharacter(8, 0, data & 0x0F);
    }
    this.lastValue = data;
  }

  selectProgram(bank) {
    this.setProgram16(0, bank);
  }

  reset() {
    super.reset();
    this.setProgram16(1, this.programBanks - 1);
    this.lastValue = 0;
  }
}
