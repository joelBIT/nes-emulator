import { Region } from "../region.js";
import { LengthCounter } from "./counter.js";

/**
 * The sound is produced by the APU in the audio thread, which the CPU cannot read from. The length counters and the DMC's
 * reading of samples, which the CPU can observe through $4015 and the DMC's IRQ, are therefore handled here, next to the
 * CPU. The audio thread is told the results, see ApuEvent.
 */
export class ApuStatus {

  rateTable;      // DMC periods in CPU cycles

  /**
   * @param readMemory    reads a byte of cartridge memory, for the DMC
   */
  constructor(readMemory) {
    this.readMemory = readMemory;
    this.setRegion(Region.NTSC);
    this.reset();
  }

  setRegion(region) {
    this.rateTable = region.dmcRates;
  }

  /**
   * To be called once every CPU cycle.
   *
   * @param halfFrame     true when the frame counter clocks the length counters
   */
  clock(halfFrame) {
    this.fetched = false;
    this.startedSample = -1;      // The byte the DMC starts to play on this cycle, if it does
    if (halfFrame || this.lengthWritten) {
      this.clockLengthCounters(halfFrame);
    }
    this.clockDMC();
  }

  /**
   * A new halt flag or length takes effect one cycle after it is written, once any clock of that cycle has been made. A
   * length that arrives as a counter is being counted down is lost.
   */
  clockLengthCounters(halfFrame) {
    this.lengthCounters.forEach((counter, i) => {
      const counting = halfFrame && counter.getCounter() > 0;
      if (halfFrame) {
        counter.clock(this.enabled[i]);
      }
      if (this.newHalt[i] !== undefined) {
        counter.setHalt(this.newHalt[i]);
      }
      if (this.newLength[i] !== undefined && !counting) {
        counter.setCounter(this.newLength[i]);
      }
      this.newHalt[i] = this.newLength[i] = undefined;
    });
    this.lengthWritten = false;
    this.updateActiveChannels();
  }

  /**
   * Keeps activeChannels, a bit for each length counter that is above zero, in step with the counters.
   */
  updateActiveChannels() {
    this.activeChannels = this.lengthCounters.reduce((bits, counter, i) => counter.getCounter() > 0 ? bits | (1 << i) : bits, 0);
  }

  setHalt(channel, halt) {
    this.newHalt[channel] = halt;
    this.lengthWritten = true;
  }

  /**
   * The DMC reads a new byte each time its one byte buffer has been emptied, which happens every 8 output bits.
   */
  clockDMC() {
    if (this.bufferEmpty && this.bytesRemaining > 0) {
      this.bufferEmpty = false;
      this.fetched = true;      // The CPU is halted while the byte is read, see the bus
      this.buffer = this.readMemory(this.address);
      this.address = this.address === 0xFFFF ? 0x8000 : this.address + 1;
      this.bytesRemaining--;
      if (this.bytesRemaining === 0) {
        if (this.loop) {
          this.restartSample();
        } else if (this.irqEnabled) {
          this.irq = true;
        }
      }
    }

    if (--this.timer <= 0) {
      this.timer = this.rate;
      if (--this.bitsRemaining <= 0) {
        this.bitsRemaining = 8;
        if (!this.bufferEmpty) {
          this.startedSample = this.buffer;
        }
        this.bufferEmpty = true;
      }
    }
  }

  restartSample() {
    this.address = this.sampleStart;
    this.bytesRemaining = this.sampleLength;
  }

  /**
   * A write to $4000-$4013 or $4015.
   */
  write(address, data) {
    switch (address) {
      case 0x4000:
        this.setHalt(0, (data & 0x20) !== 0);
        break;
      case 0x4004:
        this.setHalt(1, (data & 0x20) !== 0);
        break;
      case 0x4008:
        this.setHalt(2, (data & 0x80) !== 0);
        break;
      case 0x400C:
        this.setHalt(3, (data & 0x20) !== 0);
        break;
      case 0x4003:
      case 0x4007:
      case 0x400B:
      case 0x400F: {
        const channel = (address - 0x4003) >> 2;
        if (this.enabled[channel]) {
          this.newLength[channel] = data >> 3;
          this.lengthWritten = true;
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
      case 0x4012:
        this.sampleStart = 0xC000 | (data << 6);
        break;
      case 0x4013:
        this.sampleLength = (data << 4) + 1;
        break;
      case 0x4015:
        this.lengthCounters.forEach((counter, i) => {
          this.enabled[i] = (data & (1 << i)) !== 0;
          if (!this.enabled[i]) {
            counter.clear();
            this.newLength[i] = undefined;
          }
        });
        this.updateActiveChannels();
        this.irq = false;
        if ((data & 0x10) === 0) {
          this.bytesRemaining = 0;
        } else if (this.bytesRemaining === 0) {
          this.restartSample();
        }
        break;
    }
  }

  /**
   * Bits 0-4 and 7 of a $4015 read. Reading does not clear the DMC's interrupt flag.
   */
  readStatus() {
    let status = (this.irq ? 0x80 : 0x00) | this.activeChannels;
    if (this.bytesRemaining > 0) {
      status |= 0x10;
    }
    return status;
  }

  reset() {
    this.lengthCounters = Array.from({length: 4}, () => new LengthCounter());   // Square 1, square 2, triangle, noise
    this.enabled = [false, false, false, false];
    this.newHalt = new Array(4);      // Written, but not yet in effect
    this.newLength = new Array(4);
    this.lengthWritten = false;
    this.activeChannels = 0;

    this.irq = false;
    this.irqEnabled = false;
    this.loop = false;
    this.rate = this.rateTable[0];
    this.timer = this.rate;
    this.bitsRemaining = 8;
    this.bufferEmpty = true;
    this.sampleLength = 1;
    this.sampleStart = this.address = 0xC000;
    this.buffer = 0;
    this.startedSample = -1;
    this.bytesRemaining = 0;
    this.fetched = false;
  }
}
