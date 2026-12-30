import { LengthCounter } from "./counter.js";

/**
 * The sound is produced by the APU in the audio thread, which the CPU cannot read from. This class keeps track of the
 * parts of the APU that the CPU can observe through $4015 (and the DMC's IRQ), timed next to the CPU.
 */
export class ApuStatus {
  rateTable = [428, 380, 340, 320, 286, 254, 226, 214, 190, 160, 142, 128, 106, 84, 72, 54];      // NTSC, in CPU cycles

  constructor() {
    this.reset();
  }

  /**
   * To be called once every CPU cycle.
   *
   * @param halfFrame     true when the frame counter clocks the length counters
   */
  clock(halfFrame) {
    this.fetched = false;
    if (halfFrame) {
      this.lengthCounters.forEach((counter, i) => counter.clock(this.enabled[i]));
    }
    this.clockDMC();
  }

  /**
   * The DMC reads a new byte each time its one byte buffer has been emptied, which happens every 8 output bits.
   */
  clockDMC() {
    if (this.bufferEmpty && this.bytesRemaining > 0) {
      this.bufferEmpty = false;
      this.fetched = true;      // The CPU is halted while the byte is read, see the bus
      this.bytesRemaining--;
      if (this.bytesRemaining === 0) {
        if (this.loop) {
          this.bytesRemaining = this.sampleLength;
        } else if (this.irqEnabled) {
          this.irq = true;
        }
      }
    }

    if (--this.timer <= 0) {
      this.timer = this.rate;
      if (--this.bitsRemaining <= 0) {
        this.bitsRemaining = 8;
        this.bufferEmpty = true;
      }
    }
  }

  /**
   * A write to $4000-$4013 or $4015.
   */
  write(address, data) {
    switch (address) {
      case 0x4000:
        this.lengthCounters[0].setHalt((data & 0x20) !== 0);
        break;
      case 0x4004:
        this.lengthCounters[1].setHalt((data & 0x20) !== 0);
        break;
      case 0x4008:
        this.lengthCounters[2].setHalt((data & 0x80) !== 0);
        break;
      case 0x400C:
        this.lengthCounters[3].setHalt((data & 0x20) !== 0);
        break;
      case 0x4003:
      case 0x4007:
      case 0x400B:
      case 0x400F: {
        const channel = (address - 0x4003) >> 2;
        if (this.enabled[channel]) {
          this.lengthCounters[channel].setCounter(data >> 3);
        }
        break;
      }
      case 0x4010:
        this.irqEnabled = (data & 0x80) !== 0;
        this.loop = (data & 0x40) !== 0;
        this.rate = this.rateTable[data & 0x0F];
        if (!this.irqEnabled) {
          this.irq = false;
        }
        break;
      case 0x4013:
        this.sampleLength = (data << 4) + 1;
        break;
      case 0x4015:
        this.lengthCounters.forEach((counter, i) => {
          this.enabled[i] = (data & (1 << i)) !== 0;
          if (!this.enabled[i]) {
            counter.clear();
          }
        });
        this.irq = false;
        if ((data & 0x10) === 0) {
          this.bytesRemaining = 0;
        } else if (this.bytesRemaining === 0) {
          this.bytesRemaining = this.sampleLength;
        }
        break;
    }
  }

  /**
   * Bits 0-4 and 7 of a $4015 read. Reading does not clear the DMC's interrupt flag.
   */
  readStatus() {
    let status = this.irq ? 0x80 : 0x00;
    this.lengthCounters.forEach((counter, i) => {
      if (counter.getCounter() > 0) {
        status |= 1 << i;
      }
    });
    if (this.bytesRemaining > 0) {
      status |= 0x10;
    }
    return status;
  }

  reset() {
    this.lengthCounters = Array.from({length: 4}, () => new LengthCounter());   // Square 1, square 2, triangle, noise
    this.enabled = [false, false, false, false];

    this.irq = false;
    this.irqEnabled = false;
    this.loop = false;
    this.rate = this.rateTable[0];
    this.timer = this.rate;
    this.bitsRemaining = 8;
    this.bufferEmpty = true;
    this.sampleLength = 1;
    this.bytesRemaining = 0;
    this.fetched = false;
  }
}
