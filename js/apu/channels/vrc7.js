// The fifteen built-in instruments, as the eight bytes of the custom instrument's registers
const PATCHES = [
  [0x03, 0x21, 0x05, 0x06, 0xE8, 0x81, 0x42, 0x27],     // Buzzy bell
  [0x13, 0x41, 0x14, 0x0D, 0xD8, 0xF6, 0x23, 0x12],     // Guitar
  [0x11, 0x11, 0x08, 0x08, 0xFA, 0xB2, 0x20, 0x12],     // Wurly
  [0x31, 0x61, 0x0C, 0x07, 0xA8, 0x64, 0x61, 0x27],     // Flute
  [0x32, 0x21, 0x1E, 0x06, 0xE1, 0x76, 0x01, 0x28],     // Clarinet
  [0x02, 0x01, 0x06, 0x00, 0xA3, 0xE2, 0xF4, 0xF4],     // Synth
  [0x21, 0x61, 0x1D, 0x07, 0x82, 0x81, 0x11, 0x07],     // Trumpet
  [0x23, 0x21, 0x22, 0x17, 0xA2, 0x72, 0x01, 0x17],     // Organ
  [0x35, 0x11, 0x25, 0x00, 0x40, 0x73, 0x72, 0x01],     // Bells
  [0xB5, 0x01, 0x0F, 0x0F, 0xA8, 0xA5, 0x51, 0x02],     // Vibes
  [0x17, 0xC1, 0x24, 0x07, 0xF8, 0xF8, 0x22, 0x12],     // Vibraphone
  [0x71, 0x23, 0x11, 0x06, 0x65, 0x74, 0x18, 0x16],     // Tutti
  [0x01, 0x02, 0xD3, 0x05, 0xC9, 0x95, 0x03, 0x02],     // Fretless
  [0x61, 0x63, 0x0C, 0x00, 0x94, 0xC0, 0x33, 0xF6],     // Synth bass
  [0x21, 0x72, 0x0D, 0x00, 0xC1, 0xD5, 0x56, 0x06]      // Sweep
];

const SAMPLE_RATE = 49716;
const MULTIPLIERS = [0.5, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 12, 12, 15, 15];
const FEEDBACK = [0, 1 / 32, 1 / 16, 1 / 8, 1 / 4, 1 / 2, 1, 2];      // In periods of the waveform
// Attenuation in dB at the highest octave with full key level scaling, by the top four bits of the frequency
const KEY_LEVEL = [0, 18, 24, 27.75, 30, 32.25, 33.75, 35.25, 36, 37.5, 38.25, 39, 39.75, 40.5, 41.25, 42];
const SILENT = 48;                  // dB

const Stage = Object.freeze({ATTACK: 0, DECAY: 1, SUSTAIN: 2, RELEASE: 3});

/**
 * Reads the settings of one operator out of the eight bytes of a patch.
 *
 * @param patch       the bytes
 * @param operator    0 for the modulator, 1 for the carrier
 * @param settings    the object to fill in
 */
function decodeSettings(patch, operator, settings = {}) {
  const flags = patch[operator];
  settings.tremolo = (flags & 0x80) !== 0;
  settings.vibrato = (flags & 0x40) !== 0;
  settings.sustained = (flags & 0x20) !== 0;
  settings.keyRate = (flags & 0x10) !== 0;
  settings.multiplier = MULTIPLIERS[flags & 0x0F];
  settings.keyLevel = patch[2 + operator] >> 6;
  settings.rectified = (patch[3] & (operator ? 0x10 : 0x08)) !== 0;
  settings.attack = patch[4 + operator] >> 4;
  settings.decay = patch[4 + operator] & 0x0F;
  settings.sustainLevel = (patch[6 + operator] >> 4) * 3;
  settings.release = patch[6 + operator] & 0x0F;
  return settings;
}

// Decoded once, as the samples are made on the audio thread, where creating objects for each would add to its work
const PATCH_SETTINGS = PATCHES.map(patch => [decodeSettings(patch, 0), decodeSettings(patch, 1)]);

/**
 * The speed of an envelope stage, 0 - 63, from a patch's setting of 0 - 15. Zero stands still.
 */
function envelopeRate(value, keyScale) {
  return value === 0 ? 0 : Math.min(63, value * 4 + keyScale);
}

/**
 * One of the two oscillators of a channel: a waveform generator with an envelope of its own.
 */
class Operator {
  phase = 0;                  // In periods
  attenuation = SILENT;       // Of the envelope, in dB
  stage = Stage.RELEASE;

  /**
   * How long a full envelope takes at a rate of 0 - 63, in samples. It halves every four steps.
   */
  static samples(milliseconds, rate) {
    return milliseconds / (2 ** ((rate >> 2) - 1) * (1 + (rate & 0x03) / 4)) * SAMPLE_RATE / 1000;
  }

  /**
   * One sample of the envelope.
   *
   * @param patch       the patch's settings for this operator
   * @param keyScale    how much faster the envelope runs for the note being played
   * @param sustain     the channel's sustain bit, which lengthens the release
   */
  updateEnvelope(patch, keyScale, sustain) {
    if (this.stage === Stage.ATTACK) {
      const attack = envelopeRate(patch.attack, keyScale);
      if (attack >= 60) {
        this.attenuation = 0;
      } else if (attack > 0) {
        this.attenuation -= (this.attenuation + 1) * 4 / Operator.samples(1730, attack);      // Exponential
      }
      if (this.attenuation <= 0) {
        this.attenuation = 0;
        this.stage = Stage.DECAY;
      }
      return;
    }

    let value;
    if (this.stage === Stage.DECAY) {
      value = patch.decay;
    } else if (this.stage === Stage.SUSTAIN) {
      value = patch.sustained ? 0 : patch.release;      // A percussive sound keeps fading while the key is down
    } else {
      value = sustain ? 5 : patch.release;
    }
    const speed = envelopeRate(value, keyScale);
    if (speed > 0) {
      this.attenuation = Math.min(SILENT, this.attenuation + SILENT / Operator.samples(20926, speed));
    }
    if (this.stage === Stage.DECAY && this.attenuation >= patch.sustainLevel) {
      this.stage = Stage.SUSTAIN;
    }
  }
}

class Channel {
  frequency = 0;            // Nine bits
  octave = 0;
  keyOn = false;
  sustain = false;
  instrument = 0;
  volume = 0;
  modulator = new Operator();
  carrier = new Operator();
  previous = [0, 0];        // The modulator's last outputs, for the feedback

  setKey(keyOn) {
    if (keyOn && !this.keyOn) {
      for (const operator of [this.modulator, this.carrier]) {
        operator.stage = Stage.ATTACK;
        operator.phase = 0;
      }
    } else if (!keyOn && this.keyOn) {
      this.carrier.stage = Stage.RELEASE;
    }
    this.keyOn = keyOn;
  }
}

/**
 * The FM sound of Konami's VRC7 (Mapper 85), a cut down YM2413: six channels of two operators each, the first of which
 * modulates the second. The envelope timing, low frequency oscillators and loudness are approximations.
 *
 * $9010 selects a register and $9030 writes it. Both arrive here as one write to $9030, with the register number in the
 * upper byte of the data. A write to $9040 silences the chip, or lets it sound again.
 */
export class Vrc7Audio {
  CYCLES_PER_SAMPLE = 36;       // CPU cycles

  custom = new Uint8Array(8);
  customSettings = [decodeSettings(this.custom, 0), decodeSettings(this.custom, 1)];    // Follow the bytes above
  channels = Array.from({length: 6}, () => new Channel());
  silenced = false;
  active = false;

  cycles = 0;
  time = 0;                 // Samples, for the tremolo and vibrato
  output = 0;
  sum = 0;
  summedClocks = 0;

  write(address, data) {
    this.active = true;
    if (address === 0x9040) {
      if (data) {
        this.clearRegisters();
      }
      this.silenced = data !== 0;
    } else if (!this.silenced) {
      this.writeRegister(data >> 8, data & 0xFF);
    }
  }

  writeRegister(register, data) {
    if (register < 8) {
      this.custom[register] = data;
      this.updateCustomSettings();
      return;
    }
    const channel = this.channels[register & 0x0F];
    if (!channel) {
      return;
    }
    switch (register & 0xF0) {
      case 0x10:
        channel.frequency = (channel.frequency & 0x100) | data;
        break;
      case 0x20:
        channel.frequency = (channel.frequency & 0xFF) | ((data & 0x01) << 8);
        channel.octave = (data >> 1) & 0x07;
        channel.sustain = (data & 0x20) !== 0;
        channel.setKey((data & 0x10) !== 0);
        break;
      case 0x30:
        channel.instrument = data >> 4;
        channel.volume = data & 0x0F;
        break;
    }
  }

  updateCustomSettings() {
    this.customSettings.forEach((settings, operator) => decodeSettings(this.custom, operator, settings));
  }

  /**
   * One sample of one operator.
   *
   * @param operator      the operator's state
   * @param patch         its settings
   * @param channel       the channel it belongs to
   * @param modulation    added to the phase, in periods
   * @param level         the attenuation on top of the envelope and key scaling, in dB
   */
  sample(operator, patch, channel, modulation, level) {
    let keyScale = (channel.octave << 1) | (channel.frequency >> 8);
    if (!patch.keyRate) {
      keyScale >>= 2;
    }
    operator.updateEnvelope(patch, keyScale, channel.sustain);

    let step = channel.frequency * (1 << channel.octave) * patch.multiplier / (1 << 19);
    if (patch.vibrato) {
      step *= 1 + 0.0081 * Math.sin(2 * Math.PI * 6.4 * this.time / SAMPLE_RATE);
    }
    operator.phase = (operator.phase + step) % 1;

    let attenuation = operator.attenuation + level;
    if (patch.keyLevel > 0) {
      const scaled = Math.max(0, KEY_LEVEL[channel.frequency >> 5] - 6 * (7 - channel.octave));
      attenuation += scaled / (1 << (3 - patch.keyLevel));
    }
    if (patch.tremolo) {
      attenuation += 4.8 * Math.abs(2 * ((3.7 * this.time / SAMPLE_RATE) % 1) - 1);
    }
    if (operator.attenuation >= SILENT) {
      return 0;
    }
    let wave = Math.sin(2 * Math.PI * (operator.phase + modulation));
    if (patch.rectified && wave < 0) {
      wave = 0;
    }
    return wave * 10 ** (-attenuation / 20);
  }

  nextSample() {
    this.time++;
    let sum = 0;
    for (const channel of this.channels) {
      if (channel.carrier.attenuation >= SILENT && channel.carrier.stage === Stage.RELEASE) {
        continue;
      }
      const custom = channel.instrument === 0;
      const patch = custom ? this.custom : PATCHES[channel.instrument - 1];
      const settings = custom ? this.customSettings : PATCH_SETTINGS[channel.instrument - 1];
      const feedback = FEEDBACK[patch[3] & 0x07] * (channel.previous[0] + channel.previous[1]) / 2;
      const modulator = this.sample(channel.modulator, settings[0], channel, feedback,
          (patch[2] & 0x3F) * 0.75);
      channel.previous[1] = channel.previous[0];
      channel.previous[0] = modulator;
      sum += this.sample(channel.carrier, settings[1], channel, 2 * modulator, channel.volume * 3);
    }
    this.output = sum;
  }

  /**
   * One APU cycle, which is two CPU cycles.
   */
  clock() {
    this.cycles += 2;
    if (this.cycles >= this.CYCLES_PER_SAMPLE) {
      this.cycles -= this.CYCLES_PER_SAMPLE;
      this.nextSample();
    }
    this.sum += this.output;
    this.summedClocks++;
  }

  mixedOutputSample() {
    const level = this.summedClocks > 0 ? this.sum / this.summedClocks : 0;
    this.sum = this.summedClocks = 0;
    return level * 0.5 * (95.88 / (8128 / 15 + 100));     // A channel about half as loud as a square channel
  }

  clearRegisters() {
    this.custom.fill(0);
    this.updateCustomSettings();
    this.channels = Array.from({length: 6}, () => new Channel());
    this.output = 0;
  }

  reset() {
    this.clearRegisters();
    this.silenced = this.active = false;
    this.cycles = this.time = this.sum = this.summedClocks = 0;
  }
}
