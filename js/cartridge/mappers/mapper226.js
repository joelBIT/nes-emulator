import { Mapper } from "./mapper.js";
import { Mirror } from "../../mirror.js";

/**
 * Mapper 226 is used by multicarts such as 76-in-1.
 *
 * CPU $8000-$FFFF: 32 KB switchable PRG ROM bank, or a 16 KB bank that appears twice
 * PPU $0000-$1FFF: 8 KB CHR RAM
 *
 * The boards can also write protect the CHR RAM, which no game is known to rely on and is left out.
 *
 * Example games:
 *
 * 76-in-1
 * Super 42-in-1
 *
 */
export class MapperTwoHundredTwentySix extends Mapper {
  id = 226;
  registers = new Uint8Array(2);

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
    const [low, high] = this.registers;
    let bank = (low & 0x1F) | ((low & 0x80) >> 2) | ((high & 0x01) << 6);
    if ((low & 0x20) === 0) {
      bank = (bank & ~0x01) | ((address >> 14) & 0x01);
    }
    return bank * this.SIXTEEN_KILOBYTES_BANK + (address & 0x3FFF);
  }

  /**
   * Two registers in $8000-$FFFF, the lowest address bit selects between them
   *
   * Even addresses                          Odd addresses
   * 7  bit  0                               7  bit  0
   * ---- ----                               ---- ----
   * PMOP PPPP                               xxxx xxxH
   * |||| ||||                                       |
   * |||+-++++- Bits 0-4 of the PRG ROM bank         +- Bit 6 of the PRG ROM bank
   * ||+------- PRG mode (0: 32 KB, 1: 16 KB at both $8000 and $C000)
   * |+-------- Mirroring (0: horizontal, 1: vertical)
   * +--------- Bit 5 of the PRG ROM bank
   */
  mapWriteByCPU(address, data) {
    if (address >= 0x8000) {
      this.registers[address & 0x01] = data;
    }
  }

  mapReadByPPU(address) {
    return address;
  }

  mirror() {
    return this.registers[0] & 0x40 ? Mirror.VERTICAL : Mirror.HORIZONTAL;
  }

  /**
   * The multicart clears its registers on a reset, which brings back the menu.
   */
  reset() {
    this.registers.fill(0);
  }
}
