import { Envelope } from "../envelope.js";
import { Sequencer } from "../sequencer.js";

/**
 * The NES APU noise channel generates pseudo-random 1-bit noise at 16 different frequencies.
 * The noise channel contains the following: envelope generator, timer, Linear Feedback Shift Register, length counter.
 *
 *        Timer --> Shift Register   Length Counter
 *                        |                |
 *                        v                v
 *    Envelope -------> Gate ----------> Gate --> (to mixer)
 *
 */
export class NoiseChannel {
  active = false;     // True while the length counter is above zero, as told by ApuStatus
  halted = false;     // Makes the envelope loop
  envelope = new Envelope();
  sequencer = new Sequencer();
  output = 0.0;
  shift = 1;
  tonal = false;

  constructor() {
    this.sequencer.setSequence(1);     // The shift register holds 1 at power-up
  }

  setPeriods(periods) {
    this.sequencer.reloadTable = periods;
  }

  setVolume(volume) {
    this.envelope.setVolume(volume);
  }

  disableEnvelope(disable) {
    this.envelope.setDisable(disable);
  }

  startEnvelope() {
    this.envelope.start();
  }

  clockEnvelope() {
    this.envelope.clock(this.halted);
  }

  setReload(index) {
    this.sequencer.setReloadFromTable(index);
  }

  setActive(active) {
    this.active = active;
  }

  setHalt(halt) {
    this.halted = halt;
  }

  setTonal(tonal) {
    this.tonal = tonal;
  }

  /**
   * The shift register feeds back bit 0 XOR bit 1, or bit 0 XOR bit 6 in short mode, which repeats after a much shorter
   * sequence and sounds metallic.
   */
  clock() {
    this.sequencer.decrementTimer();
    if (this.sequencer.getTimer() === 0xFFFF) {
      this.sequencer.reloadTimer();
      const sequence = this.sequencer.getSequence();
      const feedback = (sequence ^ (sequence >> (this.tonal ? 6 : 1))) & 0x0001;
      this.sequencer.setSequence((feedback << 14) | (sequence >> 1));
      this.sequencer.setOutput(this.sequencer.getSequence() & 0x00000001);
    }
  }

  getOutput() {
    if (this.active) {
      this.output = this.sequencer.getOutput() * this.envelope.getOutput();     // 0 - 15
    } else {
      this.output = 0.0;
    }
    return this.output;
  }

  reset() {
    this.active = false;
    this.halted = false;
    this.envelope.reset();
    this.sequencer.reset();
    this.sequencer.setSequence(1);
    this.output = 0.0;
    this.shift = 1;
    this.tonal = false;
  }
}
