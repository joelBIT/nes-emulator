import { Mapper } from "./mapper.js";
import { Mirror } from "../../mirror.js";

/**
 * Mapper 68 is the Sunsoft-4. Apart from bank switching it can show parts of its CHR ROM as nametables, so that a
 * whole background can be swapped with a single write.
 *
 * CPU $6000-$7FFF: 8 KB PRG RAM (optional), disabled until enabled by the game
 * CPU $8000-$BFFF: 16 KB switchable PRG ROM bank
 * CPU $C000-$FFFF: 16 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$07FF: 2 KB switchable CHR ROM bank
 * PPU $0800-$0FFF: 2 KB switchable CHR ROM bank
 * PPU $1000-$17FF: 2 KB switchable CHR ROM bank
 * PPU $1800-$1FFF: 2 KB switchable CHR ROM bank
 * PPU $2000-$2FFF: Nametables, either the console's own memory or two 1 KB CHR ROM banks
 *
 * The licensing chip and external ROM of Nantettatte!! Baseball are not implemented.
 *
 * Example games:
 *
 * After Burner
 * After Burner II
 * Maharaja
 *
 */
export class MapperSixtyEight extends Mapper {
  id = 68;
  mirrorMode = Mirror.HARDWARE;

  programRamEnabled = false;
  nameTableRomEnabled = false;
  programBank = 0;

  characterBank = new Uint8Array(4);
  nameTableBank = new Uint8Array(2);      // 1 KB CHR ROM banks used as the low and the high nametable

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  mapReadByCPU(address) {
    if (address >= 0x8000 && address <= 0xBFFF) {
      return this.programBank * this.SIXTEEN_KILOBYTES_BANK + (address & 0x3FFF);
    }

    if (address >= 0xC000 && address <= 0xFFFF) {
      return (this.programBanks - 1) * this.SIXTEEN_KILOBYTES_BANK + (address & 0x3FFF);
    }

    return -1;    // $6000-$7FFF with the RAM disabled: nothing is mapped, see handlesProgramRAM()
  }

  /**
   * $8000-$BFFF: CHR ROM bank for each quarter of the pattern tables, one register per $1000
   * $C000-$DFFF: CHR ROM bank for the low ($C000) and high ($D000) nametable
   *
   * Nametable control ($E000-$EFFF)
   * 7  bit  0
   * ---- ----
   * xxxS xxMM
   *    |   ||
   *    |   ++- Mirroring (0: vertical; 1: horizontal; 2: single screen low; 3: single screen high)
   *    +------ Nametable source (0: the console's memory; 1: CHR ROM)
   *
   * PRG ROM bank ($F000-$FFFF)
   * 7  bit  0
   * ---- ----
   * xxxR PPPP
   *    | ||||
   *    | ++++- Select 16 KB PRG ROM bank for CPU $8000-$BFFF
   *    +------ Enable PRG RAM
   */
  mapWriteByCPU(address, data) {
    switch (address & 0xF000) {
      case 0x8000:
      case 0x9000:
      case 0xA000:
      case 0xB000:
        this.characterBank[(address >> 12) & 0x03] = data;
        break;
      case 0xC000:
      case 0xD000:
        // Bit 7 does not exist, nametables always come from the last 128 KB of CHR ROM
        this.nameTableBank[(address >> 12) & 0x01] = data | 0x80;
        break;
      case 0xE000:
        this.mirrorMode = [Mirror.VERTICAL, Mirror.HORIZONTAL, Mirror.SINGLE_SCREEN_LOW,
          Mirror.SINGLE_SCREEN_HIGH][data & 0x03];
        this.nameTableRomEnabled = (data & 0x10) !== 0;
        break;
      case 0xF000:
        this.programBank = data & 0x0F;
        this.programRamEnabled = (data & 0x10) !== 0;
        break;
    }
  }

  mapReadByPPU(address) {
    return this.characterBank[address >> 11] * this.TWO_KILOBYTES_BANK + (address & 0x07FF);
  }

  hasCharacterNameTables() {
    return this.nameTableRomEnabled && this.hasCharacterBanks();
  }

  /**
   * The mirroring decides which of the two banks each of the four nametables shows.
   *
   * @param address       the address within the four nametables, 0x000 - 0xFFF
   * @returns {number}    the address in CHR ROM
   */
  mapNameTableByPPU(address) {
    let table;
    switch (this.mirrorMode) {
      case Mirror.VERTICAL:
        table = (address >> 10) & 0x01;
        break;
      case Mirror.HORIZONTAL:
        table = (address >> 11) & 0x01;
        break;
      default:
        table = this.mirrorMode === Mirror.SINGLE_SCREEN_HIGH ? 1 : 0;
    }
    return this.nameTableBank[table] * this.ONE_KILOBYTE_BANK + (address & 0x03FF);
  }

  handlesProgramRAM() {
    return !this.programRamEnabled;
  }

  mirror() {
    return this.mirrorMode;
  }

  reset() {
    this.mirrorMode = Mirror.HARDWARE;
    this.programRamEnabled = false;
    this.nameTableRomEnabled = false;
    this.programBank = 0;
    this.characterBank.fill(0);
    this.nameTableBank.fill(0x80);
  }
}
