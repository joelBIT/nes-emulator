/**
 * The wavetable sound of the Namco 163 (Mapper 19). Up to eight channels play waveforms of 4-bit samples from the chip's
 * 128 bytes of RAM, which also holds their registers. The chip works on one channel at a time, 15 CPU cycles each, so
 * the more channels are in use, the less often each of them moves on.
 *
 * The eight bytes of a channel, the last channel's at $78 - $7F:
 * +0, +2, +4: frequency, 18 bits. The rest of +4 gives the length of the waveform
 * +1, +3, +5: phase, 24 bits. The top byte is the position in the waveform
 * +6: where the waveform starts, counted in samples
 * +7: volume in bits 0-3. In the last channel bits 4-6 also give how many more channels are in use
 */
export class Namco163Audio {
  CYCLES_PER_CHANNEL = 15;      // CPU cycles

  // How loud one channel at full volume is compared with a square channel of the console, in dB, for submappers 3 - 5
  LEVELS = [12, 12, 12, 12, 16.5, 18.75];

  ram = new Uint8Array(128);
  outputs = new Float64Array(8);
  channel = 7;
  cycles = 0;
  halted = false;
  active = false;               // True once something has been written, so that other games do not pay for this
  gain = 0;

  // The level since the last output sample
  sum = 0;
  summedClocks = 0;

  constructor() {
    this.setSubmapper(0);
  }

  /**
   * A number that no board has, as a bad header can give, counts as not saying which one it is.
   */
  setSubmapper(submapper) {
    const squarePeak = 95.88 / (8128 / 15 + 100);
    this.gain = squarePeak * Math.pow(10, (this.LEVELS[submapper] ?? this.LEVELS[0]) / 20) / (15 * 15);
  }

  write(address, data) {
    this.active = true;
    this.ram[address] = data;
  }

  setHalted(halted) {
    this.halted = halted;
  }

  channelCount() {
    return ((this.ram[0x7F] >> 4) & 0x07) + 1;
  }

  /**
   * One APU cycle, which is two CPU cycles.
   */
  clock() {
    this.cycles += 2;
    if (this.cycles >= this.CYCLES_PER_CHANNEL) {
      this.cycles -= this.CYCLES_PER_CHANNEL;
      this.updateChannel();
    }
    // The chip puts out one channel after another. Their average is used, which leaves out the noise of the switching
    const count = this.channelCount();
    let level = 0;
    for (let i = 8 - count; i < 8; i++) {
      level += this.outputs[i];
    }
    this.sum += level / count;
    this.summedClocks++;
  }

  updateChannel() {
    if (this.channel < 8 - this.channelCount()) {
      this.channel = 7;
    }
    const ram = this.ram;
    const base = 0x40 + this.channel * 8;
    const frequency = ((ram[base + 4] & 0x03) << 16) | (ram[base + 2] << 8) | ram[base];
    const length = 256 - (ram[base + 4] & 0xFC);
    const phase = (((ram[base + 5] << 16) | (ram[base + 3] << 8) | ram[base + 1]) + frequency) % (length << 16);
    ram[base + 1] = phase;
    ram[base + 3] = phase >> 8;
    ram[base + 5] = phase >> 16;

    const position = ((phase >> 16) + ram[base + 6]) & 0xFF;
    const sample = (ram[position >> 1] >> ((position & 0x01) * 4)) & 0x0F;      // The low half of a byte comes first
    this.outputs[this.channel] = (sample - 8) * (ram[base + 7] & 0x0F);
    this.channel = this.channel === 0 ? 7 : this.channel - 1;
  }

  mixedOutputSample() {
    const level = this.summedClocks > 0 ? this.sum / this.summedClocks : 0;
    this.sum = this.summedClocks = 0;
    return this.halted ? 0 : level * this.gain;
  }

  reset() {
    this.ram.fill(0);
    this.outputs.fill(0);
    this.channel = 7;
    this.cycles = 0;
    this.halted = this.active = false;
    this.sum = this.summedClocks = 0;
    this.setSubmapper(0);
  }
}
