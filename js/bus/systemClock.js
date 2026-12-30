import { Region } from "../region.js";

/**
 * Keeps track of where the console is in its clock cycle. The system clock is incremented each time a bus clock() has
 * finished executing, which is one PPU dot.
 */
export class SystemClock {
  region = Region.NTSC;
  phase = 0;            // Master clocks into the current CPU cycle
  evenCycle = true;     // Whether the current, or next, CPU cycle is an even one

  setRegion(region) {
    this.region = region;
    this.reset();
  }

  /**
   * The CPU is slower than the PPU: it is clocked on every 3rd dot on NTSC, and 5 times in 16 dots on PAL.
   *
   * @returns {boolean} true if the CPU should be clocked, false otherwise
   */
  isTimeToClockCPU() {
    return this.phase < this.region.ppuDivider;
  }

  /**
   * If it is an even CPU clock cycle, the bus should be read and the returned data stored in the DMA unit.
   *
   * @returns {boolean} true if the bus should be read (even clock cycle), false otherwise
   */
  isTimeToReadBus() {
    return this.evenCycle;
  }

  /**
   * If it is an odd CPU clock cycle, allow DMA transfer to take place on next even clock cycle so that the OAM can
   * be filled with data.
   *
   * @returns {boolean} true if next clock cycle will be even, false otherwise
   */
  isTimeToAllowDMA() {
    return !this.evenCycle;
  }

  increment() {
    if (this.isTimeToClockCPU()) {
      this.evenCycle = !this.evenCycle;
    }
    this.phase = (this.phase + this.region.ppuDivider) % this.region.cpuDivider;
  }

  reset() {
    this.phase = 0;
    this.evenCycle = true;
  }
}
