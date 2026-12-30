import { Shifter } from "./shifter.js";
import { OAM } from "./oam.js";

// Flags of the value getPixel() returns, above the five bits of the palette memory index
export const BEHIND_BACKGROUND = 0x20;
export const SPRITE_ZERO = 0x40;

/**
 * The foreground consists of sprites. The NES supports 64 8x8 pixel sprites or 64 8x16 pixel sprites.
 */
export class Foreground {
  shifter = new Shifter();
  spriteDataLow = new Uint8Array(1);        // Stores data for a sprite
  spriteDataHigh = new Uint8Array(1);       // Stores data for a sprite
  spriteAddressLow = new Uint16Array(1);    // Location in character memory where to read sprite patterns from
  spriteAddressHigh = new Uint16Array(1);   // Location in character memory where to read sprite patterns from
  spriteZeroHitPossible = false;
  OAM = new OAM();        // Contains approximately 64 sprites (256 bytes), where each sprite's information occupies 4 bytes
  SPRITE_BYTES = 4;

  setPatternLow(index, data) {
    this.shifter.setPatternLow(index, data);
  }

  setPatternHigh(index, data) {
    this.shifter.setPatternHigh(index, data);
  }

  shift(index) {
    this.shifter.shift(index);
  }

  getSpriteAddressLow() {
    return this.spriteAddressLow[0];
  }

  setSpriteAddressLow(address) {
    this.spriteAddressLow[0] = address;
  }

  getSpriteAddressHigh() {
    return this.spriteAddressHigh[0];
  }

  setSpriteAddressHigh(address) {
    this.spriteAddressHigh[0] = address;
  }

  getSpriteDataLow() {
    return this.spriteDataLow[0];
  }

  setSpriteDataLow(data) {
    this.spriteDataLow[0] = data;
  }

  getSpriteDataHigh() {
    return this.spriteDataHigh[0];
  }

  setSpriteDataHigh(data) {
    this.spriteDataHigh[0] = data;
  }

  setSpriteZeroHitPossible(value) {
    this.spriteZeroHitPossible = value;
  }

  isSpriteZeroHitPossible() {
    return this.spriteZeroHitPossible;
  }

  /**
   *  Reverses the bits of an 8-bit value.
   */
  reverseBits(value) {
    value = (value & 0xF0) >> 4 | (value & 0x0F) << 4;
    value = (value & 0xCC) >> 2 | (value & 0x33) << 2;
    value = (value & 0xAA) >> 1 | (value & 0x55) << 1;

    return value;
  }

  /**
   * Flip Patterns Horizontally.
   */
  flipSpriteDataBits() {
    this.spriteDataHigh[0] = this.reverseBits(this.spriteDataHigh[0]);
    this.spriteDataLow[0] = this.reverseBits(this.spriteDataLow[0]);
  }

  spriteEvaluation(scanline, spriteSize) {
    return this.OAM.spriteEvaluation(scanline, spriteSize);
  }

  writeOAM(data) {
    this.OAM.writeData(this.OAM.getAddress(), data);
  }

  writeAddressOAM(address) {
    this.OAM.setAddress(address);
  }

  incrementAddressOAM() {
    this.OAM.incrementAddress();
  }

  getOAM() {
    return this.OAM.getData(this.OAM.getAddress());
  }

  /**
   * Each dot, the sprites count down to their X coordinate and are shifted out once they have reached it.
   */
  spriteShift() {
    const {secondaryOAM, spriteCount} = this.OAM;
    const {patternLow, patternHigh} = this.shifter;
    for (let i = 0, x = 3; i < spriteCount; i++, x += this.SPRITE_BYTES) {
      if (secondaryOAM[x] > 0) {
        secondaryOAM[x]--;
      } else {
        patternLow[i] <<= 1;
        patternHigh[i] <<= 1;
      }
    }
  }

  initializeForegroundRendering() {
    this.OAM.fillSecondaryOAM(0xFF);
    this.OAM.clearSpriteCount();
  }

  getSpriteCount() {
    return this.OAM.getSpriteCount();
  }

  getTileCellAndRow8by8(sprite, scanline) {
    return this.OAM.getTileCellAndRow8by8(sprite, scanline);
  }

  getHalfTileCellAndRow8by16(sprite, scanline) {
    return this.OAM.getHalfTileCellAndRow8by16(sprite, scanline);
  }

  isFlippedHorizontally(sprite) {
    return this.OAM.isFlippedHorizontally(sprite);
  }

  getCoordinateX(sprite) {
    return this.OAM.getCoordinateX(sprite);
  }

  /**
   * Check if any pixel has 0 as an X coordinate (means it should be rendered). The pixels are in priority order so the
   * first occurrence of a pixel with X coordinate 0 is the one that should be rendered (given that the pixel is not
   * transparent). The rest of the pixels are skipped and this method returns.
   *
   * @returns {number}    the pixel's index in palette memory, 16 and up, with the flags above. 0 if there is none.
   */
  getPixel() {
    const {secondaryOAM, spriteCount} = this.OAM;
    const {patternLow, patternHigh} = this.shifter;
    for (let i = 0, sprite = 0; i < spriteCount; i++, sprite += this.SPRITE_BYTES) {
      if (secondaryOAM[sprite + 3] === 0) {
        const pixel = ((patternHigh[i] & 0x80) >> 6) | ((patternLow[i] & 0x80) >> 7);
        if (pixel !== 0) {
          const attributes = secondaryOAM[sprite + 2];
          return 0x10 | ((attributes & 0x03) << 2) | pixel
            | ((attributes & 0x20) !== 0 ? BEHIND_BACKGROUND : 0)
            | (i === 0 ? SPRITE_ZERO : 0);
        }
      }
    }
    return 0;
  }

  reset() {
    this.clearShifters();
    this.clearSpriteData();
    this.OAM.reset();
    this.spriteZeroHitPossible = false;
  }

  clearShifters() {
    this.shifter.reset();
  }

  clearSpriteData() {
    this.spriteDataLow[0] = 0x00;
    this.spriteDataHigh[0] = 0x00;
    this.spriteAddressLow[0] = 0x0000;
    this.spriteAddressHigh[0] = 0x0000;
  }
}
