import { Mapper } from "./mapper.js";
import { Mirror } from "../../mirror.js";

/**
 * Mapper 71 is used by the unlicensed boards of Camerica and Codemasters. They work much like UxROM (Mapper 2), with the
 * bank select register in another place.
 *
 * CPU $8000-$BFFF: 16 KB switchable PRG ROM bank
 * CPU $C000-$FFFF: 16 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$1FFF: 8 KB CHR RAM
 *
 * The board of Fire Hawk (submapper 1) also selects which single screen the nametables show. The other boards have the
 * mirroring wired, and never write there, so no submapper is needed to tell them apart.
 *
 * Example games:
 *
 * Fire Hawk
 * Micro Machines
 * The Fantastic Adventures of Dizzy
 *
 */
export class MapperSeventyOne extends Mapper {
  id = 71;
  mirrorMode = Mirror.HARDWARE;
  programBank = 0;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  mapReadByCPU(address) {
    const bank = address >= 0xC000 ? this.programBanks - 1 : this.programBank;
    return bank * this.SIXTEEN_KILOBYTES_BANK + (address & 0x3FFF);
  }

  /**
   * Bank select ($C000-$FFFF)
   * 7  bit  0
   * ---- ----
   * xxxx PPPP
   *      ||||
   *      ++++- Select 16 KB PRG ROM bank for CPU $8000-$BFFF. Bits beyond the size of the ROM are ignored.
   *
   * Mirroring, Fire Hawk only ($9000-$9FFF)
   * 7  bit  0
   * ---- ----
   * xxxM xxxx
   *    |
   *    +------ Select 1 KB VRAM page for all 4 nametables
   */
  mapWriteByCPU(address, data) {
    if (address >= 0xC000) {
      this.programBank = data % this.programBanks;
    } else if (address >= 0x9000 && address <= 0x9FFF) {
      this.mirrorMode = data & 0x10 ? Mirror.SINGLE_SCREEN_HIGH : Mirror.SINGLE_SCREEN_LOW;
    }
  }

  mapReadByPPU(address) {
    return address;
  }

  mirror() {
    return this.mirrorMode;
  }

  reset() {
    this.mirrorMode = Mirror.HARDWARE;
    this.programBank = 0;
  }
}
