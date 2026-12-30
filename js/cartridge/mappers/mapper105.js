import { MapperOne } from "./mapper1.js";

/**
 * Mapper 105 is the NES-EVENT board of the Nintendo World Championships 1990, an MMC1 (Mapper 1) with two 128 KB PRG ROM
 * chips and a timer that interrupts when the time of a round is up.
 *
 * CPU $6000-$7FFF: 8 KB PRG RAM
 * CPU $8000-$FFFF: PRG ROM, see mapReadByCPU()
 * PPU $0000-$1FFF: 8 KB CHR RAM
 *
 * The switches that set the time are as at the championships, with only C closed: a little over six minutes.
 *
 * Example games:
 *
 * Nintendo World Championships 1990
 */
export class MapperOneHundredFive extends MapperOne {
  id = 105;
  TIME_LIMIT = 0x28000000;      // CPU cycles
  timer = 0;
  seenZero = false;
  unlocked = false;
  irqActive = false;
  dots = 0;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  /**
   * The first chip's bank at $A000 is shown until bit 4 of that register has been cleared and then set. After that,
   * bit 3 of $A000 chooses the chip: bits 1-2 select 32 KB of the first, or the MMC1's PRG register selects 16 or
   * 32 KB of the second in the MMC1's usual modes.
   */
  mapReadByCPU(address) {
    if (address < 0x8000) {
      return -1;
    }
    const register = this.characterRegister[0];
    if (!this.unlocked) {
      return address & 0x7FFF;
    }
    if (!(register & 0x08)) {
      return ((register >> 1) & 0x03) * this.THIRTY_TWO_KILOBYTES_BANK + (address & 0x7FFF);
    }
    const second = 0x20000;
    const bank = this.programRegister[0] & 0x07;
    const mode = (this.controlRegister[0] >> 2) & 0x03;
    if (mode < 2) {
      return second + (bank >> 1) * this.THIRTY_TWO_KILOBYTES_BANK + (address & 0x7FFF);
    }
    const upper = address >= 0xC000;
    const selected = mode === 2 ? (upper ? bank : 0) : (upper ? 7 : bank);
    return second + selected * this.SIXTEEN_KILOBYTES_BANK + (address & 0x3FFF);
  }

  mapWriteByCPU(address, data, followsWrite) {
    super.mapWriteByCPU(address, data, followsWrite);
    if (!(this.characterRegister[0] & 0x10)) {
      this.seenZero = true;
    } else {
      this.unlocked ||= this.seenZero;
      this.timer = 0;               // Bit 4 also stops the timer and acknowledges the IRQ
      this.irqActive = false;
    }
  }

  mapProgramRAM(address) {
    return address < 0x8000 && this.isProgramRAMEnabled() ? address & 0x1FFF : -1;
  }

  mapReadByPPU(address) {
    return address;
  }

  hasCycleCounter() {
    return true;
  }

  tickCycleCounter() {
    if (++this.dots === 3) {
      this.dots = 0;
      if (!(this.characterRegister[0] & 0x10) && ++this.timer === this.TIME_LIMIT) {
        this.irqActive = true;
      }
    }
  }

  irqState() {
    return this.irqActive;
  }

  irqClear() {
    this.irqActive = false;
  }

  reset() {
    super.reset();
    this.characterRegister[0] = 0x10;
    this.timer = this.dots = 0;
    this.seenZero = this.unlocked = this.irqActive = false;
  }
}
