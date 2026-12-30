import { BankedMapper } from "./bankedMapper.js";
import { Mirror } from "../../mirror.js";

/**
 * Mapper 30 is UNROM 512, a board for new games.
 *
 * CPU $8000-$BFFF: 16 KB switchable PRG ROM bank
 * CPU $C000-$FFFF: 16 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$1FFF: 8 KB switchable CHR RAM bank, of four
 *
 * Saving by writing to the flash memory the program is in is not implemented.
 *
 * Example games:
 *
 * Mystic Origins
 */
export class MapperThirty extends BankedMapper {
  id = 30;
  registerStart;          // Where in memory the register begins
  nameTables;             // "fixed", "one screen" or "switchable"
  characterRamBank = 0;

  constructor(programBanks, characterBanks, registerStart = 0x8000, nameTables = "fixed") {
    super(programBanks, characterBanks);
    this.registerStart = registerStart;
    this.nameTables = nameTables;
  }

  getId() {
    return this.id;
  }

  /**
   * 7  bit  0
   * ---- ----
   * NCCP PPPP
   * |||| ||||
   * |||+-++++- PRG bank
   * |++------- CHR RAM bank
   * +--------- Which screen, or which mirroring, on the boards that let the game choose
   */
  mapWriteByCPU(address, data) {
    if (address < this.registerStart) {
      return;
    }
    this.setProgram16(0, data & 0x1F);
    this.characterRamBank = (data >> 5) & 0x03;
    const second = (data & 0x80) !== 0;
    if (this.nameTables === "one screen") {
      this.mirrorMode = second ? Mirror.SINGLE_SCREEN_HIGH : Mirror.SINGLE_SCREEN_LOW;
    } else if (this.nameTables === "switchable") {
      this.mirrorMode = second ? Mirror.VERTICAL : Mirror.HORIZONTAL;
    }
  }

  mapCharacterRAM(address) {
    return this.characterRamBank * this.EIGHT_KILOBYTES_BANK + address;
  }

  reset() {
    super.reset();
    this.setProgram16(1, this.programBanks - 1);
    this.characterRamBank = 0;
    if (this.nameTables === "one screen") {
      this.mirrorMode = Mirror.SINGLE_SCREEN_LOW;
    }
  }
}
