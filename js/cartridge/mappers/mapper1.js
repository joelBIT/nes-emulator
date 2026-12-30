import { Mirror } from "../../mirror.js";
import { Mapper } from "./mapper.js";

/**
 * Mapper 1 is used to designate the SxROM boardset, all of which use Nintendo's MMC1.
 *
 * CPU $6000-$7FFF: 8 KB PRG RAM bank, (optional), switchable on boards with 16 or 32 KB
 * CPU $8000-$BFFF: 16 KB PRG ROM bank, either switchable or fixed to the first bank
 * CPU $C000-$FFFF: 16 KB PRG ROM bank, either fixed to the last bank or switchable
 * PPU $0000-$0FFF: 4 KB switchable CHR bank
 * PPU $1000-$1FFF: 4 KB switchable CHR bank
 * Through writes to the MMC1 control register, it is possible for the program to swap the fixed and switchable PRG ROM
 * banks or to set up 32 KB PRG bankswitching (like BNROM), but most games use the default setup, which is similar to that of UxROM.
 *
 * Example games:
 *
 * The Legend of Zelda
 * Mega Man 2
 * Metroid
 * Teenage Mutant Ninja Turtles
 * Castlevania 2
 * Chip n' Dale
 * Double Dragon
 *
 */
export class MapperOne extends Mapper {
  id = 1;
  mirrorMode = Mirror.HARDWARE;

  shiftRegister = new Uint8Array(1);
  writeCounter = new Uint8Array(1);
  controlRegister = new Uint8Array(1);

  // Kept as written. Which banks they select depends on the control register at the time of each access.
  characterRegister = new Uint8Array(2);
  programRegister = new Uint8Array(1);

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  /**
   * PRG ROM bank mode, bits 2 and 3 of the control register:
   *  0, 1: switch 32 KB at $8000, ignoring the low bit of the bank number
   *  2:    fix the first bank at $8000 and switch 16 KB at $C000
   *  3:    fix the last bank at $C000 and switch 16 KB at $8000
   *
   * The program register only reaches 256 KB. Boards with 512 KB (SUROM, used by Dragon Warrior III and IV) use bit 4
   * of the first character register to choose the half, and the modes above work within that half.
   */
  mapReadByCPU(address) {
    if (address < 0x8000) {
      return -1;      // PRG RAM disabled: nothing is mapped, so there is no ROM address
    }
    const programMode = (this.controlRegister[0] >> 2) & 0x03;
    const half = this.programBanks > 16 ? this.characterRegister[0] & 0x10 : 0;     // First bank of the 256 KB half
    const bank = half | (this.programRegister[0] & 0x0F);

    if (programMode < 2) {
      return (bank >> 1) * this.THIRTY_TWO_KILOBYTES_BANK + (address & 0x7FFF);
    }

    const upper = address >= 0xC000;
    if (programMode === 2) {
      return (upper ? bank : half) * this.SIXTEEN_KILOBYTES_BANK + (address & 0x3FFF);
    }
    const last = half | (Math.min(this.programBanks, 16) - 1);
    return (upper ? last : bank) * this.SIXTEEN_KILOBYTES_BANK + (address & 0x3FFF);
  }

  /**
   * Boards with CHR RAM have no use for bits 2 and 3 of the first character register as CHR bank bits, so those with
   * more than 8 KB of PRG RAM (SOROM and SXROM) select its 8 KB bank with them.
   */
  mapProgramRAM(address) {
    // Boards with CHR ROM and more than 8 KB of RAM pick the bank with another bit than those with CHR RAM
    if (address >= 0x8000 || !this.isProgramRAMEnabled()
        || (this.characterBanks > 0 && this.programRamBytes <= this.EIGHT_KILOBYTES_BANK)) {
      return -1;
    }
    const bank = this.characterBanks > 0 ? (this.characterRegister[0] >> 4) & 0x01
        : (this.characterRegister[0] >> 2) & 0x03;
    return bank * this.EIGHT_KILOBYTES_BANK + (address & 0x1FFF);
  }

  /**
   * Bit 4 of the program register disables the PRG RAM, leaving $6000-$7FFF open.
   */
  isProgramRAMEnabled() {
    return (this.programRegister[0] & 0x10) === 0;
  }

  handlesProgramRAM() {
    return !this.isProgramRAMEnabled();
  }

  /**
   * The serial port takes no bit from a write on the cycle after another write, which read-modify-write instructions
   * make. A reset (bit 7) is never ignored.
   */
  mapWriteByCPU(address, data, followsWrite = false) {
    if (address < 0x8000) {
      return;     // A write to disabled PRG RAM, the serial port does not see it
    }
    if (data & 0x80) {
      this.shiftRegister[0] = 0x00;
      this.writeCounter[0] = 0;
      this.controlRegister[0] = this.controlRegister[0] | 0x0C;
    } else if (!followsWrite) {
      this.shiftRegister[0] |= (data & 0x01) << this.writeCounter[0];
      this.writeCounter[0]++;
      
      if (this.writeCounter[0] === 5) {
        const targetRegister = (address >> 13) & 0x03;    // Get Mapper Target Register, by examining bits 13 & 14 of the address

        if (targetRegister === 0) {     // 0x8000 - 0x9FFF
          this.controlRegister[0] = this.shiftRegister[0] & 0x1F;

          switch (this.controlRegister[0] & 0x03) {
            case 0:
              this.mirrorMode = Mirror.SINGLE_SCREEN_LOW;
              break;
            case 1:
              this.mirrorMode = Mirror.SINGLE_SCREEN_HIGH;
              break;
            case 2:
              this.mirrorMode = Mirror.VERTICAL;
              break;
            case 3:
              this.mirrorMode = Mirror.HORIZONTAL;
              break;
          }
        } else if (targetRegister === 1) {      // 0xA000 - 0xBFFF
          this.characterRegister[0] = this.shiftRegister[0];
        } else if (targetRegister === 2) {      // 0xC000 - 0xDFFF
          this.characterRegister[1] = this.shiftRegister[0];
        } else {                                // 0xE000 - 0xFFFF
          this.programRegister[0] = this.shiftRegister[0];
        }
        this.shiftRegister[0] = 0x00;
        this.writeCounter[0] = 0;
      }
    }
  }

  /**
   * Bit 4 of the control register selects two 4 KB banks, or one 8 KB bank that ignores the low bit of the number.
   */
  mapReadByPPU(address) {
    if (this.controlRegister[0] & 0x10) {
      return this.characterRegister[address >> 12] * this.FOUR_KILOBYTES_BANK + (address & 0x0FFF);
    }
    return (this.characterRegister[0] >> 1) * this.EIGHT_KILOBYTES_BANK + address;
  }

  mapCharacterRAM(address) {
    return this.mapReadByPPU(address);      // CHR RAM is banked the same way as CHR ROM
  }

  mirror() {
    return this.mirrorMode;
  }

  reset() {
    this.mirrorMode = Mirror.HARDWARE;
    this.controlRegister[0] = 0x0C;     // Last bank fixed at $C000, 8 KB of character memory
    this.shiftRegister[0] = 0x00;
    this.writeCounter[0] = 0x00;

    this.characterRegister.fill(0);
    this.programRegister[0] = 0;
  }
}
