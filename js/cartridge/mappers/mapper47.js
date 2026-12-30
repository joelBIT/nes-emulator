import { MapperFour } from "./mapper4.js";

/**
 * Mapper 47 is Nintendo's NES-QJ board, with two games on one cartridge. It is an MMC3 (Mapper 4) with one more
 * register, which picks the half of each ROM that the MMC3 works in. Each game has 128 KB of PRG ROM and 128 KB of CHR
 * ROM.
 *
 * CPU $6000-$7FFF: Block select register, there is no PRG RAM
 *
 * Example games:
 *
 * Super Spike V'Ball + Nintendo World Cup
 *
 */
export class MapperFortySeven extends MapperFour {
  id = 47;
  PROGRAM_BLOCK = 16;               // 8 KB banks
  CHARACTER_BLOCK = 0x20000;        // Bytes
  BLOCK_BITS = 0x01;
  block = 0;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  mapReadByCPU(address) {
    if (address < 0x8000) {
      return -1;      // The register cannot be read
    }
    const bank = this.programBankInBlock(this.programBank[(address - 0x8000) >> 13]);
    return bank * this.EIGHT_KILOBYTES_BANK + (address & 0x1FFF);
  }

  /**
   * @param bank      the 8 KB bank the MMC3 asks for
   * @returns the bank of the whole PRG ROM
   */
  programBankInBlock(bank) {
    return this.block * this.PROGRAM_BLOCK + (bank & 0x0F);
  }

  characterBlockNumber() {
    return this.block;
  }

  mapProgramRAM(address) {
    return -1;
  }

  handlesProgramRAM() {
    return true;
  }

  /**
   * Block select ($6000-$7FFF)
   * 7  bit  0
   * ---- ----
   * xxxx xxxB
   *         |
   *         +- Select the block
   *
   * The MMC3 only lets the write through while its PRG RAM is enabled and writable, see $A001 in Mapper 4.
   */
  mapWriteByCPU(address, data) {
    if (address < 0x8000) {
      if (this.programRamEnabled && !this.programRamProtected) {
        this.block = data & this.BLOCK_BITS;
      }
      return;
    }
    super.mapWriteByCPU(address, data);
  }

  mapReadByPPU(address) {
    return this.characterBlockNumber() * this.CHARACTER_BLOCK + (super.mapReadByPPU(address) & (this.CHARACTER_BLOCK - 1));
  }

  reset() {
    super.reset();
    this.block = 0;
  }
}
