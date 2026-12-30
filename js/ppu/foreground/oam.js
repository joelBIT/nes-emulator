/**
 * Sprites are stored in this class (Object Attribute Memory). This storage consists of 256 bytes of sprite information.
 * The information of one Sprite requires 4 bytes. Thus, the OAM can store 64 sprites (256/4). For the most part, all
 * of the characters in the pattern memory are represented as 8x8 pixels. Since the size of the OAM is only 256 bytes,
 * it only needs one byte of addressing information. DMA is used (due to its speed) to fill the OAM with data. Two ports
 * on the PPU can address the OAM directly (OAM_ADDR and OAM_DATA).
 *
 * A Sprite consists of four 8-bit registers: Y, tileID, attributes, and X. The attributes property consists of flags
 * that define how the sprite should be rendered.
 *
 * Byte 0: Y position of top of sprite.
 *
 * Byte 1: Tile index number (For 8x8 sprites, this is the tile number of this sprite within the pattern table
 *         selected in bit 3 of PPUCTRL ($2000)).
 *
 * 76543210
 * ||||||||
 * |||||||+- Bank ($0000 or $1000) of tiles
 * +++++++-- Tile number of top of sprite (0 to 254; bottom half gets the next tile)
 *
 *
 * Byte 2: Attributes.
 *
 * 76543210
 * ||||||||
 * ||||||++- Palette (4 to 7) of sprite
 * |||+++--- Unimplemented (read 0)
 * ||+------ Priority (0: in front of background; 1: behind background)
 * |+------- Flip sprite horizontally
 * +-------- Flip sprite vertically
 *
 *
 * Byte 3: X position of left side of sprite.
 *
 */
export class OAM {
  OAM = new Uint8Array(0x100);     // Contains approximately 64 sprites (256 bytes), where each sprite's information occupies 4 bytes
  secondaryOAM = new Uint8Array(0x20);   // Stores information about up to 8 sprites
  address = new Uint8Array(1);    // Some ports may access the OAM directly on this address
  evaluationStart = 0;  // Where in OAM the search for the next line's sprites begins, see startEvaluation()
  spriteCount = 0;    // How many sprites we find from the OAM that are going to be rendered on the next scanline, fill secondaryOAM with those
  ATTRIBUTES_BYTE = 2;
  SPRITE_BYTES = 4;
  OAM_BYTES = 256;
  TILE_ID_BYTE = 1;
  X_BYTE = 3;
  MAX_SPRITE_COUNT = 8;

  // State of the search for a ninth sprite on the line, see stepOverflowSearch()
  searchSprite = 0;     // Which of the 64 sprites is examined
  searchByte = 0;       // Which of its bytes is taken to be the Y coordinate
  searchFound = 0;      // Sprites found on the line so far
  searchBusy = 0;       // Steps left of copying a sprite that was found

  /**
   * The search for the sprites of the next line starts from OAMADDR, which is normally zero. The sprite found there is
   * treated as sprite zero. From an address that is not a multiple of four, the bytes there are taken to be a sprite.
   *
   * @param address     OAMADDR as the search starts
   */
  startEvaluation(address) {
    this.evaluationStart = address;
    this.searchSprite = address >> 2;
    this.searchByte = address & 0x03;
    this.searchFound = this.searchBusy = 0;
  }

  isOnLine(y, scanline, spriteSize) {
    const row = scanline - y;
    return row >= 0 && row < spriteSize;
  }

  /**
   * Where the search goes after the sprite at an address. A search that started between two sprites gets back in step
   * at the first one that is not on the line, judging one that was copied by its last byte.
   */
  nextAddress(address, scanline, spriteSize, copied) {
    const next = address + this.SPRITE_BYTES;
    return copied && this.isOnLine(this.OAM[(address + this.X_BYTE) & 0xFF], scanline, spriteSize) ? next : next & ~0x03;
  }

  /**
   * The byte the search is reading on one of its steps (two PPU dots), which is what $2004 gives the CPU meanwhile.
   *
   * @param step    counted from the start of the search
   */
  evaluationByte(step, scanline, spriteSize) {
    let found = 0;
    let address = this.evaluationStart;
    while (address < this.OAM_BYTES) {
      const y = this.OAM[address];
      if (step-- === 0) {
        return y;
      }
      const onLine = this.isOnLine(y, scanline, spriteSize);
      if (found === this.MAX_SPRITE_COUNT) {
        if (onLine) {
          return y;
        }
        address = (address & ~0x03) + this.SPRITE_BYTES + ((address + 1) & 0x03);    // See stepOverflowSearch()
      } else if (onLine) {
        for (let i = 1; i < this.SPRITE_BYTES; i++) {
          if (step-- === 0) {
            return this.OAM[(address + i) & 0xFF];
          }
        }
        found++;
        address = this.nextAddress(address, scanline, spriteSize, true);
      } else {
        address = this.nextAddress(address, scanline, spriteSize, false);
      }
    }
    return this.OAM[0];     // The search is over
  }

  /**
   * One step (two PPU dots) of the sprite overflow search. A sprite on the line takes four steps to copy, others one.
   * After eight have been found the console has a bug: each time a sprite is not on the line, it also moves on to the
   * next byte within the sprite, so tile numbers, attributes and X coordinates get compared as if they were Y.
   *
   * @param scanline      the current scanline
   * @param spriteSize    8 or 16 pixels
   * @returns {boolean}   true when the overflow flag is to be set
   */
  stepOverflowSearch(scanline, spriteSize) {
    if (this.searchBusy > 0) {
      this.searchBusy--;
      return false;
    }
    if (this.searchSprite >= 64) {
      return false;
    }

    const y = this.OAM[this.searchSprite * this.SPRITE_BYTES + this.searchByte];
    const onLine = this.isOnLine(y, scanline, spriteSize);
    this.searchSprite++;

    if (this.searchFound < this.MAX_SPRITE_COUNT) {
      if (onLine) {
        this.searchFound++;
        this.searchBusy = 3;
      } else {
        this.searchByte = 0;
      }
    } else if (onLine) {
      this.searchSprite = 64;     // The flag stays set, nothing more to look for
      return true;
    } else {
      this.searchByte = (this.searchByte + 1) & 0x03;
    }
    return false;
  }

  getData(index) {
    return this.OAM[index];
  }

  writeData(index, data) {
    // Bits 2-4 of a sprite's attribute byte do not exist
    this.OAM[index] = (index & 0x03) === this.ATTRIBUTES_BYTE ? data & 0xE3 : data;
  }

  decrementCoordinateX(index) {
    this.secondaryOAM[index + this.X_BYTE]--;
  }

  fillSecondaryOAM(value) {
    this.secondaryOAM.fill(value);
  }

  getAddress() {
    return this.address[0];
  }

  setAddress(address) {
    this.address[0] = address;
  }

  incrementAddress() {
    this.address[0]++;
  }

  getSpriteCount() {
    return this.spriteCount;
  }

  clearSpriteCount() {
    this.spriteCount = 0;
  }

  getCoordinateX(index) {
    return this.secondaryOAM[index + this.X_BYTE];
  }

  getTileID(index) {
    return this.secondaryOAM[index + this.TILE_ID_BYTE];
  }

  /**
   * 8x8 Sprite Mode. The control register determines the pattern table. A tile is 8x8 pixels, i.e., 8 pixels on 8 rows.
   * The difference between the current scanline and the sprite's Y coordinate is used to determine the corresponding cell row.
   *
   * @param sprite        the sprite whose tile cell is of interest
   * @param scanline      the current scanline
   * @returns {number}    tile cell ORed with the cell row
   */
  getTileCellAndRow8by8(sprite, scanline) {
    const tileCell = this.getTileID(sprite) << 4;   // Tile ID * 16 (16 bytes per tile)
    let cellRow;
    if (this.isFlippedVertically(sprite)) {
      cellRow = 7 - (scanline - this.getCoordinateY(sprite)); // Which Row in cell? (7 to 0)
    } else {
      cellRow = scanline - this.getCoordinateY(sprite); // Which Row in cell? (0 to 7)
    }

    return tileCell | cellRow;
  }

  /**
   * 8x16 Sprite Mode - The sprite attribute determines the pattern table. A tile is 8x16 pixels, i.e., 8 pixels on 16 rows.
   * Reading Top half, or Bottom Half, Tile of 8x16 Sprite.
   *
   * @param sprite          the 8x16 sprite
   * @param scanline        the current scanline
   * @returns {number}      tile cell ORed with the cell row
   */
  getHalfTileCellAndRow8by16(sprite, scanline) {
    const patternTable = ((this.getTileID(sprite) & 0x01) << 12);
    let tileCell;
    let tileRow;
    const tileTopHalf = (scanline - this.getCoordinateY(sprite)) < 8;   // Truthy if top half of tile, bottom half otherwise

    if (this.isFlippedVertically(sprite)) {
      tileRow = (7 - (scanline - this.getCoordinateY(sprite)) & 0x07);
      tileCell = tileTopHalf ? (((this.getTileID(sprite) & 0xFE) + 1) << 4) : ((this.getTileID(sprite) & 0xFE) << 4);
    } else {
      tileRow = ((scanline - this.getCoordinateY(sprite)) & 0x07);
      tileCell = tileTopHalf ? ((this.getTileID(sprite) & 0xFE) << 4) : (((this.getTileID(sprite) & 0xFE) + 1) << 4);
    }

    return patternTable | tileCell | tileRow;
  }

  getAttributes(index) {
    return this.secondaryOAM[index + this.ATTRIBUTES_BYTE];
  }

  isFlippedVertically(sprite) {
    return this.getAttributes(sprite) & 0x80; // A Sprite that is flipped vertically is upside down
  }

  isFlippedHorizontally(sprite) {
    return this.getAttributes(sprite) & 0x40;
  }

  getCoordinateY(index) {
    return this.secondaryOAM[index];
  }

  /**
   * PPU sprite evaluation is an operation done by the PPU once each scanline. It prepares the set of sprites for the next
   * line: it goes through OAM from where startEvaluation() was given, until the end of OAM, or until 8 sprites have been
   * found that have Y-positions and heights within range of the line. The overflow flag is left to stepOverflowSearch().
   *
   * @param scanline      the current scanline
   * @param spriteSize    8 or 16 pixels
   * @returns {boolean}   true if there is a possible Sprite Zero Hit, false otherwise
   */
  spriteEvaluation(scanline, spriteSize) {
    let spriteZeroHitPossible = false;
    let address = this.evaluationStart;
    while (address < this.OAM_BYTES && this.spriteCount < this.MAX_SPRITE_COUNT) {
      const onLine = this.isOnLine(this.OAM[address], scanline, spriteSize);
      if (onLine) {
        if (address === this.evaluationStart) {     // Is sprite zero?
          spriteZeroHitPossible = true;
        }
        const entry = this.spriteCount * this.SPRITE_BYTES;
        for (let i = 0; i < this.SPRITE_BYTES; i++) {     // Y, tile ID, attributes and X
          this.secondaryOAM[entry + i] = this.OAM[(address + i) & 0xFF];
        }
        this.spriteCount++;
      }
      address = this.nextAddress(address, scanline, spriteSize, onLine);
    }

    return spriteZeroHitPossible;
  }

  /**
   * Retrieve palette information (bit 0 and bit 1 of the attributes byte represent the sprite's palette).
   *
   * @param index   the index of the desired sprite
   * @returns {number}  the palette (4 to 7) of the sprite
   */
  getSpritePalette(index) {
    return (this.secondaryOAM[index + this.ATTRIBUTES_BYTE] & 0x03) + 0x04;
  }

  /**
   * Retrieve the Sprite's priority (bit 5 of the attributes byte).
   *
   * @param index   the index of the desired sprite
   * @returns {number}  1 if sprite is in front of the background; 0 if sprite is behind the background
   */
  getSpritePriority(index) {
    return (this.secondaryOAM[index + this.ATTRIBUTES_BYTE] & 0x20) === 0 ? 1 : 0;
  }

  reset() {
    this.spriteCount = 0;
    this.evaluationStart = 0;
    this.address[0] = 0x00;
    this.OAM = new Uint8Array(0x100);
    this.secondaryOAM = new Uint8Array(0x20);
  }
}


