import { Mapper } from "./mapper.js";

/**
 * Mapper 87 is used by simple boards from Jaleco and Konami that switch only the character memory. The bank select
 * register is where other boards have their PRG RAM, and its two bits are the other way round.
 *
 * CPU $8000-$FFFF: 16 or 32 KB PRG ROM, not switchable
 * PPU $0000-$1FFF: 8 KB switchable CHR ROM bank
 *
 * Example games:
 *
 * City Connection
 * Ninja Jajamaru-kun
 * The Goonies (Japan)
 *
 */
export class MapperEightySeven extends Mapper {
  id = 87;
  characterBank = 0;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  mapReadByCPU(address) {
    if (address < 0x8000) {
      return -1;      // The register cannot be read, and there is no RAM
    }
    return address & 0x7FFF;      // A 16 KB ROM appears twice, as reads wrap at the end of the ROM
  }

  handlesProgramRAM() {
    return true;
  }

  /**
   * Bank select ($6000-$7FFF)
   * 7  bit  0
   * ---- ----
   * xxxx xxLH
   *        ||
   *        |+- High bit of the 8 KB CHR ROM bank for PPU $0000-$1FFF
   *        +-- Low bit of the bank
   */
  mapWriteByCPU(address, data) {
    if (address >= 0x6000 && address <= 0x7FFF) {
      this.characterBank = ((data & 0x01) << 1) | ((data & 0x02) >> 1);
    }
  }

  mapReadByPPU(address) {
    return this.characterBank * this.EIGHT_KILOBYTES_BANK + address;
  }

  reset() {
    this.characterBank = 0;
  }
}
