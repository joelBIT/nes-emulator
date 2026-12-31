/**
 * Contains the Sprite pattern information stored in the low-bit plane and high-bit plane.
 */
export class Shifter {
  patternLow = new Uint8Array(8);           // Low-bit plane of the sprite
  patternHigh = new Uint8Array(8);          // High-bit plane of the sprite

  setPatternLow(index, data) {
    this.patternLow[index] = data;
  }

  setPatternHigh(index, data) {
    this.patternHigh[index] = data;
  }

  reset() {
    for (let i = 0; i < 8; i++) {
      this.patternHigh[i] = 0;
      this.patternLow[i] = 0;
    }
  }
}
