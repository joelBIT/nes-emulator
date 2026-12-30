import { Mapper } from "./mapper.js";
import { Mirror } from "../../mirror.js";

/**
 * Mapper 225 is used by the ET-4310 and K-1010 multicart boards. Everything about the banks comes from the address that
 * is written to, the data is not used.
 *
 * CPU $5800-$5FFF: four 4-bit registers of RAM, which the menu can remember things in
 * CPU $8000-$FFFF: 32 KB switchable PRG ROM bank, or a 16 KB bank that appears twice
 * PPU $0000-$1FFF: 8 KB switchable CHR ROM bank
 *
 * Not every board has the RAM. It is given to all of them, as a game does no harm on a board that has more than it needs.
 *
 * Example games:
 *
 * 52 Games
 * 58-in-1
 * 64-in-1
 *
 */
export class MapperTwoHundredTwentyFive extends Mapper {
  id = 225;
  mirrorMode = Mirror.VERTICAL;
  programPage = 0;            // 16 KB bank
  sixteenKilobytes = false;
  characterBank = 0;
  ram = new Uint8Array(4);    // Kept through a reset of the console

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
    const bank = this.sixteenKilobytes ? this.programPage : (this.programPage & ~0x01) | ((address >> 14) & 0x01);
    return bank * this.SIXTEEN_KILOBYTES_BANK + (address & 0x3FFF);
  }

  /**
   * $5800-$5FFF, the four registers repeated
   */
  readRegister(address) {
    if (address >= 0x5800 && address <= 0x5FFF) {
      return this.ram[address & 0x03];
    }
  }

  writeRegister(address, data) {
    if (address >= 0x5800 && address <= 0x5FFF) {
      this.ram[address & 0x03] = data & 0x0F;
    }
  }

  /**
   * Bank select ($8000-$FFFF)
   * 15  bit  0
   * ---- ---- ---- ----
   * 1HMO PPPP PPCC CCCC
   *  ||| |||| ||||  ||
   *  ||| |||| ||++-++++- 8 KB CHR ROM bank
   *  ||| ++++-++-------- 16 KB PRG ROM bank
   *  ||+---------------- PRG mode (0: 32 KB, 1: 16 KB at both $8000 and $C000)
   *  |+----------------- Mirroring (0: vertical, 1: horizontal)
   *  +------------------ High bit of both bank numbers
   */
  mapWriteByCPU(address) {
    if (address < 0x8000) {
      return;
    }
    const high = (address >> 14) & 0x01;
    this.characterBank = (high << 6) | (address & 0x3F);
    this.programPage = (high << 6) | ((address >> 6) & 0x3F);
    this.sixteenKilobytes = (address & 0x1000) !== 0;
    this.mirrorMode = address & 0x2000 ? Mirror.HORIZONTAL : Mirror.VERTICAL;
  }

  mapReadByPPU(address) {
    return this.characterBank * this.EIGHT_KILOBYTES_BANK + address;
  }

  mirror() {
    return this.mirrorMode;
  }

  /**
   * Back to the menu, as if $8000 had been written to.
   */
  reset() {
    this.mapWriteByCPU(0x8000);
  }
}
