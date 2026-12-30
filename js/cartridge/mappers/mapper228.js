import { Mapper } from "./mapper.js";
import { Mirror } from "../../mirror.js";

/**
 * Mapper 228 is used by the multicart boards of Active Enterprises. The bank numbers come mostly from the address that
 * is written to, rather than from the data.
 *
 * CPU $8000-$FFFF: 32 KB switchable PRG ROM bank, or a 16 KB bank that appears twice
 * PPU $0000-$1FFF: 8 KB switchable CHR ROM bank
 *
 * Action 52 has three PRG ROM chips of 512 KB, numbered 0, 1 and 3, which follow one another in the file. There is no
 * chip 2, so nothing answers when it is selected.
 *
 * The small RAM at $4020-$5FFF that is sometimes described for this mapper is not on the boards.
 *
 * Example games:
 *
 * Action 52
 * Cheetahmen II
 *
 */
export class MapperTwoHundredTwentyEight extends Mapper {
  id = 228;
  THREE_CHIPS = 96;           // 16 KB banks in a ROM with all of Action 52's chips
  BANKS_PER_CHIP = 32;
  mirrorMode = Mirror.VERTICAL;
  programChip = 0;
  programPage = 0;            // 16 KB bank within the chip
  sixteenKilobytes = false;
  characterBank = 0;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  mapReadByCPU(address) {
    if (address < 0x8000) {
      return -1;
    }
    let chip = this.programChip;
    if (this.programBanks === this.THREE_CHIPS) {
      if (chip === 2) {
        return -1;
      }
      chip = Math.min(chip, 2);       // Chip 3 is the third in the file
    }
    const bank = chip * this.BANKS_PER_CHIP
        + (this.sixteenKilobytes ? this.programPage : (this.programPage & ~0x01) | ((address >> 14) & 0x01));
    return bank * this.SIXTEEN_KILOBYTES_BANK + (address & 0x3FFF);
  }

  /**
   * Bank select ($8000-$FFFF)
   *
   * Address                                 Data
   * 15  bit  0                              7  bit  0
   * ---- ---- ---- ----                     ---- ----
   * 1xMH HPPP PPSx CCCC                     xxxx xxcc
   *   || |||| |||  ||||                            ||
   *   || |||| |||  ++++- High bits of the CHR bank ++- Low bits of the CHR bank
   *   || |||| ||+------- PRG mode (0: 32 KB, 1: 16 KB at both $8000 and $C000)
   *   || |+++-++-------- 16 KB PRG ROM bank within the chip
   *   |+-+-------------- PRG ROM chip
   *   +----------------- Mirroring (0: vertical, 1: horizontal)
   */
  mapWriteByCPU(address, data) {
    if (address < 0x8000) {
      return;
    }
    this.characterBank = ((address & 0x0F) << 2) | (data & 0x03);
    this.sixteenKilobytes = (address & 0x20) !== 0;
    this.programPage = (address >> 6) & 0x1F;
    this.programChip = (address >> 11) & 0x03;
    this.mirrorMode = address & 0x2000 ? Mirror.HORIZONTAL : Mirror.VERTICAL;
  }

  mapReadByPPU(address) {
    return this.characterBank * this.EIGHT_KILOBYTES_BANK + address;
  }

  mirror() {
    return this.mirrorMode;
  }

  /**
   * As if $00 had been written to $8000, which the games expect.
   */
  reset() {
    this.mapWriteByCPU(0x8000, 0x00);
  }
}
