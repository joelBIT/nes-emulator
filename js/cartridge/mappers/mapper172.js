import { Mapper } from "./mapper.js";
import { Mirror } from "../../mirror.js";

/**
 * Mapper 172 is a board with the JV001 chip, a latch, adder and inverter that games use as copy protection. Its six
 * data lines are wired to the CPU's in reverse order.
 *
 * CPU $8000-$FFFF: 32 KB PRG ROM, not switchable
 * PPU $0000-$1FFF: 8 KB switchable CHR ROM bank
 *
 * Example games:
 *
 * 1991 Du Ma Racing
 * Mahjong Block
 *
 */
export class MapperOneHundredSeventyTwo extends Mapper {
  accumulator = 0;          // Only the low four bits are ever seen
  staging = 0;              // Low four bits of the input
  inverter = 0;             // Bits 4 and 5 of the input
  invert = true;
  increase = false;
  characterBank = 0;
  mirrorMode = Mirror.HARDWARE;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  mapReadByCPU(address) {
    return address & 0x7FFF;
  }

  /**
   * Read ($4100, mask $E103)
   * 7  bit  0
   * ---- ----
   * xxAA AAII
   * |||| ||||
   * |||| ||++- Input bits 1 and 0, flipped while inverting
   * ||++-++--- Accumulator bits 0 - 3
   * ++-------- Open bus, which is left over from the high byte of the address
   */
  readRegister(address) {
    if ((address & 0xE103) === 0x4100) {
      const upper = (this.invert ? ~this.inverter : this.inverter) & 0x30;
      return ((address >> 8) & 0xC0) | this.reverse((this.accumulator & 0x0F) | upper);
    }
  }

  /**
   * $4100: adds one to the accumulator, or loads it with the input, flipped while inverting
   * $4101: bit 5 turns inverting on
   * $4102: the input
   * $4103: bit 5 makes $4100 add instead of load
   */
  writeRegister(address, data) {
    const value = this.reverse(data);
    switch (address & 0xE103) {
      case 0x4100:
        this.accumulator = this.increase ? (this.accumulator + 1) & 0x0F : this.staging ^ (this.invert ? 0x0F : 0);
        break;
      case 0x4101:
        this.invert = (value & 0x01) !== 0;
        break;
      case 0x4102:
        this.staging = value & 0x0F;
        this.inverter = value & 0x30;
        break;
      case 0x4103:
        this.increase = (value & 0x01) !== 0;
        break;
    }
  }

  /**
   * A write to $8000-$FFFF, whatever its value, latches the chip's output as the CHR bank. It also sets the mirroring,
   * vertical while inverting and horizontal otherwise.
   */
  mapWriteByCPU(address, data) {
    if (address >= 0x8000) {
      this.characterBank = this.accumulator | this.inverter;
      this.mirrorMode = this.invert ? Mirror.VERTICAL : Mirror.HORIZONTAL;
    }
  }

  mapReadByPPU(address) {
    return this.characterBank * this.EIGHT_KILOBYTES_BANK + address;
  }

  mirror() {
    return this.mirrorMode;
  }

  reset() {
    this.accumulator = 0;
    this.staging = 0;
    this.inverter = 0;
    this.invert = true;
    this.increase = false;
    this.characterBank = 0;
    this.mirrorMode = Mirror.HARDWARE;
  }

  /**
   * @returns {number} the low six bits of a value in reverse order
   */
  reverse(value) {
    let reversed = 0;
    for (let bit = 0; bit < 6; bit++) {
      reversed |= ((value >> bit) & 0x01) << (5 - bit);
    }
    return reversed;
  }
}
