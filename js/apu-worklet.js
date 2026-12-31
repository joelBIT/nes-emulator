import { APU } from './apu/apu.js';
import { Region } from './region.js';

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

  reset() {
    this.previousInput = this.previousOutput = 0.0;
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

  reset() {
    this.previousOutput = 0.0;
  }
}

/**
 * Does the actual audio processing in a Web Audio rendering thread.
 *
 * It lives in the AudioWorkletGlobalScope and runs on the Web Audio rendering thread.
 * In turn, an AudioWorkletNode based on it runs on the main thread.
 */
export class NesApuProcessor extends AudioWorkletProcessor {
  queue = [];             // Writes waiting for their moment
  offset = null;          // Added to a write's CPU cycle to get the cycle on this thread's clock when it is due
  clocks = 0;             // NES clocks run on this thread, three per CPU cycle
  DELAY_SECONDS = 0.04;   // From the arrival of a frame until its end is heard
  delay;                  // The same in CPU cycles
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
  audioTimePerNesClock;                         // The real-time duration of a NES clock, a third of a CPU cycle

  constructor() {
    super();
    this.setRegion(Region.NTSC);
    this.port.onmessage = (e) => {
      if (e.data.writes) {
        this.schedule(e.data);
      } else if (e.data.data === 'reset') {
        this.reset();
      }
    }
  }

  setRegion(region) {
    this.apu.setRegion(region);
    this.delay = Math.round(this.DELAY_SECONDS * region.cpuRate);
    this.audioTimePerNesClock = 1.0 / (3 * region.cpuRate);
  }

  /**
   * A frame's writes arrive all at once, so they are queued and applied with the spacing the CPU made them with. The
   * emulator and the sound card do not run at exactly the same rate, so the offset between their clocks is adjusted a
   * little every frame. After a longer break, such as a hidden tab, it is set anew.
   */
  schedule({writes, end, region}) {
    if (region !== this.apu.region.name) {
      this.setRegion(Region[region]);
    }
    const now = this.clocks / 3;
    const lead = end + this.offset - now;
    if (this.offset === null || lead < 0 || lead > 2 * this.delay) {
      this.offset = now + this.delay - end;
    } else {
      this.offset += (this.delay - lead) * 0.005;
    }
    for (const write of writes) {
      write.due = (write.cycle + this.offset) * 3;      // Fixed now, so that the spacing within a frame is kept
      this.queue.push(write);
    }
  }

  applyDueWrites() {
    while (this.queue.length > 0 && this.queue[0].due <= this.clocks) {
      const {address, data} = this.queue.shift();
      this.apu.write(address, data);
    }
  }

  /**
   *  Here is the sound processed and outputted to the speakers.
   */
  process(inputs, outputs, parameters) {
    const output = outputs[0];

    // Runs the APU just far enough to fill this block, applying each write when its time has come
    const length = output[0].length;
    for (let i = 0; i < length;) {
      this.applyDueWrites();
      this.apu.clock();
      this.clocks++;
      this.audioTime += this.audioTimePerNesClock;
      if (this.audioTime >= this.audioTimePerSystemSample) {
        this.audioTime -= this.audioTimePerSystemSample;
        const sample = this.filters.reduce((value, filter) => filter.apply(value), this.apu.mixedOutputSample());
        for (const channel of output) {
          channel[i] = this.SOUND_VOLUME * sample;
        }
        i++;
      }
    }

    return true;
  }

  reset() {
    this.queue = [];
    this.offset = null;
    this.apu.reset();
    this.filters.forEach(filter => filter.reset());     // They would carry the last game's signal into the next
    this.audioTime = 0.0;
  }
}

registerProcessor('apu-worklet', NesApuProcessor);
