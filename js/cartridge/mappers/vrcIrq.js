/**
 * The IRQ counter of Konami's VRC4, VRC6 and VRC7. It counts up from the latched value, and interrupts as it passes
 * $FF. It counts either CPU cycles, or about one for every scanline by dividing them by 113 2/3.
 */
export class VrcIrq {
  latch = 0;
  counter = 0;
  prescaler = 341;
  enableAfterAcknowledge = false;
  enabled = false;
  cycleMode = false;
  active = false;

  /**
   * 7  bit  0
   * ---- ----
   * xxxx xMEA
   *       |||
   *       ||+- What E becomes when the IRQ is acknowledged
   *       |+-- Enable counting, which also reloads the counter
   *       +--- 0: count scanlines; 1: count CPU cycles
   */
  writeControl(data) {
    this.enableAfterAcknowledge = (data & 0x01) !== 0;
    this.enabled = (data & 0x02) !== 0;
    this.cycleMode = (data & 0x04) !== 0;
    this.active = false;
    this.prescaler = 341;
    if (this.enabled) {
      this.counter = this.latch;
    }
  }

  acknowledge() {
    this.active = false;
    this.enabled = this.enableAfterAcknowledge;
  }

  /**
   * One CPU cycle.
   */
  clock() {
    if (!this.enabled) {
      return;
    }
    if (!this.cycleMode) {
      this.prescaler -= 3;
      if (this.prescaler > 0) {
        return;
      }
      this.prescaler += 341;
    }
    if (this.counter === 0xFF) {
      this.counter = this.latch;
      this.active = true;
    } else {
      this.counter++;
    }
  }

  reset() {
    this.latch = this.counter = 0;
    this.prescaler = 341;
    this.enableAfterAcknowledge = this.enabled = this.cycleMode = this.active = false;
  }
}
