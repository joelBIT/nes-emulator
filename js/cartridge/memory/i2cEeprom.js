const State = Object.freeze({IDLE: 0, DEVICE: 1, ADDRESS: 2, WRITE: 3, READ: 4});

/**
 * A serial EEPROM on two wires, a clock and a data line, as found on Bandai's boards. Bytes go most significant bit
 * first, and each is followed by a ninth clock on which the receiver pulls the data line low to acknowledge it.
 *
 * The 24C02 (256 bytes) is addressed with a device byte, %1010000R, and for writing a byte with the address. The older
 * X24C01 (128 bytes) has no device byte: its first byte is the address followed by the read bit.
 *
 * The contents are kept in the cartridge's ProgramRAM, so that they are saved as battery backed RAM is.
 */
export class I2cEeprom {
  memory;
  isX24C01;

  state = State.IDLE;
  next = State.IDLE;        // The state after the acknowledge
  clockLine = 0;
  dataLine = 0;
  output = 1;               // What the chip puts on the data line, which it releases by leaving it high
  bits = 0;                 // Clocks seen of the current byte and its acknowledge
  shift = 0;
  address = 0;
  acknowledged = false;

  constructor(memory, isX24C01) {
    this.memory = memory;
    this.isX24C01 = isX24C01;
  }

  write(clockLine, dataLine) {
    if (clockLine && this.clockLine && dataLine !== this.dataLine) {
      // The data line only changes while the clock is high to start (falling) or stop (rising) a transfer
      this.state = dataLine ? State.IDLE : (this.isX24C01 ? State.ADDRESS : State.DEVICE);
      this.bits = this.shift = 0;
      this.output = 1;
    } else if (clockLine && !this.clockLine) {
      this.clockRise(dataLine);
    } else if (!clockLine && this.clockLine) {
      this.clockFall();
    }
    this.clockLine = clockLine;
    this.dataLine = dataLine;
  }

  clockRise(dataLine) {
    if (this.state === State.IDLE) {
      return;
    }
    if (this.bits < 8) {
      if (this.state !== State.READ) {
        this.shift = ((this.shift << 1) | dataLine) & 0xFF;
      }
    } else if (this.state === State.READ) {
      this.acknowledged = !dataLine;        // By the console, which wants another byte
    }
    this.bits++;
  }

  clockFall() {
    if (this.state === State.IDLE || this.bits === 0) {
      return;
    }
    if (this.state === State.READ) {
      if (this.bits < 8) {
        this.output = (this.shift >> (7 - this.bits)) & 0x01;
      } else if (this.bits === 8) {
        this.output = 1;
      } else if (this.acknowledged) {
        this.address = (this.address + 1) % this.size();
        this.load();
      } else {
        this.state = State.IDLE;
      }
    } else if (this.bits === 8) {
      this.receive(this.shift);
    } else if (this.bits === 9) {
      this.output = 1;
      this.bits = 0;
      this.state = this.next;
      if (this.state === State.READ) {
        this.load();
      }
    }
  }

  receive(byte) {
    if (this.state === State.DEVICE) {
      if ((byte & 0xF0) !== 0xA0) {
        this.state = State.IDLE;      // Meant for another chip
        return;
      }
      this.next = byte & 0x01 ? State.READ : State.ADDRESS;
    } else if (this.state === State.ADDRESS) {
      this.address = this.isX24C01 ? byte >> 1 : byte;
      this.next = this.isX24C01 && (byte & 0x01) ? State.READ : State.WRITE;
    } else {
      this.memory.write(this.address, byte);
      this.address = (this.address + 1) % this.size();
      this.next = State.WRITE;
    }
    this.output = 0;
  }

  load() {
    this.shift = this.memory.read(this.address);
    this.output = this.shift >> 7;
    this.bits = 0;
  }

  size() {
    return this.isX24C01 ? 128 : 256;
  }

  reset() {
    this.state = this.next = State.IDLE;
    this.clockLine = this.dataLine = this.bits = this.shift = this.address = 0;
    this.output = 1;
    this.acknowledged = false;
  }
}
