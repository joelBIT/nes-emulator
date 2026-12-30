import { MapperNine } from "./mapper9.js";

/**
 * The iNES format assigns Mapper 10 (MMC4) to FxROM. It is a close relative of the MMC2 (Mapper 9), and handles the
 * character banks, their latches and the mirroring in the same way. The program banks are larger, and the latch of the
 * first pattern table reacts to more addresses.
 *
 * CPU $6000-$7FFF: 8 KB PRG RAM bank, battery backed
 * CPU $8000-$BFFF: 16 KB switchable PRG ROM bank
 * CPU $C000-$FFFF: 16 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$0FFF: Two 4 KB switchable CHR ROM banks
 * PPU $1000-$1FFF: Two 4 KB switchable CHR ROM banks
 *
 * Example games:
 *
 * Fire Emblem
 * Fire Emblem Gaiden
 * Famicom Wars
 *
 */
export class MapperTen extends MapperNine {
  id = 10;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  mapWriteByCPU(address, data) {
    /**
     *  PRG ROM bank select ($A000-$AFFF)
     *  7  bit  0
     *  ---- ----
     *  xxxx PPPP
     *       ||||
     *       ++++- Select 16 KB PRG ROM bank for CPU $8000-$BFFF
     *
     */
    if (address >= 0xA000 && address <= 0xAFFF) {
      this.programBank[0] = (data & 0x0F) * 2;      // The banks are kept in 8 KB units
      this.programBank[1] = this.programBank[0] + 1;
    } else {
      super.mapWriteByCPU(address, data);
    }
  }

  /**
   * PPU reads $0FD8 through $0FDF: latch 0 is set to $FD for subsequent reads
   * PPU reads $0FE8 through $0FEF: latch 0 is set to $FE for subsequent reads
   * The latch of the second pattern table works as in the MMC2.
   */
  mapReadByPPU(address) {
    const mapped = super.mapReadByPPU(address);     // Mapped first, the latch only affects the fetches that follow

    if (address >= 0x0FD8 && address <= 0x0FDF) {
      this.chrLatchA = 0xFD;
      this.characterBank[0] = this.latchDataA[0];
    } else if (address >= 0x0FE8 && address <= 0x0FEF) {
      this.chrLatchA = 0xFE;
      this.characterBank[0] = this.latchDataA[1];
    }
    return mapped;
  }

  reset() {
    super.reset();
    this.programBank[0] = 0;
    this.programBank[1] = 1;
    this.programBank[2] = this.programBanks * 2 - 2;
    this.programBank[3] = this.programBanks * 2 - 1;
  }
}
