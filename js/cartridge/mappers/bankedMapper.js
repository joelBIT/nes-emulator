import { Mapper } from "./mapper.js";
import { Mirror } from "../../mirror.js";

// The order in which most boards number the mirroring modes
export const MIRROR_MODES = [Mirror.VERTICAL, Mirror.HORIZONTAL, Mirror.SINGLE_SCREEN_LOW, Mirror.SINGLE_SCREEN_HIGH];

/**
 * What many boards have in common: four 8 KB windows of PRG ROM at $8000-$FFFF, eight 1 KB windows of CHR memory,
 * mirroring under the game's control and an IRQ. A mapper built on this sets the banks as its registers are written.
 * A bank number past the end of a ROM wraps around, see Memory.read().
 */
export class BankedMapper extends Mapper {
  mirrorMode = Mirror.HARDWARE;
  programBank = new Array(4);         // In 8 KB units
  characterBank = new Array(8);       // In 1 KB units
  irqActive = false;
  dots = 0;                           // PPU dots, three of which make a CPU cycle

  mapReadByCPU(address) {
    if (address < 0x8000) {
      return -1;      // Nothing is mapped, so there is no ROM address
    }
    return this.programBank[(address - 0x8000) >> 13] * this.EIGHT_KILOBYTES_BANK + (address & 0x1FFF);
  }

  mapReadByPPU(address) {
    return this.characterBank[address >> 10] * this.ONE_KILOBYTE_BANK + (address & 0x03FF);
  }

  lastProgramBank() {
    return this.programBanks * 2 - 1;     // In 8 KB units
  }

  /**
   * @param slot    0 for $8000-$BFFF, 1 for $C000-$FFFF
   * @param bank    a 16 KB bank number
   */
  setProgram16(slot, bank) {
    this.programBank[slot * 2] = bank * 2;
    this.programBank[slot * 2 + 1] = bank * 2 + 1;
  }

  setProgram32(bank) {
    this.setProgram16(0, bank * 2);
    this.setProgram16(1, bank * 2 + 1);
  }

  /**
   * Puts a bank of the given size, in KB, in one of the windows of that size.
   */
  setCharacter(size, slot, bank) {
    for (let i = 0; i < size; i++) {
      this.characterBank[slot * size + i] = bank * size + i;
    }
  }

  /**
   * One CPU cycle, for the boards that count them.
   */
  cpuCycle() {

  }

  tickCycleCounter() {
    if (++this.dots === 3) {
      this.dots = 0;
      this.cpuCycle();
    }
  }

  irqState() {
    return this.irqActive;
  }

  irqClear() {
    this.irqActive = false;
  }

  mirror() {
    return this.mirrorMode;
  }

  reset() {
    const last = this.lastProgramBank();
    this.programBank = [0, 1, last - 1, last];
    this.characterBank = [0, 1, 2, 3, 4, 5, 6, 7];
    this.mirrorMode = Mirror.HARDWARE;
    this.irqActive = false;
    this.dots = 0;
  }
}
