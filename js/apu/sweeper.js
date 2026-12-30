
/**
 * Sweeper produces a continuous bend from one pitch to another. An NES APU sweep unit can be made to periodically
 * adjust a pulse channel's period up or down.
 */
export class Sweeper {
  enabled = false;
  negate = false;
  reload = false;
  shift = 0x00;
  timer = 0x00;
  period = 0x00;

  /**
   * Initializes this Sweeper.
   *
   *  76543210
   *  ||||||||
   *  |||||+++--  Shift count. If 0, then behaves like E=0 (enabled = false)
   *  ||||+-----  Negate flag (false: add to period, sweeping toward lower frequencies; true: subtract from period, sweeping toward higher frequencies)
   *  |+++------  The divider's period is P + 1 half-frames
   *  +---------  Enabled flag
   *
   * @param data    the byte containing the initialization bits.
   */
  setup(data) {
    this.enabled = data & 0x80;
    this.period = (data & 0x70) >> 4;
    this.negate = data & 0x08;
    this.shift = data & 0x07;
    this.reload = true;
  }

  /**
   * The period the sweep is heading for, worked out from the current period at all times, also while the sweep is off.
   *
   * @param period      the current reload value of the sequencer
   * @param channel     the square channel the sweeper belongs to
   * @returns {number}  the target period
   */
  targetPeriod(period, channel) {
    const change = period >> this.shift;
    if (this.negate) {
      // Channel 1 subtracts one more than channel 2, its adder negates using one's complement
      return Math.max(period - change - (channel === 1 ? 1 : 0), 0);
    }
    return period + change;
  }

  /**
   * Muting means that the pulse channel sends 0 to the mixer instead of the current volume. It happens when the period
   * is too short, or when the target period is too long, whether or not the sweep is enabled.
   *
   * @returns {boolean}   true if pulse channel should send 0 to the mixer, false otherwise
   */
  isMuted(period, channel) {
    return period < 8 || this.targetPeriod(period, channel) > 0x7FF;
  }

  /**
   * Called on every half frame. Moves the period to its target when the divider runs out.
   *
   * @param period        the current reload value of the sequencer
   * @param channel       the channel invoking this method
   * @returns {number}    the new period for the sequencer
   */
  clock(period, channel) {
    if (this.timer === 0 && this.enabled && this.shift > 0 && !this.isMuted(period, channel)) {
      period = this.targetPeriod(period, channel);
    }

    if (this.timer === 0 || this.reload) {
      this.timer = this.period;
      this.reload = false;
    } else {
      this.timer--;
    }

    return period;
  }

  reset() {
    this.enabled = false;
    this.negate = false;
    this.reload = false;
    this.shift = 0x00;
    this.timer = 0x00;
    this.period = 0x00;
  }
}
