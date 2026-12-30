/**
 * The PPU Scroll Register.
 *
 * If the screen does not use split-scrolling, setting the position of the background requires only writing the X and Y
 * coordinates to $2005 and the high bit of both coordinates to $2000.
 *
 * Here are the related registers:
 *    v - Current VRAM address (15 bits)
 *    t - Temporary VRAM address (15 bits); can also be thought of as the address of the top left onscreen tile.
 *    x - Fine X scroll (3 bits)
 *    w - First or second write toggle (1 bit)
 *
 * The PPU uses the current VRAM address for both reading and writing PPU memory thru $2007, and for fetching nametable
 * data to draw the background. As it's drawing the background, it updates the address to point to the nametable data
 * currently being drawn. Bits 10-11 hold the base address of the nametable minus $2000. Bits 12-14 are the Y offset
 * of a scanline within a tile.
 *
 * The 15 bit registers t and v are composed this way during rendering:
 *
 * yyy NN YYYYY XXXXX
 * ||| || ||||| +++++-- coarse X scroll
 * ||| || +++++-------- coarse Y scroll
 * ||| ++-------------- nametable select
 * +++----------------- fine Y scroll
 *
 * Bits 0-4: Coarse X
 * Bits 5-9: Coarse Y
 * Bit 10: Name table X
 * Bit 11: Name table Y
 * Bit 12-14: Fine Y
 * Bit 15: Unused
 */
export class ScrollRegister {
  scroll = 0;

  getCoarseX() {
    return this.scroll & 0x001F;
  }

  setCoarseX(value) {
    this.scroll = (this.scroll & ~0x001F) | (value & 0x1F);
  }

  getCoarseY() {
    return (this.scroll & 0x03E0) >> 5;
  }

  setCoarseY(value) {
    this.scroll = (this.scroll & ~0x03E0) | ((value & 0x1F) << 5);
  }

  getNameTableX() {
    return (this.scroll & 0x0400) >> 10;
  }

  setNameTableX(value) {
    this.scroll = value === 0 ? this.scroll & ~0x0400 : this.scroll | 0x0400;
  }

  getNameTableY() {
    return (this.scroll & 0x0800) >> 11;
  }

  setNameTableY(value) {
    this.scroll = value === 0 ? this.scroll & ~0x0800 : this.scroll | 0x0800;
  }

  getFineY() {
    return (this.scroll & 0x7000) >> 12;
  }

  setFineY(value) {
    this.scroll = (this.scroll & ~0x7000) | ((value & 0x07) << 12);
  }

  getRegister() {
    return this.scroll;
  }

  setRegister(data) {
    this.scroll = (data) & 0xFFFF;
  }

  /**
   * To facilitate scrolling the NES stores two Nametables that lies next to each other. As the viewable area of the screen scrolls across
   * it crosses this boundary and we render from two different nametables simultaneously. The CPU is tasked with updating the invisible
   * parts of the nametable with the bits of level that are going to be seen next. When the viewable window scrolls past the end of
   * the second nametable, it is wrapped back around into the first one, and this allows you to have a continuous scrolling motion
   * in two directions.
   */
  incrementScrollX() {
    if (this.getCoarseX() === 31) {
      this.setCoarseX(0);
      this.setNameTableX(this.getNameTableX() > 0 ? 0 : 1);     // Flip a bit
    } else {
      this.setCoarseX(this.getCoarseX() + 1);
    }
  }

  incrementScrollY() {
    if (this.getFineY() < 7) {
      this.setFineY(this.getFineY() + 1);
    } else {
      this.setFineY(0);
      if (this.getCoarseY() === 29) {
        this.setCoarseY(0);
        this.setNameTableY(this.getNameTableY() > 0 ? 0 : 1);   // Flip a bit
      } else if (this.getCoarseY() === 31) {
        this.setCoarseY(0);
      } else {
        this.setCoarseY(this.getCoarseY() + 1);
      }
    }
  }

  /**
   * Each nametable has two rows of cells that are not tile information, instead they represent the attribute information
   * that indicates which palettes are applied to which area on the screen. This method reconstructs the 12-bit address
   * that is used to offset into the attribute memory to retrieve the desired attribute information.
   *
   * @returns {number}    the offset into the attribute memory
   */
  getAttributeMemoryOffset() {
    return (this.getNameTableY() << 11)
      | (this.getNameTableX() << 10)
      | ((this.getCoarseY() >> 2) << 3)
      | (this.getCoarseX() >> 2);
  }

  /**
   * Extracts the palette bits from the attribute byte.
   *
   * @param attributeByte         the attribute byte from the attribute memory
   * @returns {*}                 the palette bits from the attribute byte
   */
  getPaletteBits(attributeByte) {
    if (this.getCoarseY() & 0x02) {
      attributeByte >>= 4;
    }
    if (this.getCoarseX() & 0x02) {
      attributeByte >>= 2;
    }
    attributeByte &= 0x03;
    return attributeByte;
  }

  /**
   * Transfer the Y address from another Scroll Register to this Register.
   *
   * @param scrollRegister    the Scroll Register containing the Y address
   */
  transferAddressY(scrollRegister) {
    this.setFineY(scrollRegister.getFineY());
    this.setNameTableY(scrollRegister.getNameTableY());
    this.setCoarseY(scrollRegister.getCoarseY());
  }

  /**
   * Transfer the X address from another Scroll Register to this Register.
   *
   * @param scrollRegister    the Scroll Register containing the X address
   */
  transferAddressX(scrollRegister) {
    this.setNameTableX(scrollRegister.getNameTableX());
    this.setCoarseX(scrollRegister.getCoarseX());
  }

  reset() {
    this.scroll = (0x0000) & 0xFFFF;
  }
}
