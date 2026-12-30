import { Mapper } from "./mapper.js";

/**
 * Mapper 34 covers two boards that have nothing to do with each other.
 *
 * BNROM, from Nintendo:
 * CPU $8000-$FFFF: 32 KB switchable PRG ROM bank, selected by a write anywhere in that range
 * PPU $0000-$1FFF: 8 KB CHR RAM
 *
 * NINA-001, from American Video Entertainment:
 * CPU $6000-$7FFF: 8 KB PRG RAM, with the registers at $7FFD-$7FFF
 * CPU $8000-$FFFF: 32 KB switchable PRG ROM bank
 * PPU $0000-$0FFF: 4 KB switchable CHR ROM bank
 * PPU $1000-$1FFF: 4 KB switchable CHR ROM bank
 *
 * Example games:
 *
 * Deadly Towers (BNROM)
 * Impossible Mission II (NINA-001)
 *
 */
export class MapperThirtyFour extends Mapper {
  id = 34;
  isNINA;
  programBank = 0;
  characterBank = new Uint8Array(2);

  constructor(programBanks, characterBanks, isNINA) {
    super(programBanks, characterBanks);
    this.isNINA = isNINA;
  }

  getId() {
    return this.id;
  }

  mapReadByCPU(address) {
    return this.programBank * this.THIRTY_TWO_KILOBYTES_BANK + (address & 0x7FFF);
  }

  /**
   * BNROM only. Bank select ($8000-$FFFF)
   * 7  bit  0
   * ---- ----
   * PPPP PPPP
   * |||| ||||
   * ++++-++++- Select 32 KB PRG ROM bank. Bits beyond the size of the ROM are ignored.
   */
  mapWriteByCPU(address, data) {
    if (!this.isNINA && address >= 0x8000) {
      this.programBank = data;
    }
  }

  /**
   * NINA-001 only. The registers share their addresses with the RAM, which keeps the written value too.
   *
   * $7FFD: bit 0 selects the 32 KB PRG ROM bank
   * $7FFE: bits 0-3 select the 4 KB CHR ROM bank for PPU $0000-$0FFF
   * $7FFF: bits 0-3 select the 4 KB CHR ROM bank for PPU $1000-$1FFF
   */
  programRAMWritten(address, data) {
    if (!this.isNINA) {
      return;
    }
    if (address === 0x7FFD) {
      this.programBank = data & 0x01;
    } else if (address === 0x7FFE || address === 0x7FFF) {
      this.characterBank[address & 0x01] = data & 0x0F;
    }
  }

  mapReadByPPU(address) {
    if (this.isNINA) {
      return this.characterBank[address >> 12] * this.FOUR_KILOBYTES_BANK + (address & 0x0FFF);
    }
    return address;
  }

  reset() {
    this.programBank = 0;
    this.characterBank[0] = 0;
    this.characterBank[1] = 1;
  }
}
