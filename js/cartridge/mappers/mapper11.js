import { Mapper } from "./mapper.js";

/**
 * Mapper 11 is used by the boards of Color Dreams, an unlicensed publisher. They work like the GxROM boards (Mapper 66),
 * but with the program and character bits of the bank select register the other way round.
 *
 * CPU $8000-$FFFF: 32 KB switchable PRG ROM bank
 * PPU $0000-$1FFF: 8 KB switchable CHR ROM bank
 *
 * Example games:
 *
 * Crystal Mines
 * Metal Fighter
 * Bible Adventures
 *
 */
export class MapperEleven extends Mapper {
  id = 11;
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
   * Bank select ($8000-$FFFF)
   * 7  bit  0
   * ---- ----
   * CCCC LLPP
   * |||| ||||
   * |||| ||++- Select 32 KB PRG ROM bank for CPU $8000-$FFFF
   * |||| ++--- Used to get past the lockout chip of the console, which the emulator does not have
   * ++++------ Select 8 KB CHR ROM bank for PPU $0000-$1FFF
   */
  mapWriteByCPU(address, data) {
    this.programBank = data & 0x03;
    this.characterBank = data >> 4;
  }

  mapReadByPPU(address) {
    return this.characterBank * this.EIGHT_KILOBYTES_BANK + address;
  }

  reset() {
    this.characterBank = 0;
    this.programBank = 0;
  }
}
