const TONE_CHANNELS = 3;
const APU_CYCLES_PER_TICK = 8;      // The chip's counters are stepped every 16 CPU cycles
const TOP_LEVEL = 31;

// The levels are 1.5 dB apart, the lowest is silent
const AMPLITUDES = Array.from({length: TOP_LEVEL + 1}, (_, level) => level === 0 ? 0 : 10 ** ((level - TOP_LEVEL) * 1.5 / 20));

/**
 * The extra sound of the Sunsoft 5B, the version of Mapper 69 used by Gimmick!. It is a variant of the Yamaha YM2149F:
 * three square channels, each of which can also be given noise, and an envelope that any of them can follow.
 *
 * $00, $01: period of the first channel, 8 low and 4 high bits
 * $02 - $05: the same for the second and third
 * $06: period of the noise
 * $07: bits 0-2 turn the tone of a channel off, bits 3-5 its noise
 * $08 - $0A: volume of a channel, or with bit 4 set, the level of the envelope
 * $0B, $0C: period of the envelope
 * $0D: shape of the envelope, writing it starts it over
 */
export class Sunsoft5bAudio {
  // A channel at volume 12 is about as loud as one of the console's square channels at 15
  VOLUME = (95.88 / (8128 / 15 + 100)) / AMPLITUDES[25];

  registers = new Uint8Array(16);
  active = false;         // True once something has been written, so that other games do not pay for this

  toneCounters = new Uint16Array(TONE_CHANNELS);
  tones = new Uint8Array(TONE_CHANNELS);      // The squares' current halves, 0 or 1
  noiseCounter = 0;
  noiseShift = 1;                             // 17 bits
  envelopeCounter = 0;
  envelopeStep = 0;                           // 0 - 31 along the current ramp
  envelopeRising = false;
  envelopeHeld = undefined;                   // The level the envelope has stopped at, if it has
  cycles = 0;

  // The level since the last output sample
  sum = 0;
  summedClocks = 0;

  write(register, data) {
    this.active = true;
    this.registers[register] = data;
    if (register === 0x0D) {
      this.envelopeCounter = 0;
      this.envelopeStep = 0;
      this.envelopeRising = (data & 0x04) !== 0;
      this.envelopeHeld = undefined;
    }
  }

  /**
   * One APU cycle, which is two CPU cycles.
   */
  clock() {
    if (++this.cycles === APU_CYCLES_PER_TICK) {
      this.cycles = 0;
      this.tick();
    }
    this.sum += this.getOutput();
    this.summedClocks++;
  }

  /**
   * A period of zero counts as one.
   */
  tick() {
    for (let i = 0; i < TONE_CHANNELS; i++) {
      const period = this.registers[2 * i] | ((this.registers[2 * i + 1] & 0x0F) << 8);
      if (++this.toneCounters[i] >= period) {
        this.toneCounters[i] = 0;
        this.tones[i] ^= 1;
      }
    }

    // The noise moves on at half the rate of the other counters
    if (++this.noiseCounter >= 2 * Math.max(this.registers[6] & 0x1F, 1)) {
      this.noiseCounter = 0;
      const feedback = (this.noiseShift ^ (this.noiseShift >> 3)) & 0x01;
      this.noiseShift = (this.noiseShift >> 1) | (feedback << 16);
    }

    if (++this.envelopeCounter >= (this.registers[0x0B] | (this.registers[0x0C] << 8))) {
      this.envelopeCounter = 0;
      this.stepEnvelope();
    }
  }

  /**
   * At the end of a ramp the shape decides what follows. Bit 3: carry on, else stay silent. Bit 0: hold the level.
   * Bit 1: turn around, which for a held level means holding the other end.
   */
  stepEnvelope() {
    if (this.envelopeHeld !== undefined || ++this.envelopeStep <= TOP_LEVEL) {
      return;
    }
    const shape = this.registers[0x0D];
    this.envelopeStep = 0;
    if ((shape & 0x08) === 0) {
      this.envelopeHeld = 0;
    } else if (shape & 0x01) {
      this.envelopeHeld = this.envelopeRising !== ((shape & 0x02) !== 0) ? TOP_LEVEL : 0;
    } else if (shape & 0x02) {
      this.envelopeRising = !this.envelopeRising;
    }
  }

  envelopeLevel() {
    return this.envelopeHeld ?? (this.envelopeRising ? this.envelopeStep : TOP_LEVEL - this.envelopeStep);
  }

  /**
   * A channel with both tone and noise turned off stays high, which games use to play samples through its volume.
   */
  getOutput() {
    const mixer = this.registers[7];
    let output = 0;
    for (let i = 0; i < TONE_CHANNELS; i++) {
      const tone = this.tones[i] | ((mixer >> i) & 0x01);
      const noise = (this.noiseShift | (mixer >> (i + 3))) & 0x01;
      if (tone & noise) {
        const volume = this.registers[8 + i];
        const level = volume & 0x10 ? this.envelopeLevel() : (volume & 0x0F ? 2 * (volume & 0x0F) + 1 : 0);
        output += AMPLITUDES[level];
      }
    }
    return output;
  }

  /**
   * The signal is inverted.
   */
  mixedOutputSample() {
    const level = this.summedClocks > 0 ? this.sum / this.summedClocks : 0;
    this.sum = this.summedClocks = 0;
    return -level * this.VOLUME;
  }

  reset() {
    this.registers.fill(0);
    this.toneCounters.fill(0);
    this.tones.fill(0);
    this.noiseCounter = this.envelopeCounter = this.envelopeStep = this.cycles = 0;
    this.noiseShift = 1;
    this.envelopeRising = false;
    this.envelopeHeld = undefined;
    this.sum = this.summedClocks = 0;
    this.active = false;
  }
}
