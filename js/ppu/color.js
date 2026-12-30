/**
 *  Palette. Each triplet represents the RGB (Red, Green, Blue) color.
 */
const PALETTE = [
  [101,101,101], [0,45,105], [19,31,127], [60,19,124], [96,11,98], [115,10,55], [113,15,7], [90,26,0], [52,40,0], [11,52,0],
  [0,60,0], [0,61,16], [0,56,64], [0,0,0], [0,0,0], [0,0,0], [174,174,174], [15,99,179], [64,81,208], [120,65,204], [167,54,169],
  [192,52,112], [189,60,48], [159,74,0], [109,92,0], [54,109,0], [7,119,4], [0,121,61], [0,114,125], [0,0,0], [0,0,0], [0,0,0],
  [254,254,255], [93,179,255], [143,161,255], [200,144,255], [247,133,250], [255,131,192], [255,139,127], [239,154,73],
  [189,172,44], [133,188,47], [85,199,83], [60,201,140], [62,194,205], [78,78,78], [0,0,0], [0,0,0], [254,254,255], [188,223,255],
  [209,216,255], [232,209,255], [251,205,253], [255,204,229], [255,207,202], [248,213,180], [228,220,168], [204,227,169],
  [185,232,184], [174,232,208], [175,229,234], [182,182,182], [0,0,0], [0,0,0]
];

// How much of a channel is left when another color is emphasized
const ATTENUATION = 0.816;

/**
 * The palette as it looks with each combination of the emphasis bits, bits 5-7 of $2001 (red, green and blue on NTSC).
 * Emphasizing a color does not brighten it, it dims the other two, so all three bits together dim the whole picture.
 * Each entry holds the RGBA bytes of a canvas pixel, indexed by the three emphasis bits followed by the six of the color.
 */
export const Color = new Uint32Array(8 * PALETTE.length);
const bytes = new Uint8Array(Color.buffer);     // Written byte by byte, so the order is right on any computer
for (let emphasis = 0; emphasis < 8; emphasis++) {
  PALETTE.forEach((color, index) => {
    const offset = (emphasis * PALETTE.length + index) * 4;
    color.forEach((value, channel) => {
      bytes[offset + channel] = (emphasis & ~(1 << channel)) ? Math.round(value * ATTENUATION) : value;
    });
    bytes[offset + 3] = 255;
  });
}
