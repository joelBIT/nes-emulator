import { BankedMapper } from "./bankedMapper.js";
import { MIRROR_MODES } from "./bankedMapper.js";
import { Mirror } from "../../mirror.js";

/**
 * Mapper 32 is the Irem G-101.
 *
 * CPU $8000-$9FFF: 8 KB PRG ROM bank, switchable or fixed to the second last bank
 * CPU $A000-$BFFF: 8 KB switchable PRG ROM bank
 * CPU $C000-$DFFF: 8 KB PRG ROM bank, fixed to the second last bank or switchable
 * CPU $E000-$FFFF: 8 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$1FFF: Eight 1 KB switchable CHR ROM banks
 *
 * Submapper 1 is Major League's board, which only shows one screen and cannot swap the PRG banks.
 *
 * Example games:
 *
 * Image Fight
 * Major League
 * Kaiketsu Yanchamaru 2
 */
export class MapperThirtyTwo extends BankedMapper {
  id = 32;
  oneScreen;
  programRegister = 0;
  swapMode = false;

  constructor(programBanks, characterBanks, submapper = 0) {
    super(programBanks, characterBanks);
    this.oneScreen = submapper === 1;
  }

  getId() {
    return this.id;
  }

  /**
   * $8000: PRG bank, $9000: bit 0 mirroring and bit 1 PRG mode, $A000: PRG bank, $B000-$B007: CHR banks
   */
  mapWriteByCPU(address, data) {
    switch (address & 0xF000) {
      case 0x8000:
        this.programRegister = data & 0x1F;
        this.updateProgramBanks();
        break;
      case 0x9000:
        if (!this.oneScreen) {
          this.mirrorMode = MIRROR_MODES[data & 0x01];
          this.swapMode = (data & 0x02) !== 0;
          this.updateProgramBanks();
        }
        break;
      case 0xA000:
        this.programBank[1] = data & 0x1F;
        break;
      case 0xB000:
        this.characterBank[address & 0x07] = data;
        break;
    }
  }

  updateProgramBanks() {
    const secondLast = this.lastProgramBank() - 1;
    this.programBank[0] = this.swapMode ? secondLast : this.programRegister;
    this.programBank[2] = this.swapMode ? this.programRegister : secondLast;
  }

  handlesProgramRAM() {
    return true;
  }

  reset() {
    super.reset();
    if (this.oneScreen) {
      this.mirrorMode = Mirror.SINGLE_SCREEN_HIGH;
    }
    this.programRegister = 0;
    this.swapMode = false;
    this.updateProgramBanks();
  }
}
