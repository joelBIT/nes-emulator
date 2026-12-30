import { Region } from "../region.js";

/**
 * The APU frame counter's interrupt. The sound itself is produced by the APU in the audio thread, which the CPU cannot
 * read from, so the part of the frame counter that the CPU can observe is timed here, next to the CPU.
 */
export class FrameCounter {
  region = Region.NTSC;       // Gives the lengths of the sequences

  counter = 0;
  fiveStep = false;
  inhibit = false;
  irq = false;                // The interrupt flag, which holds the IRQ line until it is cleared
  resetDelay = 0;             // Counts down to the restart that follows a $4017 write
  quarterFrame = false;       // True during the cycles that clock the envelopes and the linear counter
  halfFrame = false;          // True during those that also clock the length counters and sweeps

  setRegion(region) {
    this.region = region;
  }

  /**
   * To be called once every CPU cycle.
   */
  clock() {
    if (this.resetDelay > 0 && --this.resetDelay === 0) {
      this.counter = 0;
      this.quarterFrame = this.halfFrame = this.fiveStep;     // Selecting the 5-step sequence also clocks everything
      return;
    }

    this.counter++;
    const period = this.fiveStep ? this.region.fiveStepPeriod : this.region.fourStepPeriod;
    this.halfFrame = this.counter === this.region.halfFrame || this.counter === period - 1;
    const [first, third] = this.region.quarterFrames;
    this.quarterFrame = this.halfFrame || this.counter === first || this.counter === third;
    if (!this.fiveStep && !this.inhibit && this.counter >= this.region.fourStepPeriod - 2) {
      this.irq = true;        // Set on three cycles in a row at the end of the sequence
    }

    if (this.counter >= period) {
      this.counter = 0;
    }
  }

  /**
   * A write to $4017. The sequence restarts 3 or 4 cycles later, depending on which half of an APU cycle it is.
   */
  write(data, oddCycle) {
    this.fiveStep = (data & 0x80) !== 0;
    this.inhibit = (data & 0x40) !== 0;
    if (this.inhibit) {
      this.irq = false;
    }
    this.resetDelay = oddCycle ? 4 : 3;
  }

  /**
   * Bit 6 of a $4015 read. Reading clears the flag.
   */
  readStatus() {
    const status = this.irq ? 0x40 : 0x00;
    this.irq = false;
    return status;
  }

  reset() {
    this.counter = 0;
    this.fiveStep = this.inhibit = this.irq = false;
    this.resetDelay = 0;
    this.quarterFrame = this.halfFrame = false;
  }
}
