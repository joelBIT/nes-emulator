/**
 * The NES APU's delta modulation channel (DMC) can output 1-bit delta-encoded samples or can have its 7-bit counter
 * directly loaded, allowing flexible manual sample playback. The DMC plays samples while the other channels play
 * waveforms.
 *
 * This is the output unit, which turns the bits of a sample byte into changes of the output level. The memory reader
 * that fetches the bytes, with its address, length, loop and interrupt, is part of ApuStatus next to the CPU, which says
 * when to start on each byte.
 */
export class DeltaModulationChannel {
  rateTable = [428, 380, 340, 320, 286, 254, 226, 214, 190, 160, 142, 128, 106, 84, 72, 54];      // CPU cycles, NTSC unless setRates() is called
  index = 0;          // index to the rateTable
  timer = 0;          // CPU cycles until the next bit is played
  output = 0;
  shiftRegister = 0;
  bitsRemaining = 0;

  setRates(rates) {
    this.rateTable = rates;
  }

  setRateIndex(index) {
    this.index = index;
  }

  /**
   * Can be used to play PCM samples directly by setting the counter value at a high frequency. A high value in the
   * PCM counter reduces the volume of the triangle and noise channels.
   *
   * @param value     the output value to the mixer
   */
  setLoadCounter(value) {
    this.output = value;
  }

  getOutput() {
    return this.output;     // 0 - 127
  }

  /**
   * Starts on the next byte of a sample. A last bit of the byte before, which this thread's coarser clock has not got
   * to yet, is played first, so that the output level does not drift away from what it should be.
   *
   * @param sample    the byte
   */
  load(sample) {
    while (this.bitsRemaining > 0) {
      this.playBit();
    }
    this.shiftRegister = sample;
    this.bitsRemaining = 8;
    this.timer = this.rateTable[this.index];
  }

  /**
   * To be called once every APU cycle, which is two CPU cycles. With no byte to play, the output level is held.
   */
  clock() {
    if (this.bitsRemaining === 0) {
      return;
    }
    this.timer -= 2;
    if (this.timer <= 0) {
      this.timer += this.rateTable[this.index];
      this.playBit();
    }
  }

  /**
   * A 1 adds 2 to the output level and a 0 subtracts 2, unless that would take it outside 0 - 127.
   */
  playBit() {
    if (this.shiftRegister & 0x01) {
      if (this.output <= 125) {
        this.output += 2;
      }
    } else if (this.output >= 2) {
      this.output -= 2;
    }
    this.shiftRegister >>= 1;
    this.bitsRemaining--;
  }

  reset() {
    this.index = 0;
    this.timer = 0;
    this.output = 0;
    this.shiftRegister = 0;
    this.bitsRemaining = 0;
  }
}
