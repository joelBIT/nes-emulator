
/**
 * The optional PRG RAM chip on some cartridge boards is an 8192 byte SRAM that provides 32 pages at $6000-$7FFF.
 */
export class ProgramRAM {
  data;
  changed = false;    // Set when the contents change, cleared by whoever saves them

  constructor(size = 0x2000) {
    this.data = new Uint8Array(size);     // The size must be a power of two
  }

  read(address) {
    return this.data[address & (this.data.length - 1)];
  }

  write(address, data) {
    address &= this.data.length - 1;
    if (this.data[address] !== data) {
      this.data[address] = data;
      this.changed = true;
    }
  }
}
