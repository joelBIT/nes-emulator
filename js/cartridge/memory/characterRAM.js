
/**
 *  Some cartridges have a CHR ROM, which holds a fixed set of graphics tile data available to the PPU from the moment
 *  it turns on. Other cartridges have a CHR RAM that holds data that the CPU has copied from PRG ROM through a port on
 *  the PPU (A few have both CHR ROM and CHR RAM). Some mappers are designed for CHR RAM; they let the CPU switch to a
 *  PRG ROM bank containing CHR data and copy it to CHR RAM.
 */
export class CharacterRAM {
  data;

  constructor(size = 0x2000) {
    this.data = new Uint8Array(size);     // The size must be a power of two
  }

  read(address) {
    return this.data[address & (this.data.length - 1)];
  }

  write(address, data) {
    this.data[address & (this.data.length - 1)] = data;
  }
}
