/**
 * Facilitates the use of 8-bit addresses and values.
 */
export class Register8Bits {
  register = 0;

  get() {
    return this.register;
  }

  set(value) {
    this.register = value & 0xFF;     // Wraps around, as the hardware does
  }
}

/**
 * Facilitates the use of 16-bit addresses and values.
 */
export class Register16Bits {
  register = 0;

  get() {
    return this.register;
  }

  set(value) {
    this.register = value & 0xFFFF;     // Wraps around, as the hardware does
  }
}

