import { LengthCounter } from "../counter.js";
import { Sequencer } from "../sequencer.js";
import { Envelope } from "../envelope.js";
import { Sweeper } from "../sweeper.js";

/**
 * A Square wave (channels 1 and 2). Each of the two NES APU pulse (square) wave channels generate a pulse wave with variable duty.
 *
 * Once a waveform is generated it is associated with a length (how long is it played for) and it can also be swept (its
 * frequency can be changed in real time).
 * Volume is 4 bits long so it can have a value from 0-F, where F is the loudest. Duty Cycle controls the tone, i.e., the
 * amount of time the wave is active or on.
 *
 * Each pulse channel contains the following: envelope generator, sweep unit, timer, 8-step sequencer, length counter.
 *
 *
 *                               Sweep -----> Timer
 *                                |            |
 *                                |            |
 *                                |            v
 *                                |        Sequencer   Length Counter
 *                                |            |             |
 *                                |            |             |
 *                                v            v             v
 *            Envelope -------> Gate -----> Gate -------> Gate --->(to mixer)
 *
 */
export class SquareChannel {
  id;
  waveform = 0;       // The 8 steps of the selected duty cycle, one bit each
  step = 0;           // Position in the waveform. It is kept when the pitch or the duty cycle changes
  enabled = false;
  halted = false;

  dutyCycleSequences = [0b01000000, 0b01100000, 0b01111000, 0b10011111];    // 12.5%, 25%, 50%, 75%

  linearCounter = new LengthCounter();
  lengthCounter = new LengthCounter();
  sequencer = new Sequencer();
  envelope = new Envelope();
  sweeper = new Sweeper();

  constructor(id = 1) {
    this.id = id;
  }

  clockSweeper() {
    this.sequencer.setReloadValue(this.sweeper.clock(this.sequencer.getReloadValue(), this.id));
  }

  setVolume(volume) {
    this.envelope.setVolume(volume);
  }

  disableEnvelope(disable) {
    this.envelope.setDisable(disable);
  }

  haltCounter(halt) {
    this.lengthCounter.setHalt(halt);
  }

  startEnvelope() {
    this.envelope.start();
  }

  /**
   * Starts the waveform over, as a write to $4003 or $4007 does.
   */
  restartSequence() {
    this.step = 0;
  }

  setSweeper(data) {
    this.sweeper.setup(data);
  }

  setDuty(index) {
    this.waveform = this.dutyCycleSequences[index];
  }

  clockCounter() {
    this.lengthCounter.clock(this.enabled);
  }

  clearCounter() {
    this.lengthCounter.clear();
  }

  reloadTimer() {
    this.sequencer.reloadTimer();
  }

  setReloadValue(value) {
    this.sequencer.setReloadValue(value);
  }

  trackSweeper() {
    this.sweeper.track(this.sequencer.getReloadValue());
  }

  getSequencerReload() {
    return this.sequencer.getReloadValue();
  }

  clockEnvelope() {
    this.envelope.clock(this.halted);
  }

  setCounter(index) {
    this.lengthCounter.setCounter(index);
  }

  setEnable(enable) {
    this.enabled = enable;
  }

  isEnabled() {
    return this.enabled;
  }

  setHalt(halt) {
    this.halted = halt;
  }

  clock() {
    if (this.enabled) {
      this.sequencer.decrementTimer();
      if (this.sequencer.getTimer() === 0xFFFF) {
        this.sequencer.reloadTimer();
        this.step = (this.step + 1) & 0x07;
      }
    }
  }

  getOutput() {
    if (this.lengthCounter.getCounter() > 0 && this.sequencer.getReloadValue() >= 8 && !this.sweeper.isMuted()) {
      return ((this.waveform >> this.step) & 0x01) * this.envelope.getOutput();     // 0 - 15
    }
    return 0.0;
  }

  reset() {
    this.waveform = 0;
    this.step = 0;
    this.enabled = false;
    this.halted = false;
    this.linearCounter.reset();
    this.lengthCounter.reset();
    this.sequencer.reset();
    this.envelope.reset();
    this.sweeper.reset();
  }
}
