import { BankedMapper } from "./bankedMapper.js";
import { Mirror } from "../../mirror.js";

/**
 * Mapper 65 is the Irem H3001.
 *
 * CPU $8000-$9FFF: 8 KB PRG ROM bank, switchable or fixed to the second last bank
 * CPU $A000-$BFFF: 8 KB switchable PRG ROM bank
 * CPU $C000-$DFFF: 8 KB PRG ROM bank, fixed to the second last bank or switchable
 * CPU $E000-$FFFF: 8 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$1FFF: Eight 1 KB switchable CHR ROM banks
 *
 * Example games:
 *
 * Daiku no Gen San 2
 * Kaiketsu Yanchamaru 3
 * Spartan X 2
 */
export class MapperSixtyFive extends BankedMapper {
  id = 65;
  programRegister = 0;
  swapMode = false;
  irqEnabled = false;
  irqCounter = 0;
  irqReload = 0;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  /**
   * $8000: PRG bank, $9000: PRG mode, $9001: mirroring, $9003: IRQ enable, $9004: IRQ reload,
   * $9005 and $9006: reload value, high and low byte, $A000: PRG bank, $B000-$B007: CHR banks
   */
  mapWriteByCPU(address, data) {
    switch (address & 0xF007) {
      case 0x8000:
        this.programRegister = data;
        this.updateProgramBanks();
        break;
      case 0x9000:
        this.swapMode = (data & 0x80) !== 0;
        this.updateProgramBanks();
        break;
      case 0x9001:
        this.mirrorMode = [Mirror.VERTICAL, Mirror.SINGLE_SCREEN_LOW, Mirror.HORIZONTAL,
          Mirror.SINGLE_SCREEN_LOW][data >> 6];
        break;
      case 0x9003:
        this.irqEnabled = (data & 0x80) !== 0;
        this.irqActive = false;
        break;
      case 0x9004:
        this.irqCounter = this.irqReload;
        this.irqActive = false;
        break;
      case 0x9005:
        this.irqReload = (this.irqReload & 0x00FF) | (data << 8);
        break;
      case 0x9006:
        this.irqReload = (this.irqReload & 0xFF00) | data;
        break;
      case 0xA000:
        this.programBank[1] = data;
        break;
      default:
        if ((address & 0xF000) === 0xB000) {
          this.characterBank[address & 0x07] = data;
        }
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

  hasCycleCounter() {
    return true;
  }

  cpuCycle() {
    if (this.irqEnabled && this.irqCounter > 0 && --this.irqCounter === 0) {
      this.irqActive = true;
    }
  }

  reset() {
    super.reset();
    this.programRegister = 0;
    this.swapMode = this.irqEnabled = false;
    this.irqCounter = this.irqReload = 0;
    this.updateProgramBanks();
  }
}
