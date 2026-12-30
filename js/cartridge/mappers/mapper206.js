import { Mapper } from "./mapper.js";

/**
 * Mapper 206 is used by boards with the Namco 108 and its relatives, which Nintendo calls DxROM. It is the forerunner of
 * the MMC3 (Mapper 4) and has the same bank registers, but no scanline counter, no control of the mirroring, no choice
 * of bank layout and no PRG RAM.
 *
 * CPU $8000-$9FFF: 8 KB switchable PRG ROM bank
 * CPU $A000-$BFFF: 8 KB switchable PRG ROM bank
 * CPU $C000-$FFFF: Two 8 KB PRG ROM banks, fixed to the last two banks
 * PPU $0000-$0FFF: Two 2 KB switchable CHR ROM banks
 * PPU $1000-$1FFF: Four 1 KB switchable CHR ROM banks
 *
 * Submapper 1 is the boards with 32 KB of PRG ROM that is not switched at all.
 *
 * Example games:
 *
 * Gauntlet
 * R.B.I. Baseball
 * Babel no Tou
 *
 */
export class MapperTwoHundredSix extends Mapper {
  id = 206;
  fixedProgram;
  targetBankRegister = 0;
  bankRegister = new Uint8Array(8);

  constructor(programBanks, characterBanks, submapper = 0) {
    super(programBanks, characterBanks);
    this.fixedProgram = submapper === 1;
  }

  getId() {
    return this.id;
  }

  mapReadByCPU(address) {
    if (address < 0x8000) {
      return -1;      // Nothing there
    }
    if (this.fixedProgram) {
      return address & 0x7FFF;
    }
    const slot = (address - 0x8000) >> 13;
    const bank = slot < 2 ? this.bankRegister[6 + slot] : this.programBanks * 2 - 4 + slot;
    return bank * this.EIGHT_KILOBYTES_BANK + (address & 0x1FFF);
  }

  handlesProgramRAM() {
    return true;
  }

  /**
   * Bank select ($8000-$9FFE, even)         Bank data ($8001-$9FFF, odd)
   * 7  bit  0                               7  bit  0
   * ---- ----                               ---- ----
   * xxxx xRRR                               xxDD DDDD
   *       |||                                 || ||||
   *       +++- Register to update             ++-++++- New bank value
   *
   * R0, R1: 2 KB CHR banks at $0000 and $0800, numbered in 1 KB units and always even
   * R2 - R5: 1 KB CHR banks at $1000, $1400, $1800 and $1C00
   * R6, R7: 8 KB PRG ROM banks at $8000 and $A000, four bits wide
   */
  mapWriteByCPU(address, data) {
    if (address < 0x8000 || address > 0x9FFF) {
      return;
    }
    if ((address & 0x01) === 0) {
      this.targetBankRegister = data & 0x07;
    } else if (this.targetBankRegister >= 6) {
      this.bankRegister[this.targetBankRegister] = data & 0x0F;
    } else {
      this.bankRegister[this.targetBankRegister] = data & (this.targetBankRegister < 2 ? 0x3E : 0x3F);
    }
  }

  mapReadByPPU(address) {
    let bank;
    if (address < 0x1000) {
      bank = this.bankRegister[address >> 11] + ((address >> 10) & 0x01);
    } else {
      bank = this.bankRegister[(address >> 10) - 2];
    }
    return bank * this.ONE_KILOBYTE_BANK + (address & 0x03FF);
  }

  reset() {
    this.targetBankRegister = 0;
    this.bankRegister.set([0, 2, 4, 5, 6, 7, 0, 1]);
  }
}
