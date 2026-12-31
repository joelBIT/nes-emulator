import { MapperSeventyNine } from "./mapper79.js";
import { Mirror } from "../../mirror.js";

/**
 * Mapper 113 is the HES NTD-8 board, used for multicarts of games made for the boards of Mapper 79. Its register is in
 * the same place, with more bank bits and one for the mirroring.
 *
 * CPU $8000-$FFFF: 32 KB switchable PRG ROM bank
 * PPU $0000-$1FFF: 8 KB switchable CHR ROM bank
 *
 * Example games:
 *
 * HES 6-in-1
 * Mind Blower Pak
 * Total Funpak
 *
 */
export class MapperOneHundredThirteen extends MapperSeventyNine {
  mirrorMode = Mirror.HARDWARE;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  /**
   * Bank select, at the addresses in $4100-$5FFF that have bit 8 set
   * 7  bit  0
   * ---- ----
   * MCPP PCCC
   * |||| ||||
   * |||| |+++- Select 8 KB CHR ROM bank for PPU $0000-$1FFF, low bits
   * ||++-+---- Select 32 KB PRG ROM bank for CPU $8000-$FFFF
   * |+-------- High bit of the CHR ROM bank
   * +--------- Mirroring (0: horizontal, 1: vertical)
   */
  writeRegister(address, data) {
    if ((address & 0xE100) === 0x4100) {
      this.characterBank = (data & 0x07) | ((data >> 3) & 0x08);
      this.programBank = (data >> 3) & 0x07;
      this.mirrorMode = data & 0x80 ? Mirror.VERTICAL : Mirror.HORIZONTAL;
    }
  }

  mirror() {
    return this.mirrorMode;
  }

  reset() {
    super.reset();
    this.mirrorMode = Mirror.HARDWARE;
  }
}
