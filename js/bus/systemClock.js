/**
 * Keeps track of where the console is in its clock cycle. The system clock is incremented each time a bus clock() has
 * finished executing.
 */
export class SystemClock {
  // Counts 0 - 5, after which the pattern repeats: the CPU runs every 3rd clock, and reads or writes on every 2nd. A
  // counter left to overflow would break the pattern, as 2^32 is not divisible by 3.
  systemClockCounter = 0;

  /**
   * The CPU runs 3 times slower than the PPU, so we only call the CPU clock() every 3rd time the PPU clock() is invoked.
   *
   * @returns {boolean} true if the CPU should be clocked, false otherwise
   */
  isTimeToClockCPU() {
    return this.systemClockCounter % 3 === 0;
  }

  /**
   * If it is an even CPU clock cycle, the bus should be read and the returned data stored in the DMA unit.
   *
   * @returns {boolean} true if the bus should be read (even clock cycle), false otherwise
   */
  isTimeToReadBus() {
    return this.systemClockCounter % 2 === 0;
  }

  /**
   * If it is an odd CPU clock cycle, allow DMA transfer to take place on next even clock cycle so that the OAM can
   * be filled with data.
   *
   * @returns {boolean} true if next clock cycle will be even, false otherwise
   */
  isTimeToAllowDMA() {
    return this.systemClockCounter % 2 === 1;
  }

  increment() {
    this.systemClockCounter = (this.systemClockCounter + 1) % 6;
  }

  reset() {
    this.systemClockCounter = 0;
  }
}
