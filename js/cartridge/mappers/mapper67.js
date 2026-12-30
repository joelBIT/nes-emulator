import { BankedMapper } from "./bankedMapper.js";
import { MIRROR_MODES } from "./bankedMapper.js";

/**
 * Mapper 67 is the Sunsoft-3.
 *
 * CPU $8000-$BFFF: 16 KB switchable PRG ROM bank
 * CPU $C000-$FFFF: 16 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$1FFF: Four 2 KB switchable CHR ROM banks
 *
 * Example games:
 *
 * Fantasy Zone II (Japan)
 * Mito Koumon II - Sekai Manyuu Ki
 */
export class MapperSixtySeven extends BankedMapper {
  id = 67;
  irqEnabled = false;
  irqCounter = 0;
  lowByteNext = false;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  /**
   * $8800, $9800, $A800, $B800: CHR banks
   * $C800: IRQ counter, written twice, high byte first. $D800: bit 4 starts and stops the counter
   * $E800: mirroring, $F800: PRG bank
   * A write to any of $8000, $9000 ... $F000 with A11 clear, in $8000-$8FFF, acknowledges the IRQ
   */
  mapWriteByCPU(address, data) {
    if ((address & 0x8800) === 0x8000) {
      this.irqActive = false;
      return;
    }
    switch (address & 0xF800) {
      case 0x8800:
      case 0x9800:
      case 0xA800:
      case 0xB800:
        this.setCharacter(2, (address >> 12) - 8, data & 0x3F);
        break;
      case 0xC800:
        this.irqCounter = this.lowByteNext ? (this.irqCounter & 0xFF00) | data : (this.irqCounter & 0x00FF) | (data << 8);
        this.lowByteNext = !this.lowByteNext;
        break;
      case 0xD800:
        this.irqEnabled = (data & 0x10) !== 0;
        this.lowByteNext = false;
        break;
      case 0xE800:
        this.mirrorMode = MIRROR_MODES[data & 0x03];
        break;
      case 0xF800:
        this.setProgram16(0, data & 0x0F);
        break;
    }
  }

  hasCycleCounter() {
    return true;
  }

  /**
   * The counter stops as it interrupts.
   */
  cpuCycle() {
    if (this.irqEnabled) {
      if (this.irqCounter === 0) {
        this.irqActive = true;
        this.irqEnabled = false;
      }
      this.irqCounter = (this.irqCounter - 1) & 0xFFFF;
    }
  }

  reset() {
    super.reset();
    this.setProgram16(1, this.programBanks - 1);
    this.irqEnabled = this.lowByteNext = false;
    this.irqCounter = 0;
  }
}
