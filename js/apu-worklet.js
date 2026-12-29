import { APU } from './apu/apu.js';

/**
 * First-order high-pass filter. Removes the constant part of the signal, such as the level the DMC is left holding.
 */
class HighPassFilter {
  previousInput = 0.0;
  previousOutput = 0.0;

  constructor(cutoff) {
    const rc = 1.0 / (2.0 * Math.PI * cutoff);
    this.factor = rc / (rc + 1.0 / sampleRate);
  }

  apply(input) {
    this.previousOutput = this.factor * (this.previousOutput + input - this.previousInput);
    this.previousInput = input;
    return this.previousOutput;
  }
}

/**
 * First-order low-pass filter. Softens the highest frequencies.
 */
class LowPassFilter {
  previousOutput = 0.0;

  constructor(cutoff) {
    const rc = 1.0 / (2.0 * Math.PI * cutoff);
    this.factor = (1.0 / sampleRate) / (rc + 1.0 / sampleRate);
  }

  apply(input) {
    this.previousOutput += this.factor * (input - this.previousOutput);
    return this.previousOutput;
  }
}

/**
 * Does the actual audio processing in a Web Audio rendering thread.
 *
 * It lives in the AudioWorkletGlobalScope and runs on the Web Audio rendering thread.
 * In turn, an AudioWorkletNode based on it runs on the main thread.
 */
export class NesApuProcessor extends AudioWorkletProcessor {
  audioSamples = [];
  apu = new APU();
  SOUND_VOLUME = 1.5;     // increase sound volume by a factor of 1.5
  filters = [new HighPassFilter(90), new HighPassFilter(440), new LowPassFilter(14000)];    // As in the NES

  /**
   * The sound system runs at the audio context's sample rate (often 44.1 or 48 kHz) and the NES clock is running in MHz, therefore a number of
   * NES clocks must be executed to be equivalent to 1 sound sample duration. This method informs the APU about the
   * temporal properties of the surrounding emulation system.
   */
  audioTime = 0.0;                              // Accumulates elapsed audio time in between system samples
  audioTimePerSystemSample = 1.0 / sampleRate;  // Time between samples. sampleRate is the audio context's rate, often 48000
  audioTimePerNesClock = 1.0 / 5369318.0;       // The real-time duration that elapses during a real-time NES clock. This will be a constant describing how much artificial real-time passes per NES clock.

  constructor() {
    super();
    this.port.onmessage = (e) => {
      this.apu.write(e.data.address, e.data.data, e.data.pages);
    }
  }

  /**
   *  Here is the sound processed and outputted to the speakers.
   */
  process(inputs, outputs, parameters) {
    const output = outputs[0];

    // Synchronising with Audio
    while (this.audioSamples.length < 2048) {
      this.apu.clock();
      this.audioTime += this.audioTimePerNesClock;
      if (this.audioTime >= this.audioTimePerSystemSample) {
        this.audioTime -= this.audioTimePerSystemSample;
        const sample = this.filters.reduce((value, filter) => filter.apply(value), this.apu.mixedOutputSample());
        this.audioSamples.push(this.SOUND_VOLUME * sample);
      }
    }

    if (this.audioSamples.length >= 128) {
      output.forEach((channel) => {
        const samples = this.audioSamples.splice(0, channel.length);

        for (let i = 0; i < channel.length; i++) {
          channel[i] = samples[i];
        }
      });
    }

    return true;
  }

  reset() {
    this.audioSamples = [];
    this.apu.reset();
    this.audioTime = 0.0;
  }
}

registerProcessor('apu-worklet', NesApuProcessor);
