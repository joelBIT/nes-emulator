import { ApuEvent } from "./events.js";
import { Region } from "../region.js";
import { SquareChannel } from "./channels/square.js";
import { TriangleChannel } from "./channels/triangle.js";
import { NoiseChannel } from "./channels/noise.js";
import { DeltaModulationChannel } from "./channels/dmc.js";
import { Mmc5Audio } from "./channels/mmc5.js";
import { Sunsoft5bAudio } from "./channels/sunsoft5b.js";
import { Namco163Audio } from "./channels/namco163.js";
import { Vrc6Audio } from "./channels/vrc6.js";
import { Vrc7Audio } from "./channels/vrc7.js";

/**
 * The sample rate for the system is 44100 Hz.
 *
 * The CPU talks to the APU via ports $4000 - $4015 and $4017. The APU has 5 channels: Square1, Square2, Triangle, Noise,
 * and DMC. The Delta modulation channel (DMC) plays samples (often vocals). Before the channels can be used to produce
 * sounds, they need to be enabled. Channels are toggled on and off via port $4015.
 */
export class APU {
  clockCounter = new Uint32Array(1);
  region = Region.NTSC;

  // The square channels' levels since the last output sample, see mixedOutputSample()
  square1Sum = 0;
  square2Sum = 0;
  summedClocks = 0;

  //  Square wave 1 channel
  square1Output = 0.0;
  squareChannel1 = new SquareChannel();

  //  Square wave 2 channel
  square2Output = 0.0;
  squareChannel2 = new SquareChannel(2);

  // Triangle channel
  triangleOutput = 0.0;
  triangleChannel = new TriangleChannel();

  //  Noise channel
  noiseOutput = 0.0;
  noiseChannel = new NoiseChannel();

  // Delta modulation channel
  dmcOutput = 0.0;
  deltaModulationChannel = new DeltaModulationChannel();

  // Extra channels on the cartridge
  mmc5 = new Mmc5Audio();
  namco163 = new Namco163Audio();
  sunsoft5b = new Sunsoft5bAudio();
  vrc6 = new Vrc6Audio();
  vrc7 = new Vrc7Audio();

  setRegion(region) {
    this.region = region;
    this.noiseChannel.setPeriods(region.noisePeriods);
    this.deltaModulationChannel.setRates(region.dmcRates);
  }

  /**
   * All output samples from the channels get mixed together. As in the NES, the mixing is not linear: the two square
   * channels share one output, and the triangle, noise and DMC share another, where a high DMC level makes the triangle
   * and noise quieter. The channel outputs are levels of 0 - 15, and 0 - 127 for the DMC.
   *
   * The square channels change level far more often than a sample is taken, so their average since the previous sample
   * is used. Picking single values would fold the high harmonics back as false tones.
   */
  mixedOutputSample() {
    const square = this.summedClocks > 0
        ? (this.square1Sum + this.square2Sum) / this.summedClocks
        : this.square1Output + this.square2Output;
    this.square1Sum = this.square2Sum = this.summedClocks = 0;
    const squareOut = square === 0 ? 0 : 95.88 / (8128 / square + 100);

    const tnd = this.triangleOutput / 8227 + this.noiseOutput / 12241 + this.dmcOutput / 22638;
    const tndOut = tnd === 0 ? 0 : 159.79 / (1 / tnd + 100);

    return squareOut + tndOut + (this.mmc5.active ? this.mmc5.mixedOutputSample() : 0)
        + (this.namco163.active ? this.namco163.mixedOutputSample() : 0)
        + (this.sunsoft5b.active ? this.sunsoft5b.mixedOutputSample() : 0)
        + (this.vrc6.active ? this.vrc6.mixedOutputSample() : 0)
        + (this.vrc7.active ? this.vrc7.mixedOutputSample() : 0);
  }

  /**
   * Quarter frame "beats" adjust the volume envelopes and the triangle's linear counter.
   */
  clockQuarterFrame() {
    this.squareChannel1.clockEnvelope();
    this.squareChannel2.clockEnvelope();
    this.noiseChannel.clockEnvelope();
    this.triangleChannel.clockLinearCounter();
  }

  /**
   * Half frame "beats" adjust the frequency sweepers.
   */
  clockHalfFrame() {
    this.squareChannel1.clockSweeper();
    this.squareChannel2.clockSweeper();
  }

  /**
   * Runs at half the speed of the CPU clock. Thus, the PPU clock is 6 times faster than the APU clock.
   *
   * The beats that change notes come from the frame counter next to the CPU, see ApuEvent.
   */
  clock() {
    if (this.clockCounter[0] % 6 === 0) {
      this.squareChannel1.clock();
      this.square1Output = this.squareChannel1.getOutput();

      this.squareChannel2.clock();
      this.square2Output = this.squareChannel2.getOutput();

      this.triangleChannel.clock();
      this.triangleOutput = this.triangleChannel.getOutput();

      this.noiseChannel.clock();
      this.noiseOutput = this.noiseChannel.getOutput();

      this.deltaModulationChannel.clock();
      this.dmcOutput = this.deltaModulationChannel.getOutput();

      this.square1Sum += this.square1Output;
      this.square2Sum += this.square2Output;
      this.summedClocks++;

      if (this.mmc5.active) {
        this.mmc5.clock();
      }
      if (this.namco163.active) {
        this.namco163.clock();
      }
      if (this.sunsoft5b.active) {
        this.sunsoft5b.clock();
      }
      if (this.vrc6.active) {
        this.vrc6.clock();
      }
      if (this.vrc7.active) {
        this.vrc7.clock();
      }
    }

    this.clockCounter[0]++;
  }

  /**
   * Square 1 channel is controlled with ports $4000 - $4003. Square 2 channel is controlled with ports $4004 - $4007.
   * Unlike the Square channels, we have no control over the Triangle channel's volume or tone. The Triangle channel
   * is manipulated via ports $4008-$400B.
   */
  write(address, data) {
    if (address >= 0x4800 && address <= 0x487F) {      // The RAM of a Namco 163, with the submapper above the byte
      this.namco163.setSubmapper(data >> 8);
      this.namco163.write(address & 0x7F, data & 0xFF);
    }

    switch (address) {

        /*
           *********************
           | First Square Wave |
           *********************
       */

      /**
       *    76543210
       *    ||||||||
       *    ||||++++- Volume
       *    |||+----- Saw Envelope Disable (0: use internal counter for volume; 1: use Volume for volume)
       *    ||+------ Length Counter Disable (0: use Length Counter; 1: disable Length Counter)
       *    ++------- Duty Cycle
       */
      case 0x4000:
        this.squareChannel1.setDuty((data & 0xC0) >> 6);
        this.squareChannel1.setHalt(data & 0x20);
        this.squareChannel1.setVolume(data & 0x0F);
        this.squareChannel1.disableEnvelope(data & 0x10);
        break;

      case 0x4001:
        this.squareChannel1.setSweeper(data);
        break;

      case 0x4002:
        this.squareChannel1.setReloadValue((this.squareChannel1.getSequencerReload() & 0xFF00) | data);
        break;

      case 0x4003:
        this.squareChannel1.setReloadValue(((data & 0x07) << 8) | (this.squareChannel1.getSequencerReload() & 0x00FF));
        this.squareChannel1.reloadTimer();
        this.squareChannel1.restartSequence();
        this.squareChannel1.startEnvelope();
        break;



        /*
           **********************
           | Second Square Wave |
           **********************
       */

      case 0x4004:
        this.squareChannel2.setDuty((data & 0xC0) >> 6);
        this.squareChannel2.setHalt(data & 0x20);
        this.squareChannel2.setVolume(data & 0x0F);
        this.squareChannel2.disableEnvelope(data & 0x10);
        break;

      case 0x4005:
        this.squareChannel2.setSweeper(data);
        break;

      case 0x4006:
        this.squareChannel2.setReloadValue((this.squareChannel2.getSequencerReload() & 0xFF00) | data);
        break;

      case 0x4007:
        this.squareChannel2.setReloadValue(((data & 0x07) << 8) | (this.squareChannel2.getSequencerReload() & 0x00FF));
        this.squareChannel2.reloadTimer();
        this.squareChannel2.startEnvelope();
        this.squareChannel2.restartSequence();
        break;




        /*
            *****************
            | Triangle Wave |
            *****************
        */

      case 0x4008:
        this.triangleChannel.setHalt(data & 0x80);    // Length counter halt / linear counter start
        this.triangleChannel.setLinearCounterReloadValue(data & 0x7F);
        break;

      case 0x400A:
        this.triangleChannel.setReloadValue((this.triangleChannel.getSequencerReload() & 0xFF00) | data);
        break;

      case 0x400B:
        this.triangleChannel.setReloadValue(((data & 0x07) << 8) | (this.triangleChannel.getSequencerReload() & 0x00FF));
        this.triangleChannel.reloadTimer();
        this.triangleChannel.setSequence();   // Here?
        this.triangleChannel.setReloadLinear();
        break;



        /*
           *********
           | Noise |
           *********
       */

      case 0x400C:
        this.noiseChannel.setVolume(data & 0x0F);
        this.noiseChannel.disableEnvelope(data & 0x10);
        this.noiseChannel.setHalt(data & 0x20);
        break;

      case 0x400E:
        this.noiseChannel.setTonal(data & 0x80);
        this.noiseChannel.setReload(data & 0x0F);
        break;

      case 0x400F:
        this.noiseChannel.startEnvelope();
        break;



                /*
                   *********
                   |  DMC  |
                   *********
                */

      case 0x4010:
        this.deltaModulationChannel.setRateIndex(data & 0x0F);
        break;

      case 0x4011:
        this.deltaModulationChannel.setLoadCounter(data & 0x7F);
        break;

      case ApuEvent.DMC_SAMPLE:
        this.deltaModulationChannel.load(data);
        break;

      case ApuEvent.CHANNELS:
        this.squareChannel1.setActive((data & 0x01) !== 0);
        this.squareChannel2.setActive((data & 0x02) !== 0);
        this.triangleChannel.setActive((data & 0x04) !== 0);
        this.noiseChannel.setActive((data & 0x08) !== 0);
        break;

      case ApuEvent.CARTRIDGE_CHANNELS:   // Only the MMC5 has any
        this.mmc5.setActiveChannels(data);
        break;

      case ApuEvent.SUNSOFT_5B:
        this.sunsoft5b.write(data >> 8, data & 0xFF);
        break;

      case ApuEvent.FRAME:
        this.clockQuarterFrame();
        if (data) {
          this.clockHalfFrame();
        }
        break;

      case 0xE000:          // Halts the sound of a Namco 163
        this.namco163.setHalted(data !== 0);
        break;

      case 0x9000:          // The VRC6, see Vrc6Audio
      case 0x9001:
      case 0x9002:
      case 0x9003:
      case 0xA000:
      case 0xA001:
      case 0xA002:
      case 0xB000:
      case 0xB001:
      case 0xB002:
        this.vrc6.write(address, data);
        break;

      case 0x9030:          // The VRC7, see Vrc7Audio
      case 0x9040:
        this.vrc7.write(address, data);
        break;

      case 0x5000:          // Also a register of the MMC5
        if (data === 'reset') {
          this.reset();
        } else {
          this.mmc5.write(address, data);
        }
        break;

      case 0x5002:
      case 0x5003:
      case 0x5004:
      case 0x5006:
      case 0x5007:
      case 0x5010:
      case 0x5011:
        this.mmc5.write(address, data);
        break;
    }
  }

  read(address) {
    return 0x00;
  }

  reset() {
    this.triangleChannel.reset();
    this.noiseChannel.reset();
    this.squareChannel2.reset();
    this.squareChannel1.reset();
    this.deltaModulationChannel.reset();
    this.mmc5.reset();
    this.namco163.reset();
    this.sunsoft5b.reset();
    this.vrc6.reset();
    this.vrc7.reset();
    this.clockCounter[0] = 0x00000000;
    this.square1Output = 0.0;
    this.square2Output = 0.0;
    this.square1Sum = this.square2Sum = this.summedClocks = 0;
    this.triangleOutput = 0.0;
    this.noiseOutput = 0.0;
    this.dmcOutput = 0.0;
  }
}

