import { Mirror } from "../mirror.js";

/**
 *  The iNES Format Header. The .nes file format is the standard for distribution of NES binary programs. An iNES file
 *  consists of several sections, and a 16-byte header is one of them. This class represents that header.
 *  The first 4 bytes (0-3) are the constants $4E $45 $53 $1A
 *  Byte 5 (4) is the size of PRG ROM in 16 KB units.
 *  Byte 6 (5) is the size of CHR ROM in 8 KB units (value 0 means the board uses CHR RAM).
 *  Byte 7 (6) corresponds to Flags 6 – Mapper, mirroring, battery, trainer.
 *  Byte 8 (7) corresponds to Flags 7 – Mapper, VS/Playchoice, NES 2.0.
 *  Byte 9 (8) is the size of PRG RAM in 8 KB units.
 *  Byte 10 (9) corresponds to TV system of choice (0: NTSC; 1: PAL).
 *  Byte 11 (10) corresponds to TV system, PRG-RAM presence.
 *  Bytes 12-16 (11-15) is unused padding.
 *
 *  A NES 2.0 header uses the later bytes differently. Of those, the low nybble of the 9th byte (8) holds bits 8-11 of
 *  the mapper number, and the 10th byte (9) the upper bits of the PRG ROM (low nybble) and CHR ROM (high nybble) sizes.
 *
 *
 *  Byte 7:
 * 76543210
 * ||||||||
 * |||||||+- Nametable arrangement: 0: vertical arrangement ("horizontal mirrored") (CIRAM A10 = PPU A11)
 * |||||||                          1: horizontal arrangement ("vertically mirrored") (CIRAM A10 = PPU A10)
 * ||||||+-- 1: Cartridge contains battery-backed PRG RAM ($6000-7FFF) or other persistent memory
 * |||||+--- 1: 512-byte trainer at $7000-$71FF (stored before PRG data)
 * ||||+---- 1: Alternative nametable layout
 * ++++----- Lower nybble of mapper number
 *
 *
 * Byte 8:
 * 76543210
 * ||||||||
 * |||||||+- VS Unisystem
 * ||||||+-- PlayChoice-10 (8 KB of Hint Screen data stored after CHR data)
 * ||||++--- If equal to 2, flags 8-15 are in NES 2.0 format
 * ++++----- Upper nybble of mapper number
 *
 */
export class FormatHeader {
  header = new DataView(new ArrayBuffer(16));

  constructor(header) {
    for (let i = 0; i < 16; i++) {
      this.header.setUint8(i, header[i]);
    }
  }

  isINES() {
    return this.header.getUint8(0) === 0x4E && this.header.getUint8(1) === 0x45 &&
      this.header.getUint8(2) === 0x53 && this.header.getUint8(3) === 0x1A;
  }

  /**
   * @returns {number}    the size of the PRG ROM in bytes
   */
  getProgramSize() {
    return this.getRomSize(this.header.getUint8(4), this.header.getUint8(9) & 0x0F, 0x4000);
  }

  /**
   * @returns {number}    the size of the CHR ROM in bytes, 0 if the board uses CHR RAM
   */
  getCharacterSize() {
    return this.getRomSize(this.header.getUint8(5), this.header.getUint8(9) >> 4, 0x2000);
  }

  /**
   * An iNES header only gives the number of units. NES 2.0 adds four upper bits to that number, and if they are all set
   * the first byte is instead read as EEEEEEMM, for a size of 2^E * (2M + 1) bytes.
   *
   * @param low       the size byte that both formats have
   * @param high      the upper nybble of a NES 2.0 size
   * @param unit      the number of bytes in a unit
   */
  getRomSize(low, high, unit) {
    if (!this.isINES2()) {
      return low * unit;
    }
    if (high === 0x0F) {
      return 2 ** (low >> 2) * ((low & 0x03) * 2 + 1);
    }
    return ((high << 8) | low) * unit;
  }

  getMirrorMode() {
    if (this.hasAlternativeNametableLayout()) {
      return Mirror.FOUR_SCREEN;
    }
    return this.isVerticalMirroring() ? Mirror.VERTICAL : Mirror.HORIZONTAL;
  }

  isVerticalMirroring() {
    return (this.header.getUint8(6) & 0x01) !== 0;
  }

  hasBattery() {
    return (this.header.getUint8(6) & 0x02) !== 0;
  }

  hasTrainer() {
    return this.header.getUint8(6) & 0x04;
  }

  isINES2() {
    return (this.header.getUint8(7) & 0x0C) === 0x08;
  }

  hasAlternativeNametableLayout() {
    return this.header.getUint8(6) & 0x08;
  }

  /**
   * NES 2.0 says which console a game is for in byte 12. iNES only has a bit in byte 9, which many PAL dumps leave
   * clear, and which is not to be trusted if text has been written over the end of the header. Games for both kinds of
   * console run as NTSC, and so do those for the Dendy, which is not emulated.
   *
   * @returns {boolean} true if the game is for a PAL console
   */
  isPAL() {
    if (this.isINES2()) {
      return (this.header.getUint8(12) & 0x03) === 1;
    }
    const clean = (this.header.getUint8(7) & 0x0C) === 0 && this.header.getUint32(12) === 0;
    return clean && (this.header.getUint8(9) & 0x01) !== 0;
  }

  /**
   * Some old tools wrote text such as "DiskDude!" over bytes 7-15, which turns byte 7 into a false upper nybble of the
   * mapper number. It is only used if the header is NES 2.0, or looks like a clean iNES header: bits 2 and 3 of byte 7
   * clear and bytes 12-15 zero. NES 2.0 numbers go up to 4095, with the upper bits in byte 8.
   */
  getMapperID() {
    const lower = this.header.getUint8(6) >> 4;
    const clean = (this.header.getUint8(7) & 0x0C) === 0 && this.header.getUint32(12) === 0;
    if (this.isINES2()) {
      return ((this.header.getUint8(8) & 0x0F) << 8) | (this.header.getUint8(7) & 0xF0) | lower;
    }
    return clean ? (this.header.getUint8(7) & 0xF0) | lower : lower;
  }

  /**
   * @returns {number} which variant of the mapper's boards this is, 0 if the header does not say
   */
  getSubmapperID() {
    return this.isINES2() ? this.header.getUint8(8) >> 4 : 0;
  }

  /**
   * @returns {number|undefined} bytes of PRG RAM, with and without a battery, if a NES 2.0 header tells
   */
  getProgramRamBytes() {
    return this.ramBytes(10);
  }

  /**
   * @returns {number|undefined} the same for CHR RAM
   */
  getCharacterRamBytes() {
    return this.ramBytes(11);
  }

  /**
   * Each half of the byte is the size of one chip, as a number of times 64 is doubled, and 0 where there is none.
   */
  ramBytes(index) {
    const sizes = this.isINES2() ? this.header.getUint8(index) : 0;
    const bytes = [sizes & 0x0F, sizes >> 4].reduce((total, shift) => total + (shift > 0 ? 64 << shift : 0), 0);
    return bytes > 0 ? bytes : undefined;
  }
}
