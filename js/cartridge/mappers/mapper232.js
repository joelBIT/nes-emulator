import { Mapper } from "./mapper.js";

/**
 * Mapper 232 is used by the Quattro boards of Camerica and Codemasters, with four games on one cartridge. PRG ROM is
 * split into four blocks of 64 KB, and within its block a game banks as on Mapper 71.
 *
 * CPU $8000-$BFFF: 16 KB switchable PRG ROM bank of the block
 * CPU $C000-$FFFF: 16 KB PRG ROM bank, fixed to the last bank of the block
 * PPU $0000-$1FFF: 8 KB CHR RAM
 *
 * The Aladdin Deck Enhancer (submapper 1) has the two block bits the other way round.
 *
 * Example games:
 *
 * Quattro Adventure
 * Quattro Arcade
 * Quattro Sports
 *
 */
export class MapperTwoHundredThirtyTwo extends Mapper {
  id = 232;
  BANKS_PER_BLOCK = 4;
  swappedBlockBits;
  block = 0;
  page = 0;

  constructor(programBanks, characterBanks, submapper = 0) {
    super(programBanks, characterBanks);
    this.swappedBlockBits = submapper === 1;
  }

  getId() {
    return this.id;
  }

  mapReadByCPU(address) {
    const page = address >= 0xC000 ? this.BANKS_PER_BLOCK - 1 : this.page;
    return (this.block * this.BANKS_PER_BLOCK + page) * this.SIXTEEN_KILOBYTES_BANK + (address & 0x3FFF);
  }

  /**
   * Block select ($8000-$BFFF)              Bank select ($C000-$FFFF)
   * 7  bit  0                               7  bit  0
   * ---- ----                               ---- ----
   * xxxB Bxxx                               xxxx xxPP
   *    | |                                         ||
   *    +-+--- Select the 64 KB block               ++- Select the 16 KB bank of the block for CPU $8000-$BFFF
   */
  mapWriteByCPU(address, data) {
    if (address >= 0xC000) {
      this.page = data & 0x03;
    } else if (address >= 0x8000) {
      const bits = (data >> 3) & 0x03;
      this.block = this.swappedBlockBits ? ((bits & 0x01) << 1) | (bits >> 1) : bits;
    }
  }

  mapReadByPPU(address) {
    return address;
  }

  reset() {
    this.block = 0;
    this.page = 0;
  }
}
