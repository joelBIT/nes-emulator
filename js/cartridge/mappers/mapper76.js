import { MapperTwoHundredSix } from "./mapper206.js";

/**
 * Mapper 76 is the Namcot 3446 board. It has a Namco 108, as Mapper 206 does, wired so that the four registers for 1 KB
 * character banks select 2 KB banks instead, which gives twice the CHR ROM. R0 and R1 are not connected.
 *
 * CPU $8000-$9FFF: 8 KB switchable PRG ROM bank
 * CPU $A000-$BFFF: 8 KB switchable PRG ROM bank
 * CPU $C000-$FFFF: Two 8 KB PRG ROM banks, fixed to the last two banks
 * PPU $0000-$1FFF: Four 2 KB switchable CHR ROM banks, from R2 - R5
 *
 * Example games:
 *
 * Megami Tensei: Digital Devil Story
 *
 */
export class MapperSeventySix extends MapperTwoHundredSix {
  id = 76;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  mapReadByPPU(address) {
    return this.bankRegister[2 + (address >> 11)] * this.TWO_KILOBYTES_BANK + (address & 0x07FF);
  }

  reset() {
    super.reset();
    this.bankRegister.set([0, 1, 2, 3], 2);     // The first 8 KB of CHR ROM
  }
}
