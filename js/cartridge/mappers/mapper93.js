import { BankedMapper } from "./bankedMapper.js";

/**
 * Mapper 93 is the Sunsoft-2 chip on the Sunsoft-3R board.
 *
 * CPU $8000-$BFFF: 16 KB switchable PRG ROM bank
 * CPU $C000-$FFFF: 16 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$1FFF: 8 KB CHR RAM, which can be turned off
 *
 * Example games:
 *
 * Fantasy Zone
 * Shanghai
 */
export class MapperNinetyThree extends BankedMapper {
  id = 93;
  characterRamEnabled = true;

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
   * xPPP xxxE
   *  |||    |
   *  |||    +- Enable CHR RAM
   *  +++------ PRG bank
   */
  mapWriteByCPU(address, data) {
    if (address >= 0x8000) {
      this.setProgram16(0, (data >> 4) & 0x07);
      this.characterRamEnabled = (data & 0x01) !== 0;
    }
  }

  isCharacterRAM(address) {
    return this.characterRamEnabled;
  }

  mapCharacterRAM(address) {
    return address;
  }

  mapReadByPPU(address) {
    return -1;      // Only asked while the RAM is off, and nothing answers then
  }

  reset() {
    super.reset();
    this.setProgram16(1, this.programBanks - 1);
    this.characterRamEnabled = true;
  }
}
