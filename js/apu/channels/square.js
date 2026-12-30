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
  active = false;     // True while the length counter is above zero, as told by ApuStatus
  halted = false;     // Makes the envelope loop

  dutyCycleSequences = [0b01000000, 0b01100000, 0b01111000, 0b10011111];    // 12.5%, 25%, 50%, 75%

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

  reloadTimer() {
    this.sequencer.reloadTimer();
  }

  setReloadValue(value) {
    this.sequencer.setReloadValue(value);
  }

  getSequencerReload() {
    return this.sequencer.getReloadValue();
  }

  clockEnvelope() {
    this.envelope.clock(this.halted);
  }

  setActive(active) {
    this.active = active;
  }

  setHalt(halt) {
    this.halted = halt;
  }

  clock() {
    this.sequencer.decrementTimer();
    if (this.sequencer.getTimer() === 0xFFFF) {
      this.sequencer.reloadTimer();
      this.step = (this.step + 1) & 0x07;
    }
  }

  getOutput() {
    if (this.active && !this.sweeper.isMuted(this.sequencer.getReloadValue(), this.id)) {
      return ((this.waveform >> this.step) & 0x01) * this.envelope.getOutput();     // 0 - 15
    }
    return 0.0;
  }

  reset() {
    this.waveform = 0;
    this.step = 0;
    this.active = false;
    this.halted = false;
    this.sequencer.reset();
    this.envelope.reset();
    this.sweeper.reset();
  }
}
