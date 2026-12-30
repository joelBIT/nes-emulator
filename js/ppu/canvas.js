/**
 * Represents the screen that the player sees. All pixels of a frame are stored before the frame is rendered to the screen.
 */
export class Canvas {
  ctx;
  canvasImageData;        // Contains the pixel information that is rendered each frame
  pixels;                 // The same memory, one 32-bit RGBA value per pixel, row by row

  setContext(context) {
    this.ctx = context;
    this.canvasImageData = this.ctx.getImageData(0, 0, 256, 240);
    this.pixels = new Uint32Array(this.canvasImageData.data.buffer);
  }

  /**
   * Add the current frame to the canvas.
   */
  drawImageData() {
    this.ctx.putImageData(this.canvasImageData, 0, 0);
  }
}
