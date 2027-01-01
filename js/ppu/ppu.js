import { Region } from "../region.js";
import { MemoryArea } from "./memory.js";
import { MaskRegister } from "./registers/mask.js";
import { ControlRegister } from './registers/control.js';
import { ScrollRegister } from './registers/scroll.js';
import { StatusRegister } from './registers/status.js';
import { NameTableContainer } from "./nametable.js";
import { Color } from './color.js';
import { Background } from "./background/background.js";
import { Foreground, BEHIND_BACKGROUND, SPRITE_ZERO } from "./foreground/foreground.js";
import { Canvas } from "./canvas.js";
import { Fetch } from "../cartridge/mappers/mapper.js";

/**
 * Picture Processing Unit - generates a composite video signal with 240 lines of pixels to a screen.
 * The CPU talks to the PPU via 8 (actually 9) registers using addresses 0x2000 - 0x2007 (although they are
 * mirrored over a larger address range).
 */
class PPU {
  palettes = new MemoryArea();                 // contains the colors
  nameTables = new NameTableContainer();       // describes the layout of the background
  END_OF_SCANLINE = 340;
  END_OF_VISIBLE_SCANLINE = 256;
  VERTICAL_BLANK_LINE_START = 241;
  POST_RENDER_IDLE_LINE = 240;
  VISIBLE_FRAME_START = 0;
  PRE_VISIBLE_FRAME_LINE = -1;
  RESET_X_POSITION = 257;
  END_OF_SPRITE_FETCHES = 320;
  SPRITE_BYTES = 4;
  A12_FILTER_SAMPLES = 3;    // Low samples, 4 dots apart, that A12 needs for its next rise to be seen: about 3 CPU cycles

  scrollVRAM = new ScrollRegister();      // Active "pointer" address into nametable to extract background tile info
  scrollTRAM = new ScrollRegister();      // Temporary store of information to be "transferred" into "pointer" at various times

  statusRegister = new StatusRegister();
  maskRegister = new MaskRegister();
  controlRegister = new ControlRegister();

  region = Region.NTSC;
  oddFrame = false;
  skipDot = false;           // Decided at the end of the pre-render line, before the dot is actually skipped
  nmi = false;
  nmiCancelled = false;      // Set by a $2002 read just after vblank starts, withdraws that frame's NMI only
  vblankSuppressed = false;  // Set by a $2002 read just before vblank starts, so the flag is never set that frame
  scanline = 0;     // Represent which row of the screen, a scanline is 1 pixel high
  cycle = 0;        // Represent current column of the screen
  frameComplete = false;
  a12LowSamples = 0;        // How long A12 has been low, counted up to A12_FILTER_SAMPLES
  addressLatch = 0x00;      // Address latch is used to indicate if write is to the low byte or the high byte
  dataBuffer = 0x00;   // When we read data from the PPU it is delayed by 1 cycle so we need to buffer that byte

  // The PPU's own data bus keeps the last value moved through a register, each bit fading if it is not driven again
  OPEN_BUS_FRAMES = 36;                       // Roughly 600 ms
  openBus = 0x00;
  openBusDriven = new Uint32Array(8);         // The frame in which each bit was last driven
  frameCount = 0;

  // Background rendering
  background = new Background();

  // Foreground rendering
  foreground = new Foreground();

  cartridge;
  mapper;                    // The cartridge's, kept here as it is needed all the time
  watchesA12 = false;
  watchesTiles = false;
  watchesAddresses = false;
  nameTablePatterns = false;
  canvas = new Canvas();

  setContext(context) {
    this.canvas.setContext(context);
  }

  connectCartridge(cartridge) {
    this.cartridge = cartridge;
    this.mapper = cartridge.getMapper();
    this.watchesA12 = this.mapper.watchesA12();
    this.watchesTiles = this.mapper.watchesTiles();
    this.watchesAddresses = this.mapper.watchesAddresses();
    this.nameTablePatterns = this.mapper.usesNameTablesForPatterns();
  }

  setRegion(region) {
    this.region = region;
    this.maskRegister.swapEmphasis = region.swapEmphasis;
  }

  isNMI() {
    return this.nmi;
  }

  clearNMI() {
    this.nmi = false;
  }

  /**
   * @returns {boolean} true while the screen is being drawn, when the PPU is using its own memory and addresses
   */
  isDrawing() {
    return this.maskRegister.rendering && this.scanline < this.POST_RENDER_IDLE_LINE;
  }

  /**
   * While the screen is drawn, the PPU's memory bus is taken by its own fetches, so $2007 reaches the address one of them
   * has put there instead of the VRAM address. Every 8 dots they are a nametable byte, an attribute byte and two pattern
   * bytes, of the background or, on dots 257-320, of a sprite. As in getA12(), this is one dot ahead of the console.
   * The mapper is told which kind of fetch it is, as it may bank them differently.
   *
   * @returns {number}    the address on the bus
   */
  renderingAddress() {
    const cycle = this.cycle;
    const vramAddress = this.scrollVRAM.getRegister();
    const nameTable = 0x2000 | (vramAddress & 0x0FFF);
    this.mapper.fetchKind = Fetch.BACKGROUND;

    if (cycle === 0) {
      // The idle dot has the pattern address of the last tile ID fetched. Vertical blank left the VRAM address there.
      return this.scanline === this.PRE_VISIBLE_FRAME_LINE ? vramAddress & 0x3FFF
        : this.controlRegister.getBackgroundPatternTableAddress() + this.background.getTileCell() + this.scrollVRAM.getFineY();
    }
    if (cycle > 336) {
      return nameTable;     // Two more nametable fetches end the line
    }
    const dot = (cycle - 1) & 0x07;
    if (dot < 2) {
      return nameTable;
    }
    if (dot < 4) {
      return 0x23C0 | this.scrollVRAM.getAttributeMemoryOffset();
    }
    const bitPlane = dot < 6 ? 0 : 8;
    if (cycle < this.RESET_X_POSITION || cycle > this.END_OF_SPRITE_FETCHES) {
      return this.controlRegister.getBackgroundPatternTableAddress() + this.background.getTileCell()
        + this.scrollVRAM.getFineY() + bitPlane;
    }
    this.mapper.fetchKind = Fetch.SPRITE;
    const sprite = ((cycle - this.RESET_X_POSITION) >> 3) * this.SPRITE_BYTES;
    return this.getSpritePatternAddress(sprite) + bitPlane;
  }

  /**
   * @param sprite        where the sprite is in secondary OAM. Unused places are filled with $FF.
   * @returns {number}    the address of the low bit plane of the sprite's row on this line
   */
  getSpritePatternAddress(sprite) {
    if (!this.controlRegister.isSpriteSize8by8()) {
      return this.foreground.getHalfTileCellAndRow8by16(sprite, this.scanline);
    }
    const {OAM} = this.foreground;
    const row = this.scanline - OAM.getCoordinateY(sprite);
    return this.controlRegister.getSpritePatternTableAddress() | (OAM.getTileID(sprite) << 4)
      | ((OAM.isFlippedVertically(sprite) ? ~row : row) & 0x07);
  }

  /**
   * $2007 moves the VRAM address after each access. While the screen is drawn the circuits that step it through the
   * background are in use instead, and it moves on to the next tile and the next row of pixels at the same time.
   */
  incrementAddressVRAM() {
    if (this.isDrawing()) {
      this.scrollVRAM.incrementScrollX();
      this.scrollVRAM.incrementScrollY();
    } else {
      this.scrollVRAM.setRegister(this.scrollVRAM.getRegister() + this.controlRegister.getIncrementMovement());
      this.reportAddress(this.scrollVRAM.getRegister());
    }
  }

  /**
   * What $2004 gives. While the visible lines are drawn, it is the sprite memory the PPU is reading at that moment.
   */
  readDataOAM() {
    if (!this.isDrawing() || this.scanline < this.VISIBLE_FRAME_START) {
      return this.foreground.getOAM();
    }
    const {secondaryOAM} = this.foreground.OAM;
    if (this.cycle >= 1 && this.cycle <= 64) {
      return 0xFF;      // The list of the next line's sprites is being cleared
    }
    if (this.cycle > 64 && this.cycle <= this.END_OF_VISIBLE_SCANLINE) {
      return this.foreground.OAM.evaluationByte((this.cycle - 65) >> 1, this.scanline,
          this.controlRegister.getSpriteSizeInRows());
    }
    if (this.cycle > this.END_OF_VISIBLE_SCANLINE && this.cycle <= this.END_OF_SPRITE_FETCHES) {
      const dot = this.cycle - this.RESET_X_POSITION;     // Y, tile and attributes of each sprite, then X for the rest
      return secondaryOAM[(dot >> 3) * this.SPRITE_BYTES + Math.min(dot & 0x07, 3)];
    }
    return secondaryOAM[0];
  }

  /**
   * A write to $2004. While the screen is drawn nothing is stored, and OAMADDR moves on to another sprite.
   */
  writeDataOAM(data) {
    if (this.isDrawing()) {
      this.foreground.writeAddressOAM(this.foreground.OAM.getAddress() + this.SPRITE_BYTES);
    } else {
      this.foreground.writeOAM(data);
      this.foreground.incrementAddressOAM();
    }
  }

  incrementScrollX() {
    if (this.maskRegister.rendering) {
      this.scrollVRAM.incrementScrollX();
    }
  }

  /**
   *  Increment downwards to the next scanline when reaching the end of a visible scanline,
   */
  incrementScrollY() {
    if (this.maskRegister.rendering) {
      this.scrollVRAM.incrementScrollY();
    }
  }

  /**
   * Reset the X position to the beginning of the new scanline.
   */
  transferAddressX() {
    if (this.maskRegister.rendering) {
      this.scrollVRAM.transferAddressX(this.scrollTRAM);
    }
  }

  transferAddressY() {
    if (this.maskRegister.rendering) {
      this.scrollVRAM.transferAddressY(this.scrollTRAM);
    }
  }

  /**
   * Selects the target nametable, and attribute byte offset. Attribute memory begins at 0x03C0 within a nametable. This
   * address is offset with 0x2000 so we get 0x23C0.
   */
  setTileAttribute() {
    this.mapper.fetchKind = Fetch.BACKGROUND;
    const attributeByte = this.readMemory(0x23C0 | this.scrollVRAM.getAttributeMemoryOffset());
    this.background.setTileAttribute(this.scrollVRAM.getPaletteBits(attributeByte));
  }

  setTileLSB() {
    this.mapper.fetchKind = Fetch.BACKGROUND;
    this.background.setTileLSB(this.readMemory((this.controlRegister.getBackgroundPatternTableAddress())
      + this.background.getTileCell() + this.scrollVRAM.getFineY()));
  }

  setTileMSB() {
    this.mapper.fetchKind = Fetch.BACKGROUND;
    this.background.setTileMSB(this.readMemory((this.controlRegister.getBackgroundPatternTableAddress())
      + this.background.getTileCell() + this.scrollVRAM.getFineY() + 8));
  }

  /**
   * The PPU is actively drawing screen state during scanlines  0 - 240.
   * During scanlines 241 - 262, the CPU is updating the state of the PPU for the next frame.
   *
   * Scanlines represent the horizontal rows across the screen. The NES is 256 pixels across this line, and 240 pixels down.
   * However, the scanline can exceed this dimension. One cycle is one pixel across the scanline (crudly). Since the scanline goes
   * beyond the edge of the screen so does the cycle count. There are 341 cycles per scanline (an approximation). Scanlines
   * continue under the bottom of the screen. Thus there are 261 scanlines. This period of unseen scanlines is called the
   * Vertical Blanking Period.
   *
   * Once the vertical blank period has started, the CPU can change the nature of the PPU. It is during this period
   * that the CPU is setting up the PPU for the next frame. In this emulator a -1 scanline is used as a starting point
   * after the last scanline in the period is finished.
   *
   * It is important that the CPU finishes what it is doing while the screen is being rendered, otherwise we will get lag.
   * The vertical_blank bit in the STATUS word tells us if we are in screen space (0) or vertical blank period (1).
   * The CPU might have to wait an entire frame before the screen is updated.
   */
  clock() {
    const scanline = this.scanline;

    // Like vblank below, the sprite overflow flag changes one dot ahead of the console, to line up with the CPU
    if (scanline === this.region.lastScanline && this.cycle === this.END_OF_SCANLINE) {
      this.statusRegister.clearSpriteOverflow();
    }

    if (scanline < this.POST_RENDER_IDLE_LINE) {      // The pre-render line (-1) and the visible lines (0 to 239)
      this.clockRenderLine(scanline);
    }

    // The CPU is clocked after the PPU here, so vblank is raised slightly before dot 1 to line up with real hardware
    if (scanline === this.POST_RENDER_IDLE_LINE && this.cycle === this.END_OF_SCANLINE && this.controlRegister.isNmiEnabled()) {
      this.nmi = true;                                // The PPU must inform the CPU about the nmi(), and this can be done in the bus
    }

    if (scanline === this.VERTICAL_BLANK_LINE_START && this.cycle === 0) {
      if (!this.vblankSuppressed) {
        this.statusRegister.setVerticalBlank();
      }
      this.vblankSuppressed = false;
    }

    const cycle = this.cycle;
    if (cycle === 4 && scanline >= this.VISIBLE_FRAME_START && scanline <= this.POST_RENDER_IDLE_LINE) {
      this.mapper.detectScanline(scanline < this.POST_RENDER_IDLE_LINE && this.maskRegister.rendering);
    }

    // A fetch never changes A12 more often than every 4th dot, and the CPU cannot either
    if (this.watchesA12 && (cycle & 0x03) === 0) {
      this.trackA12(this.mapper);
    }

    if (cycle < this.END_OF_SCANLINE) {
      this.cycle = cycle + 1;
    } else {
      this.endOfScanline();
      if (this.scanline > this.region.lastScanline) {
        this.endOfFrame();
      }
    }
  }

  /**
   * One dot of the lines on which memory is fetched: the visible ones and the pre-render line before them.
   */
  clockRenderLine(scanline) {
    let cycle = this.cycle;
    const mask = this.maskRegister;

    if (cycle === 0) {
      if (scanline <= 0) {
        this.statusRegister.reset();
        this.foreground.clearShifters();
      }
      if (scanline === this.VISIBLE_FRAME_START && this.skipDot) {
        cycle = this.cycle = 1;     // "Odd Frame" cycle skip
        this.skipDot = false;
      }
    }

    // These cycles are for pre-loading the PPU with the information it needs to render the next 8 pixels
    if ((cycle >= 2 && cycle < 258) || (cycle >= 321 && cycle < 338)) {
      if (mask.showBackground) {
        this.background.shift();
      }
      if (mask.showSprites && cycle < 258) {
        this.foreground.spriteShift();
      }

      switch ((cycle - 1) & 0x07) {
        case 0:
          this.background.loadShifter();
          if (mask.rendering) {
            this.fetchTileID();
          }
          break;
        case 2:
          if (mask.rendering) {
            this.setTileAttribute();
          }
          break;
        case 4:
          if (mask.rendering) {
            this.setTileLSB();
          }
          break;
        case 6:
          if (mask.rendering) {
            this.setTileMSB();
          }
          break;
        case 7:
          this.incrementScrollX();
          break;
      }
    }

    if (cycle >= this.END_OF_VISIBLE_SCANLINE) {
      this.clockEndOfLine(scanline, cycle);
    } else if (cycle >= 65 && (cycle & 0x01) === 1 && scanline >= this.VISIBLE_FRAME_START) {
      this.searchForSpriteOverflow();
    }

    // Only dots 1-256 of lines 0-239 are on the screen. Writing outside that would wrap onto other lines.
    if (scanline >= this.VISIBLE_FRAME_START && cycle >= 1 && cycle <= this.END_OF_VISIBLE_SCANLINE) {
      this.renderPixel(scanline, cycle);
    }
  }

  /**
   * Dot 256 onwards: moving the VRAM address to the next line, and finding and fetching its sprites.
   */
  clockEndOfLine(scanline, cycle) {
    const rendering = this.maskRegister.rendering;

    if (cycle === this.END_OF_VISIBLE_SCANLINE) {
      this.incrementScrollY();
    }

    if (cycle === this.RESET_X_POSITION) {
      this.background.loadShifter();
      this.transferAddressX();
    }

    if (rendering && (cycle === 338 || cycle === this.END_OF_SCANLINE)) {
      this.fetchTileID();
    }

    if (scanline === this.PRE_VISIBLE_FRAME_LINE) {
      if (cycle >= 280 && cycle < 305) {    // End of vertical blank period so reset the Y address ready for rendering
        this.transferAddressY();
      }
      if (cycle === 337) {
        this.skipDot = this.region.oddFrameSkip && this.oddFrame && rendering;
      }
    }

    if (cycle === this.RESET_X_POSITION && scanline >= this.VISIBLE_FRAME_START) {
      this.foreground.initializeForegroundRendering();

      this.foreground.clearShifters();
      this.foreground.setSpriteZeroHitPossible(this.foreground.spriteEvaluation(scanline, this.controlRegister.getSpriteSizeInRows()));
    }

    // While the sprite patterns are fetched, rendering holds OAMADDR at 0. Games count on this for their next DMA.
    if (rendering && cycle >= this.RESET_X_POSITION && cycle <= this.END_OF_SPRITE_FETCHES) {
      this.foreground.writeAddressOAM(0);
    }

    if (rendering && cycle === this.END_OF_SCANLINE) {
      this.loadSpritePatternsForNextScanline();
    }
  }

  /**
   * Draws the pixel of one dot. The background pixel or the sprite pixel is chosen, it is possible for sprites to go
   * behind background tiles that are not transparent. Sprite zero hit is a collision between the two, so both must be
   * visible. It is never set on the last pixel of a line.
   */
  renderPixel(scanline, cycle) {
    const mask = this.maskRegister;
    const background = cycle >= mask.backgroundStart ? this.background.getPixel() : 0;
    const sprite = cycle >= mask.spriteStart ? this.foreground.getPixel() : 0;

    let index = background;      // Index in palette memory. 0 is the backdrop, shown where both are transparent
    if (sprite !== 0) {
      if (background !== 0) {
        if ((sprite & SPRITE_ZERO) !== 0 && this.foreground.spriteZeroHitPossible && cycle !== this.END_OF_VISIBLE_SCANLINE) {
          this.statusRegister.setSpriteZeroHit();
        }
        if ((sprite & BEHIND_BACKGROUND) === 0) {
          index = sprite & 0x1F;
        }
      } else {
        index = sprite & 0x1F;
      }
    }

    // The emphasis bits of the mask register select which version of the palette is used
    const color = this.palettes.memory[index] & mask.colorMask;
    this.canvas.pixels[scanline * 256 + cycle - 1] = Color[(mask.emphasis << 6) | color];
  }

  fetchTileID() {
    this.mapper.fetchKind = Fetch.BACKGROUND;
    if (this.watchesTiles) {
      // The last two tiles fetched on a line are the first two of the next one
      if (this.cycle > this.END_OF_SPRITE_FETCHES) {
        this.mapper.tileStarted((this.cycle - 321) >> 3, this.scanline + 1);
      } else {
        this.mapper.tileStarted((this.cycle >> 3) + 2, this.scanline);
      }
    }
    this.background.setTileID(this.readMemory(0x2000 | (this.scrollVRAM.getRegister() & 0x0FFF)));
  }

  /**
   * A12 is bit 12 of the address the PPU puts on its bus, which the MMC3 counts scanlines with. While the screen is
   * drawn it follows the pattern fetches, and otherwise the VRAM address, which the CPU moves through $2006 and $2007.
   * Rises that follow a short low period are not seen, such as those between two tiles from the same pattern table.
   *
   * @param mapper    the mapper to tell about a rise
   */
  trackA12(mapper) {
    if (this.getA12()) {
      if (this.a12LowSamples === this.A12_FILTER_SAMPLES) {
        mapper.a12Rise();
      }
      this.a12LowSamples = 0;
    } else if (this.a12LowSamples < this.A12_FILTER_SAMPLES) {
      this.a12LowSamples++;
    }
  }

  /**
   * The fetches take 8 dots for each tile or sprite: two nametable bytes and then two pattern bytes. The sprite patterns
   * are read all at once by loadSpritePatternsForNextScanline(), but on the bus they are fetched during dots 257-320.
   * As elsewhere, this is one dot ahead of the console to line up with the CPU, so the pattern half starts at dot 4 of 8.
   *
   * @returns {boolean} true if A12 is high on this dot
   */
  getA12() {
    if (!this.isDrawing()) {
      return (this.scrollVRAM.getRegister() & 0x1000) !== 0;
    }
    // The idle dot that starts each line, the last one here, already has the background's pattern address on the bus
    const idle = this.cycle === this.END_OF_SCANLINE;
    if (!idle && ((this.cycle & 0x07) < 4 || this.cycle >= 336)) {
      return false;     // A nametable or attribute byte
    }
    if (idle || this.cycle < 256 || this.cycle >= 320) {
      return this.controlRegister.getBackgroundPatternTableNumber() === 1;
    }
    if (this.controlRegister.isSpriteSize8by8()) {
      return this.controlRegister.getSpritePatternTableNumber() === 1;
    }
    // An 8x16 sprite's tile number picks the table. Unused slots hold tile $FF, so they fetch from $1000.
    const sprite = ((this.cycle - 256) >> 3) * this.SPRITE_BYTES;
    return (this.foreground.OAM.getTileID(sprite) & 0x01) === 1;
  }

  /**
   * At the end of a scanline, prepare the sprite shifters with the 8 or less selected sprites.
   */
  loadSpritePatternsForNextScanline() {
    this.cartridge.getMapper().fetchKind = Fetch.SPRITE;
    for (let i = 0, sprite = 0; i < this.foreground.getSpriteCount(); i++, sprite += this.SPRITE_BYTES) {
      this.foreground.clearSpriteData();
      if (this.controlRegister.isSpriteSize8by8()) {
        this.foreground.setSpriteAddressLow(this.controlRegister.getSpritePatternTableAddress()
          | this.foreground.getTileCellAndRow8by8(sprite, this.scanline));
      } else {
        this.foreground.setSpriteAddressLow(this.foreground.getHalfTileCellAndRow8by16(sprite, this.scanline));
      }

      // High bit plane equivalent is always offset by 8 bytes from low bit plane
      this.foreground.setSpriteAddressHigh(this.foreground.getSpriteAddressLow() + 8);

      // Now we have the address of the sprite patterns, we can read them
      this.foreground.setSpriteDataLow(this.readMemory(this.foreground.getSpriteAddressLow()));
      this.foreground.setSpriteDataHigh(this.readMemory(this.foreground.getSpriteAddressHigh()));

      // If the sprite is flipped horizontally, we need to flip the pattern bytes.
      if (this.foreground.isFlippedHorizontally(sprite)) {
        this.foreground.flipSpriteDataBits();
      }

      // Load the pattern into sprite shift registers ready for rendering on the next scanline
      this.foreground.setPatternLow(i, this.foreground.getSpriteDataLow());
      this.foreground.setPatternHigh(i, this.foreground.getSpriteDataHigh());
    }
  }

  /**
   * When the last cycle (dot) of a scanline is reached the scanline variable is incremented so that the next scanline
   * becomes the current one. To start in the beginning of this new scanline the cycle variable is set to 0.
   *
   */
  endOfScanline() {
    this.cycle = 0;
    this.scanline++;
  }

  /**
   * When the end of a frame is reached, draw that frame on the canvas, and set scanline to -1 in order to begin on
   * the next frame. The frameComplete boolean is set to true so that the emulator knows when a complete frame has been
   * rendered.
   */
  endOfFrame() {
    this.canvas.drawImageData();
    this.scanline = -1;
    this.frameComplete = true;
    this.frameCount++;
    this.oddFrame = !this.oddFrame;
  }

  /**
   * Sprites are examined during dots 65-256 of the visible lines, as long as background or sprites are shown.
   */
  searchForSpriteOverflow() {
    const oam = this.foreground.OAM;
    if (this.cycle === 65) {      // The same start as for the search for the sprites to draw, see clockEndOfLine()
      oam.startEvaluation(this.maskRegister.rendering ? oam.getAddress() : 0);
    }
    if (this.cycle >= 65 && this.cycle < 256 && this.cycle % 2 === 1
        && (this.maskRegister.rendering)) {
      if (oam.stepOverflowSearch(this.scanline, this.controlRegister.getSpriteSizeInRows())) {
        this.statusRegister.setSpriteOverflow();
      }
    }
  }

  isFrameCompleted() {
    return this.frameComplete;
  }

  /**
   * The PPU exposes eight memory-mapped registers to the CPU. These nominally sit at $2000 through $2007 in the
   * CPU's address space, but because their addresses are incompletely decoded, they're mirrored in every 8 bytes
   * from $2008 through $3FFF. For example, a write to $3456 is the same as a write to $2006.
   */
  readRegister(address) {
    switch (address) {
      case 0x0000: // Control
        break;
      case 0x0001: // Mask
        break;
      case 0x0002: // Status
        if (this.scanline === this.VERTICAL_BLANK_LINE_START) {    // This is to emulate NMI suppression
          if (this.cycle === 0) {                                  // Dot 0 has not been processed yet
            this.vblankSuppressed = true;
            this.nmiCancelled = true;
          } else if (this.cycle < 3) {
            this.nmiCancelled = true;
          }
        }

        // The act of reading is changing the state of the device
        this.driveOpenBus(this.statusRegister.getRegister(), 0xE0);     // Only the top three bits are driven
        const result = this.readOpenBus();
        this.statusRegister.clearVerticalBlank();
        this.addressLatch = 0;
        return result;
      case 0x0003: // OAM Address
        break;
      case 0x0004: // OAM Data
        this.driveOpenBus(this.readDataOAM(), 0xFF);
        break;
      case 0x0005: // Scroll
        break;
      case 0x0006: // PPU Address
        break;
      case 0x0007: // PPU Data
        this.cartridge.getMapper().fetchKind = Fetch.DATA;
        let data  = this.dataBuffer;
        let driven = 0xFF;
        // Past $3FFF the VRAM address wraps to $0000
        const vramAddress = this.isDrawing() ? this.renderingAddress() : this.scrollVRAM.getRegister() & 0x3FFF;
        this.dataBuffer = this.readMemory(vramAddress);
        if (vramAddress >= 0x3F00) {   // Handle palette addresses
          data = this.dataBuffer;
          driven = 0x3F;      // Palette entries are six bits wide
          this.dataBuffer = this.readMemory(vramAddress - 0x1000);
        }
        this.incrementAddressVRAM();
        this.driveOpenBus(data, driven);
        break;
    }

    return this.readOpenBus();      // Also all that a write-only register returns
  }

  /**
   * @param value     the value put on the PPU's data bus
   * @param mask      the bits that are driven, the others are left as they were
   */
  driveOpenBus(value, mask) {
    this.openBus = (this.openBus & ~mask) | (value & mask);
    for (let bit = 0; bit < 8; bit++) {
      if (mask & (1 << bit)) {
        this.openBusDriven[bit] = this.frameCount;
      }
    }
  }

  readOpenBus() {
    for (let bit = 0; bit < 8; bit++) {
      if (this.frameCount - this.openBusDriven[bit] > this.OPEN_BUS_FRAMES) {
        this.openBus &= ~(1 << bit);
      }
    }
    return this.openBus;
  }

  /**
   * The PPU exposes eight memory-mapped registers to the CPU. These nominally sit at $2000 through $2007 in the
   * CPU's address space, but because their addresses are incompletely decoded, they're mirrored in every 8 bytes
   * from $2008 through $3FFF. For example, a write to $3456 is the same as a write to $2006.
   *
   * 0x2000 CTRL    responsible for configuring the PPU to render in different ways
   * 0x2001 MASK    decides whether background or sprites are being drawn, and what's happening at the edges of the screen
   * 0x2002 STATUS  tells when it is safe to render
   *
   * 0x2005 SCROLL  through this register we can represent game worlds far larger than we can see on the screen
   * 0x2006 ADDRESS allows the CPU to directly read and write to the PPU's memory
   * 0x2007 DATA    allows the CPU to directly read and write to the PPU's memory
   */
  writeRegister(address, data) {
    this.driveOpenBus(data, 0xFF);
    if (address <= 0x0001) {
      this.cartridge.getMapper().ppuRegisterWritten(address, data);
    }
    switch (address) {
      case 0x0000: // Control
        const alreadyEnabled = this.controlRegister.isNmiEnabled();
        this.controlRegister.setRegister(data);
        // On the last dot of vblank the flag is about to be cleared, too late for enabling to raise an NMI
        const vblankEnding = this.scanline === this.PRE_VISIBLE_FRAME_LINE && this.cycle === 0;
        if (!alreadyEnabled && this.controlRegister.isNmiEnabled() > 0 && (this.statusRegister.getRegister() & 0x80) > 0 && !vblankEnding) {
          this.nmi = true;          // Invokes NMI immediately because nmi is set in control register when VBLANK is already set in status register
        }
        
        // Disabling NMI just as vblank starts withdraws it before the CPU has seen it
        if (!this.controlRegister.isNmiEnabled() && this.scanline === this.VERTICAL_BLANK_LINE_START && this.cycle < 3) {
          this.nmiCancelled = true;
        }

        this.scrollTRAM.setNameTableX(this.controlRegister.getNameTableX());
        this.scrollTRAM.setNameTableY(this.controlRegister.getNameTableY());
        break;
      case 0x0001: // Mask
        this.maskRegister.setRegister(data);
        break;
      case 0x0002: // Status
        break;
      case 0x0003: // OAM Address
        this.foreground.writeAddressOAM(data);
        break;
      case 0x0004: // OAM Data
        this.writeDataOAM(data);
        break;
      case 0x0005: // Scroll
        if (this.addressLatch === 0) {
          this.background.setFineX(data & 0x07);
          this.scrollTRAM.setCoarseX(data >> 3);
          this.addressLatch = 1;
        } else {
          this.scrollTRAM.setFineY(data & 0x07);
          this.scrollTRAM.setCoarseY(data >> 3);
          this.addressLatch = 0;
        }
        break;
      case 0x0006: // PPU Address
        if (this.addressLatch === 0) {
          this.scrollTRAM.setRegister(((data & 0x3F) << 8) | (this.scrollTRAM.getRegister() & 0x00FF));   // Store the lower 8 bits of the PPU address
          this.addressLatch = 1;
        } else {
          this.scrollTRAM.setRegister((this.scrollTRAM.getRegister() & 0xFF00) | data);     // Tram holds the desired scroll address which the PPU uses to refresh VRAM
          this.scrollVRAM.setRegister(this.scrollTRAM.getRegister());
          if (!this.isDrawing()) {
            this.reportAddress(this.scrollVRAM.getRegister());
          }
          this.addressLatch = 0;
        }
        break;
      case 0x0007: // PPU Data
        this.cartridge.getMapper().fetchKind = Fetch.DATA;
        if (this.isDrawing()) {
          // The byte written is not the CPU's but the low byte of the address, except to the palette
          const address = this.renderingAddress();
          this.writeMemory(address, address < 0x3F00 ? address & 0xFF : data);
        } else {
          this.writeMemory(this.scrollVRAM.getRegister(), data);
        }
        this.incrementAddressVRAM();
        break;
    }
  }

  /**
   * For the mappers that follow the PPU's address bus.
   */
  reportAddress(address) {
    if (this.watchesAddresses) {
      this.mapper.addressChanged(address & 0x3FFF);
    }
  }

  readMemory(address) {
    address &= 0x3FFF;
    this.reportAddress(address);
    if (address >= 0x0000 && address <= 0x1FFF) {
      if (this.nameTablePatterns) {
        const nameTable = this.mapper.nameTableAt(address, this.nameTables);
        if (nameTable) {
          return nameTable.read(address & 0x03FF);
        }
      }
      return this.cartridge.readByPPU(address);
    } else if (address >= 0x2000 && address <= 0x3EFF) {
      address &= 0x0FFF;
      const mapper = this.cartridge.getMapper();
      if (mapper.handlesNameTables()) {
        return mapper.readNameTable(address, this.nameTables);
      }
      if (mapper.hasCharacterNameTables()) {
        return this.cartridge.readNameTableByPPU(address);
      }
      return this.nameTables.read(address, this.cartridge.getMirror());
    } else if (address >= 0x3F00 && address <= 0x3FFF) {
      address &= 0x001F;
      if (address === 0x0010) {
        address = 0x0000;
      } else if (address === 0x0014) {
        address = 0x0004;
      } else if (address === 0x0018) {
        address = 0x0008;
      } else if (address === 0x001C) {
        address = 0x000C;
      }
      return this.palettes.read(address) & this.maskRegister.colorMask;
    }
    return 0x00;
  }

  writeMemory(address, data) {
    address &= 0x3FFF;
    this.reportAddress(address);
    if (address >= 0x0000 && address <= 0x1FFF) {
      const nameTable = this.nameTablePatterns ? this.mapper.nameTableAt(address, this.nameTables) : undefined;
      if (nameTable) {
        nameTable.write(address & 0x03FF, data);
      } else {
        this.cartridge.writeByPPU(address, data);
      }
    } else if (address >= 0x2000 && address <= 0x3EFF) {
      address &= 0x0FFF;
      const mapper = this.cartridge.getMapper();
      if (mapper.handlesNameTables()) {
        mapper.writeNameTable(address, data, this.nameTables);
      } else if (!mapper.hasCharacterNameTables()) {      // CHR ROM cannot be written
        this.nameTables.write(address, data, this.cartridge.getMirror());
      }
    } else if (address >= 0x3F00 && address <= 0x3FFF) {
      address &= 0x001F;
      if (address === 0x0010) {
        address = 0x0000;
      } else if (address === 0x0014) {
        address = 0x0004;
      } else if (address === 0x0018) {
        address = 0x0008;
      } else if (address === 0x001C) {
        address = 0x000C;
      }
      this.palettes.write(address, data);
    }
  }

  reset() {
    this.addressLatch = 0x00;
    this.dataBuffer = 0x00;
    this.openBus = 0x00;
    this.openBusDriven.fill(0);
    this.frameCount = 0;
    this.a12LowSamples = 0;
    this.scanline = 0;
    this.cycle = 0;
    this.background.reset();
    this.foreground.reset();
    this.statusRegister.reset();
    this.maskRegister.reset();
    this.controlRegister.reset();
    this.scrollVRAM.reset();
    this.scrollTRAM.reset();
    this.oddFrame = false;
    this.frameComplete = false;
    this.nmi = false;
    this.nmiCancelled = this.vblankSuppressed = this.skipDot = false;
    this.palettes = new MemoryArea();
    this.nameTables.reset();
  }
}

export const ppu = new PPU();
