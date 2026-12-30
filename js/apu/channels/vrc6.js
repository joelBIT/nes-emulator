/**
 * One of the two square channels. The duty cycle is in sixteenths.
 */
class Vrc6Square {
  constantMode = false;
  duty = 0;
  volume = 0;
  period = 0;
  enabled = false;
  timer = 0;
  step = 15;

  write(register, data) {
    if (register === 0) {
      this.constantMode = (data & 0x80) !== 0;
      this.duty = (data >> 4) & 0x07;
      this.volume = data & 0x0F;
    } else if (register === 1) {
      this.period = (this.period & 0x0F00) | data;
    } else {
      this.period = (this.period & 0x00FF) | ((data & 0x0F) << 8);
      this.enabled = (data & 0x80) !== 0;
      if (!this.enabled) {
        this.step = 15;
      }
    }
  }

  clock(shift) {
    if (--this.timer < 0) {
      this.timer = this.period >> shift;
      if (this.enabled) {
        this.step = (this.step - 1) & 0x0F;
      }
    }
  }

  getOutput() {
    return this.enabled && (this.constantMode || this.step <= this.duty) ? this.volume : 0;     // 0 - 15
  }
}

/**
 * The sawtooth channel adds its rate to an accumulator six times, and then starts over.
 */
class Vrc6Saw {
  rate = 0;
  period = 0;
  enabled = false;
  timer = 0;
  step = 0;
  accumulator = 0;

  write(register, data) {
    if (register === 0) {
      this.rate = data & 0x3F;
    } else if (register === 1) {
      this.period = (this.period & 0x0F00) | data;
    } else {
      this.period = (this.period & 0x00FF) | ((data & 0x0F) << 8);
      this.enabled = (data & 0x80) !== 0;
      if (!this.enabled) {
        this.step = this.accumulator = 0;
      }
    }
  }

  clock(shift) {
    if (--this.timer < 0) {
      this.timer = this.period >> shift;
      if (!this.enabled) {
        return;
      }
      if (++this.step === 14) {
        this.step = this.accumulator = 0;
      } else if ((this.step & 0x01) === 0) {
        this.accumulator = (this.accumulator + this.rate) & 0xFF;
      }
    }
  }

  getOutput() {
    return this.accumulator >> 3;       // 0 - 31
  }
}

/**
 * The extra sound of Konami's VRC6 (Mappers 24 and 26): two square channels and a sawtooth channel. The registers have
 * the addresses of Mapper 24, $9000 - $B002.
 */
export class Vrc6Audio {
  squares = [new Vrc6Square(), new Vrc6Square()];
  saw = new Vrc6Saw();
  halted = false;
  shift = 0;              // Divides the periods, to raise all pitches at once
  active = false;

  // The level since the last output sample
  sum = 0;
  summedClocks = 0;

  write(address, data) {
    this.active = true;
    const register = address & 0x03;
    if (address === 0x9003) {
      this.halted = (data & 0x01) !== 0;
      this.shift = data & 0x04 ? 8 : (data & 0x02 ? 4 : 0);
    } else if (address >= 0xB000) {
      this.saw.write(register, data);
    } else {
      this.squares[(address >> 13) & 0x01].write(register, data);     // $9000 and $A000
    }
  }

  /**
   * One APU cycle, which is two CPU cycles. The channels run at the rate of the CPU.
   */
  clock() {
    for (let i = 0; i < 2 && !this.halted; i++) {
      this.squares[0].clock(this.shift);
      this.squares[1].clock(this.shift);
      this.saw.clock(this.shift);
    }
    this.sum += this.squares[0].getOutput() + this.squares[1].getOutput() + this.saw.getOutput();
    this.summedClocks++;
  }

  /**
   * A square channel is about as loud as one of the console's, the mixing is linear and the signal is inverted.
   */
  mixedOutputSample() {
    const level = this.summedClocks > 0 ? this.sum / this.summedClocks : 0;
    this.sum = this.summedClocks = 0;
    return -level * (95.88 / (8128 / 15 + 100)) / 15;
  }

  reset() {
    this.squares = [new Vrc6Square(), new Vrc6Square()];
    this.saw = new Vrc6Saw();
    this.halted = this.active = false;
    this.shift = this.sum = this.summedClocks = 0;
  }
}
