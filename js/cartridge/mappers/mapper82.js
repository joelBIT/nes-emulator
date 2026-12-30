import { MapperEighty } from "./mapper80.js";

/**
 * Mapper 82 is used by boards with Taito's X1-017, a relative of the X1-005 (Mapper 80). The character banks and the
 * mirroring are selected in the same way, but the two halves of the pattern tables can change places, the program bank
 * numbers start at bit 2, and there is more RAM.
 *
 * CPU $6000-$73FF: 5 KB PRG RAM in three parts, each opened by a key of its own
 * CPU $7EF0-$7EFC: Registers
 * CPU $8000-$DFFF: Three 8 KB switchable PRG ROM banks
 * CPU $E000-$FFFF: 8 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$0FFF: Two 2 KB switchable CHR ROM banks, or four of 1 KB
 * PPU $1000-$1FFF: Four 1 KB switchable CHR ROM banks, or two of 2 KB
 *
 * The chip also has an IRQ counter, which the games do not use. It is left out.
 *
 * Example games:
 *
 * SD Keiji - Blader
 * Kyuukyoku Harikiri Stadium
 *
 */
export class MapperEightyTwo extends MapperEighty {
  id = 82;
  RAM_KEYS = [0xCA, 0x69, 0x84];      // For $6000-$67FF, $6800-$6FFF and $7000-$73FF
  openRAM = [false, false, false];
  swappedHalves = false;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  mapProgramRAM(address) {
    if (address < 0x6000 || address > 0x73FF || !this.openRAM[(address - 0x6000) >> 11]) {
      return -1;
    }
    return address & 0x1FFF;
  }

  /**
   * $7EF0 - $7EF5: the character banks, as in Mapper 80
   * $7EF6: bit 0 selects the mirroring (0: horizontal, 1: vertical), bit 1 swaps the halves of the pattern tables
   * $7EF7 - $7EF9: the keys of the three parts of the RAM, any other value closes the part
   * $7EFA - $7EFC: bits 2-5 select the PRG ROM bank at $8000, $A000 and $C000
   */
  mapWriteByCPU(address, data) {
    if (address < 0x7EF0 || address > 0x7EFF) {
      return;
    }
    const register = address & 0x0F;
    if (register <= 6) {
      super.mapWriteByCPU(address, data);
      if (register === 6) {
        this.swappedHalves = (data & 0x02) !== 0;
      }
    } else if (register <= 9) {
      this.openRAM[register - 7] = data === this.RAM_KEYS[register - 7];
    } else if (register <= 12) {
      this.programBank[register - 10] = this.programBankNumber(data);
    }
  }

  programBankNumber(data) {
    return (data >> 2) & 0x0F;
  }

  mapReadByPPU(address) {
    return super.mapReadByPPU(this.swappedHalves ? address ^ 0x1000 : address);
  }

  reset() {
    super.reset();
    this.openRAM.fill(false);
    this.swappedHalves = false;
  }
}
