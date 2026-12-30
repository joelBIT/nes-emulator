import { BankedMapper } from "./bankedMapper.js";

/**
 * Mapper 31 is a board for music albums, which banks the PRG ROM as the NSF music format does.
 *
 * CPU $5000-$5FFF: Bank registers
 * CPU $8000-$FFFF: Eight 4 KB switchable PRG ROM banks
 * PPU $0000-$1FFF: 8 KB CHR RAM
 *
 * Example games:
 *
 * 2A03 Puritans
 * Famicompo Pico
 */
export class MapperThirtyOne extends BankedMapper {
  id = 31;
  bank = new Array(8);

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  /**
   * The lowest three address bits select the window that the bank is for.
   */
  writeRegister(address, data) {
    if (address >= 0x5000) {
      this.bank[address & 0x07] = data;
    }
  }

  mapReadByCPU(address) {
    if (address < 0x8000) {
      return -1;
    }
    return this.bank[(address >> 12) & 0x07] * this.FOUR_KILOBYTES_BANK + (address & 0x0FFF);
  }

  reset() {
    super.reset();
    this.bank = [0, 0, 0, 0, 0, 0, 0, 0xFF];      // The last bank is at $F000 from the start
  }
}
