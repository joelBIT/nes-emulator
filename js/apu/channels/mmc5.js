import { SquareChannel } from "./square.js";
import { LengthCounter } from "../counter.js";

/**
 * The same as the console's square channels, except that there is no sweep unit and that very short periods are not
 * silenced.
 */
class ExpansionSquareChannel extends SquareChannel {
  lengthCounter = new LengthCounter();
  enabled = false;

  setEnable(enable) {
    this.enabled = enable;
    if (!enable) {
      this.lengthCounter.clear();
    }
  }

  isEnabled() {
    return this.enabled;
  }

  setHalt(halt) {
    super.setHalt(halt);
    this.lengthCounter.setHalt(halt);      // The same bit also stops the length counter
  }

  setCounter(index) {
    this.lengthCounter.setCounter(index);
  }

  clockCounter() {
    this.lengthCounter.clock(this.enabled);
  }

  clock() {
    if (this.enabled) {
      super.clock();
    }
  }

  reset() {
    super.reset();
    this.lengthCounter.reset();
    this.enabled = false;
  }

  getOutput() {
    if (this.lengthCounter.getCounter() > 0) {
      return ((this.waveform >> this.step) & 0x01) * this.envelope.getOutput();     // 0 - 15
    }
    return 0.0;
  }
}

/**
 * The extra sound of the MMC5 mapper: two square channels and a channel for raw 8-bit samples. It is silent for every
 * other game, as nothing is written to it.
 *
 * $5000, $5002, $5003: first square channel, as $4000, $4002 and $4003
 * $5004, $5006, $5007: second square channel
 * $5010: bit 0 selects the PCM read mode, $5011: the PCM level
 * $5015: bits 0 and 1 enable the square channels
 *
 * The PCM read mode, where the samples are picked up from the CPU's reads of cartridge memory, is not implemented.
 */
export class Mmc5Audio {
  FRAME_STEP = 3729;      // APU cycles between the clocks of the envelopes and length counters, about 240 Hz

  squares = [new ExpansionSquareChannel(), new ExpansionSquareChannel()];
  pcm = 0;
  pcmReadMode = false;
  active = false;         // True once something has been written, so that other games do not pay for this
  frameCycles = 0;

  // The square channels' levels since the last output sample, as for the console's own
  sum = 0;
  summedClocks = 0;

  write(address, data) {
    this.active = true;
    if (address < 0x5008) {
      this.writeSquare(this.squares[(address >> 2) & 0x01], address & 0x03, data);
    } else if (address === 0x5010) {
      this.pcmReadMode = (data & 0x01) !== 0;
    } else if (address === 0x5011) {
      if (!this.pcmReadMode && data !== 0) {      // A zero leaves the level as it was
        this.pcm = data;
      }
    } else if (address === 0x5015) {
      this.squares.forEach((square, i) => {
        square.setEnable(data & (1 << i));
      });
    }
  }

  writeSquare(square, register, data) {
    if (register === 0) {
      square.setDuty((data & 0xC0) >> 6);
      square.setHalt(data & 0x20);
      square.setVolume(data & 0x0F);
      square.disableEnvelope(data & 0x10);
    } else if (register === 2) {
      square.setReloadValue((square.getSequencerReload() & 0xFF00) | data);
    } else if (register === 3) {
      square.setReloadValue(((data & 0x07) << 8) | (square.getSequencerReload() & 0x00FF));
      square.reloadTimer();
      square.restartSequence();
      if (square.isEnabled()) {
        square.setCounter((data & 0xF8) >> 3);
      }
      square.startEnvelope();
    }
  }

  /**
   * One APU cycle.
   */
  clock() {
    if (++this.frameCycles === this.FRAME_STEP) {
      this.frameCycles = 0;
      for (const square of this.squares) {
        square.clockEnvelope();
        square.clockCounter();
      }
    }
    for (const square of this.squares) {
      square.clock();
      this.sum += square.getOutput();
    }
    this.summedClocks++;
  }

  /**
   * The channels are about as loud as the console's square and sample channels, and their signal is inverted.
   */
  mixedOutputSample() {
    const square = this.summedClocks > 0 ? this.sum / this.summedClocks : 0;
    this.sum = this.summedClocks = 0;
    const squareOut = square === 0 ? 0 : 95.88 / (8128 / square + 100);
    const pcmOut = this.pcm === 0 ? 0 : 159.79 / (22638 / (this.pcm / 2) + 100);    // Halved, the DMC has 7 bits
    return -(squareOut + pcmOut);
  }

  reset() {
    this.squares.forEach(square => square.reset());
    this.pcm = 0;
    this.pcmReadMode = false;
    this.active = false;
    this.frameCycles = 0;
    this.sum = this.summedClocks = 0;
  }
}
