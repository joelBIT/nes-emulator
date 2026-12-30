import { MapperFortySeven } from "./mapper47.js";

/**
 * Mapper 37 is Nintendo's NES-ZZ board, with three games on one cartridge. It works like the NES-QJ board (Mapper 47),
 * an MMC3 kept within a part of the ROM, but the games are of different sizes.
 *
 * CPU $6000-$7FFF: Block select register, there is no PRG RAM
 *
 * Block    PRG ROM                     CHR ROM
 * 0 - 2    the first 64 KB             the first 128 KB
 * 3        the second 64 KB            the first 128 KB
 * 4 - 6    the last 128 KB             the second 128 KB
 * 7        the last 64 KB              the second 128 KB
 *
 * Example games:
 *
 * Super Mario Bros. + Tetris + Nintendo World Cup
 *
 */
export class MapperThirtySeven extends MapperFortySeven {
  id = 37;
  BLOCK_BITS = 0x07;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  /**
   * @param bank      the 8 KB bank the MMC3 asks for
   * @returns the bank of the whole PRG ROM
   */
  programBankInBlock(bank) {
    const upperHalf = this.block & 0x04;                    // 128 KB
    if ((this.block & 0x03) === 0x03) {
      return (upperHalf << 2) | 0x08 | (bank & 0x07);      // The second 64 KB of its half
    }
    return upperHalf ? 0x10 | (bank & 0x0F) : bank & 0x07;
  }

  characterBlockNumber() {
    return this.block >> 2;
  }
}
