/**
 * The PPU Mask Register. This register controls the rendering of sprites and backgrounds, as well as colour effects.
 *
 * 7  bit  0
 * ---- ----
 * BGRs bMmG
 * |||| ||||
 * |||| |||+- Greyscale (0: normal color, 1: produce a greyscale display)
 * |||| ||+-- 1: Show background in leftmost 8 pixels of screen, 0: Hide
 * |||| |+--- 1: Show sprites in leftmost 8 pixels of screen, 0: Hide
 * |||| +---- 1: Show background
 * |||+------ 1: Show sprites
 * ||+------- Emphasize red (green on PAL/Dendy)
 * |+-------- Emphasize green (red on PAL/Dendy)
 * +--------- Emphasize blue
 *
 */
export class MaskRegister {
  // Worked out when the register is written, as the PPU asks on every dot
  showBackground = false;
  showSprites = false;
  rendering = false;              // True if either layer is shown
  backgroundStart = Infinity;     // The first dot of a line on which the background is visible
  spriteStart = Infinity;         // The same for the sprites
  colorMask = 0x3F;               // Greyscale keeps only the brightness of a color
  emphasis = 0;                   // Bits 5-7, in the NTSC order: red, green, blue
  swapEmphasis = false;           // True on PAL, which has green in bit 5 and red in bit 6

  setRegister(data) {
    this.showBackground = (data & 0x08) !== 0;
    this.showSprites = (data & 0x10) !== 0;
    this.rendering = this.showBackground || this.showSprites;
    this.backgroundStart = this.showBackground ? ((data & 0x02) !== 0 ? 1 : 9) : Infinity;
    this.spriteStart = this.showSprites ? ((data & 0x04) !== 0 ? 1 : 9) : Infinity;
    this.colorMask = (data & 0x01) !== 0 ? 0x30 : 0x3F;
    this.emphasis = (data >> 5) & 0x07;
    if (this.swapEmphasis) {
      this.emphasis = (this.emphasis & 0x04) | ((this.emphasis & 0x01) << 1) | ((this.emphasis & 0x02) >> 1);
    }
  }

  reset() {
    this.setRegister(0x00);
  }
}
