
/**
 * The optional PRG RAM chip on some cartridge boards is an 8192 byte SRAM that provides 32 pages at $6000-$7FFF.
 */
export class ProgramRAM {
  data = new Uint8Array(0x2000);
  changed = false;    // Set when the contents change, cleared by whoever saves them

  read(address) {
    return this.data[address & 0x1FFF];
  }

  write(address, data) {
    if (this.data[address & 0x1FFF] !== data) {
      this.data[address & 0x1FFF] = data;
      this.changed = true;
    }
  }
}
