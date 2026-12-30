import { Mapper, Fetch } from "./mapper.js";
import { LengthCounter } from "../../apu/counter.js";

const EXTENDED_ATTRIBUTES = 1;    // $5104 mode in which each background tile has its own bank and palette

/**
 * Mapper 5 is used by the ExROM boards with Nintendo's MMC5, the most capable of Nintendo's mappers.
 *
 * CPU $5000-$5BFF: Registers, of which $5000-$5015 are for sound and $5200-$5202 for the vertical split screen
 * CPU $5C00-$5FFF: 1 KB of expansion RAM (ExRAM) on the mapper itself
 * CPU $6000-$7FFF: 8 KB switchable PRG RAM bank
 * CPU $8000-$FFFF: PRG ROM or PRG RAM, in banks of 8, 16 or 32 KB
 * PPU $0000-$1FFF: CHR ROM in banks of 1, 2, 4 or 8 KB, with separate banks for 8x16 sprites and the background
 * PPU $2000-$2FFF: Each nametable is the console's memory, the ExRAM, or a single repeated tile
 *
 * The extra sound is made in the audio thread, see Mmc5Audio. Its two length counters are kept here, as $5015 lets the
 * game ask about them, and the audio thread is told which channels they leave on.
 *
 * Example games:
 *
 * Castlevania III: Dracula's Curse
 * Just Breed
 * Laser Invasion
 *
 */
export class MapperFive extends Mapper {
  id = 5;

  programMode = 3;
  programRegister = new Uint8Array(5);      // $5113 - $5117
  ramProtect = new Uint8Array(2);           // $5102 and $5103

  characterMode = 0;
  characterRegister = new Uint16Array(12);  // $5120 - $512B
  characterUpperBits = 0;                   // $5130
  lastWroteBackgroundSet = false;           // Which set of CHR registers $2007 goes through with 8x16 sprites

  extendedRam = new Uint8Array(0x400);
  extendedRamMode = 3;
  extendedByte = 0;                         // The ExRAM byte of the background tile being fetched
  nameTableSources = 0;                     // $5105, two bits for each nametable
  fillTile = 0;
  fillPalette = 0;

  // What the mapper has seen written to the PPU
  tallSprites = false;
  rendering = false;

  // The vertical split screen: one side of the background comes from the ExRAM and scrolls on its own
  splitControl = 0;                         // $5200
  splitScroll = 0;                          // $5201
  splitBank = 0;                            // $5202
  inSplit = false;                          // True while the tile being fetched is on the split side
  splitColumn = 0;
  splitY = 0;

  // The sound channels' length counters. soundChannels, in Mapper, has a bit for each that is above zero
  lengthCounters = [new LengthCounter(), new LengthCounter()];
  soundEnabled = 0;                         // $5015
  soundTicks = 0;
  SOUND_FRAME_TICKS = 3 * 7458;             // PPU dots between clocks of the length counters, about 240 Hz

  irqTarget = 0;
  irqEnabled = false;
  irqPending = false;
  inFrame = false;
  scanlineCounter = 0;

  factors = new Uint8Array(2);              // $5205 and $5206

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  /**
   * Which of the registers $5113-$5117 an address goes through, and the size of the window in 8 KB banks.
   *
   * $5100 mode   $8000-$9FFF  $A000-$BFFF  $C000-$DFFF  $E000-$FFFF
   *      0       <------------------- $5117 ----------------------->
   *      1       <------- $5115 -------->  <------- $5117 -------->
   *      2       <------- $5115 -------->     $5116        $5117
   *      3          $5114        $5115        $5116        $5117
   */
  programWindow(address) {
    if (address < 0x8000) {
      return {register: 0, size: 1};
    }
    const slot = (address - 0x8000) >> 13;
    if (this.programMode === 0) {
      return {register: 4, size: 4};
    }
    if (this.programMode === 1 || (this.programMode === 2 && slot < 2)) {
      return {register: slot < 2 ? 2 : 4, size: 2};
    }
    return {register: slot + 1, size: 1};
  }

  /**
   * Bit 7 of $5114-$5116 selects between ROM and RAM. $5113 is always RAM and $5117 always ROM.
   */
  isRamWindow(register) {
    return register === 0 || (register !== 4 && (this.programRegister[register] & 0x80) === 0);
  }

  programOffset(address, {register, size}) {
    const bank = this.programRegister[register] & 0x7F & ~(size - 1);
    return bank * this.EIGHT_KILOBYTES_BANK + (address & (size * this.EIGHT_KILOBYTES_BANK - 1));
  }

  mapReadByCPU(address) {
    const window = this.programWindow(address);
    return this.isRamWindow(window.register) ? -1 : this.programOffset(address, window);
  }

  mapProgramRAM(address) {
    const window = this.programWindow(address);
    return this.isRamWindow(window.register) ? this.programOffset(address, window) & 0xFFFF : -1;
  }

  handlesProgramRAM() {
    return true;
  }

  isProgramRAMWritable() {
    return this.ramProtect[0] === 2 && this.ramProtect[1] === 1;
  }

  isSoundRegister(address) {
    return address >= 0x5000 && address <= 0x5015;
  }

  writeSoundRegister(address, data) {
    if (address === 0x5000 || address === 0x5004) {
      this.lengthCounters[(address >> 2) & 0x01].setHalt(data & 0x20);
    } else if (address === 0x5003 || address === 0x5007) {
      const channel = (address >> 2) & 0x01;
      if (this.soundEnabled & (1 << channel)) {
        this.lengthCounters[channel].setCounter(data >> 3);
      }
    } else if (address === 0x5015) {
      this.soundEnabled = data & 0x03;
      this.lengthCounters.forEach((counter, i) => {
        if (!(this.soundEnabled & (1 << i))) {
          counter.clear();
        }
      });
    }
    this.updateSoundChannels();
  }

  updateSoundChannels() {
    this.soundChannels = (this.lengthCounters[0].getCounter() > 0 ? 0x01 : 0)
        | (this.lengthCounters[1].getCounter() > 0 ? 0x02 : 0);
  }

  /**
   * Turning channels on and off with $5015 only concerns the length counters, so it is not passed on.
   */
  soundWrite(address, data) {
    if (address !== 0x5015) {
      return super.soundWrite(address, data);
    }
  }

  hasCycleCounter() {
    return true;
  }

  tickCycleCounter() {
    if (++this.soundTicks === this.SOUND_FRAME_TICKS) {
      this.soundTicks = 0;
      this.lengthCounters[0].clock(this.soundEnabled & 0x01);
      this.lengthCounters[1].clock(this.soundEnabled & 0x02);
      this.updateSoundChannels();
    }
  }

  watchesTiles() {
    return true;
  }

  /**
   * The split only works while the ExRAM is used for the background, in modes 0 and 1. $5200 has the number of tiles
   * from the left edge where the screen is divided, and bit 6 tells which side is split off.
   */
  tileStarted(column, line) {
    const threshold = this.splitControl & 0x1F;
    const rightSide = (this.splitControl & 0x40) !== 0;
    this.inSplit = (this.splitControl & 0x80) !== 0 && this.extendedRamMode < 2 && this.rendering
        && (rightSide ? column >= threshold : column < threshold);
    if (this.inSplit) {
      this.splitColumn = column & 0x1F;
      // A scroll of 240 or more starts among the attribute bytes, which are then drawn as tiles
      const y = this.splitScroll + line;
      this.splitY = this.splitScroll < 240 ? y % 240 : y & 0xFF;
    }
  }

  isSplitBackgroundFetch() {
    return this.inSplit && this.fetchKind === Fetch.BACKGROUND;
  }

  /**
   * The tile or attribute byte of the split side, taken from the ExRAM. The PPU picks two bits of an attribute byte by
   * its own scroll position, so the palette is given for all four quadrants.
   */
  readSplitNameTable(offset) {
    if (offset < 0x3C0) {
      return this.extendedRam[(this.splitY >> 3) * 32 + this.splitColumn];
    }
    const attribute = this.extendedRam[0x3C0 + (this.splitY >> 5) * 8 + (this.splitColumn >> 2)];
    const shift = ((this.splitY >> 2) & 0x04) | (this.splitColumn & 0x02);
    return ((attribute >> shift) & 0x03) * 0x55;
  }

  readRegister(address) {
    if (address === 0x5015) {
      return this.soundChannels;
    }
    if (address === 0x5204) {
      const status = (this.irqPending ? 0x80 : 0x00) | (this.inFrame ? 0x40 : 0x00);
      this.irqPending = false;
      return status;
    }
    if (address === 0x5205) {
      return (this.factors[0] * this.factors[1]) & 0xFF;
    }
    if (address === 0x5206) {
      return (this.factors[0] * this.factors[1]) >> 8;
    }
    if (address >= 0x5C00 && this.extendedRamMode >= 2) {
      return this.extendedRam[address & 0x3FF];
    }
  }

  writeRegister(address, data) {
    if (this.isSoundRegister(address)) {
      this.writeSoundRegister(address, data);
    } else if (address >= 0x5C00) {
      // In the nametable modes the RAM can only be filled while the screen is drawn, at other times zero is stored
      if (this.extendedRamMode < 2) {
        this.extendedRam[address & 0x3FF] = this.inFrame ? data : 0;
      } else if (this.extendedRamMode === 2) {
        this.extendedRam[address & 0x3FF] = data;
      }
    } else if (address >= 0x5113 && address <= 0x5117) {
      this.programRegister[address - 0x5113] = data;
    } else if (address >= 0x5120 && address <= 0x512B) {
      this.characterRegister[address - 0x5120] = data | (this.characterUpperBits << 8);
      this.lastWroteBackgroundSet = address >= 0x5128;
    } else {
      switch (address) {
        case 0x5100:
          this.programMode = data & 0x03;
          break;
        case 0x5101:
          this.characterMode = data & 0x03;
          break;
        case 0x5102:
          this.ramProtect[0] = data & 0x03;
          break;
        case 0x5103:
          this.ramProtect[1] = data & 0x03;
          break;
        case 0x5104:
          this.extendedRamMode = data & 0x03;
          break;
        case 0x5105:
          this.nameTableSources = data;
          break;
        case 0x5106:
          this.fillTile = data;
          break;
        case 0x5107:
          this.fillPalette = data & 0x03;
          break;
        case 0x5130:
          this.characterUpperBits = data & 0x03;
          break;
        case 0x5200:
          this.splitControl = data;
          break;
        case 0x5201:
          this.splitScroll = data;
          break;
        case 0x5202:
          this.splitBank = data;
          break;
        case 0x5203:
          this.irqTarget = data;
          break;
        case 0x5204:
          this.irqEnabled = (data & 0x80) !== 0;
          break;
        case 0x5205:
          this.factors[0] = data;
          break;
        case 0x5206:
          this.factors[1] = data;
          break;
      }
    }
  }

  /**
   * Nothing is mapped to $8000-$FFFF for writing apart from PRG RAM, which the cartridge handles.
   */
  mapWriteByCPU(address, data) {

  }

  ppuRegisterWritten(register, data) {
    if (register === 0) {
      this.tallSprites = (data & 0x20) !== 0;
    } else if (register === 1) {
      this.rendering = (data & 0x18) !== 0;
      if (!this.rendering) {
        this.inFrame = false;
      }
    }
  }

  isExtendedBackgroundFetch() {
    return this.fetchKind === Fetch.BACKGROUND && this.rendering && this.extendedRamMode === EXTENDED_ATTRIBUTES;
  }

  mapReadByPPU(address) {
    if (this.isSplitBackgroundFetch()) {
      // The row within the tile follows the split's own scroll, not the PPU's
      return this.splitBank * this.FOUR_KILOBYTES_BANK + (address & 0x0FF8) + (this.splitY & 0x07);
    }

    if (this.isExtendedBackgroundFetch()) {
      const bank = (this.extendedByte & 0x3F) | (this.characterUpperBits << 6);
      return bank * this.FOUR_KILOBYTES_BANK + (address & 0x0FFF);
    }

    // With 8x8 sprites only $5120-$5127 are used, $5128-$512B come into play with 8x16 sprites
    let backgroundSet = false;
    if (this.tallSprites) {
      backgroundSet = this.fetchKind === Fetch.DATA || !this.rendering
        ? this.lastWroteBackgroundSet
        : this.fetchKind === Fetch.BACKGROUND;
    }

    const size = this.EIGHT_KILOBYTES_BANK >> this.characterMode;
    let register;
    if (backgroundSet) {
      // Four registers that cover 4 KB, repeated in both pattern tables
      if (this.characterMode < 2) {
        register = 11;
      } else {
        register = this.characterMode === 2 ? 9 + 2 * ((address >> 11) & 1) : 8 + ((address >> 10) & 3);
      }
    } else {
      // The last register of each window is the one in use
      register = (Math.floor(address / size) + 1) * (8 >> this.characterMode) - 1;
    }
    return this.characterRegister[register] * size + (address & (size - 1));
  }

  mapCharacterRAM(address) {
    return this.mapReadByPPU(address);
  }

  handlesNameTables() {
    return true;
  }

  nameTableSource(address) {
    return (this.nameTableSources >> ((address >> 10) * 2)) & 0x03;
  }

  readNameTable(address, nameTables) {
    const offset = address & 0x3FF;
    if (this.isSplitBackgroundFetch()) {
      return this.readSplitNameTable(offset);
    }
    if (this.isExtendedBackgroundFetch()) {
      if (offset < 0x3C0) {
        this.extendedByte = this.extendedRam[offset];
      } else {
        return (this.extendedByte >> 6) * 0x55;     // The tile's palette, the same in all four quadrants
      }
    }

    switch (this.nameTableSource(address)) {
      case 0:
        return nameTables.nameTable1.read(offset);
      case 1:
        return nameTables.nameTable2.read(offset);
      case 2:
        return this.extendedRamMode < 2 ? this.extendedRam[offset] : 0x00;
      default:
        return offset < 0x3C0 ? this.fillTile : this.fillPalette * 0x55;
    }
  }

  writeNameTable(address, data, nameTables) {
    const offset = address & 0x3FF;
    switch (this.nameTableSource(address)) {
      case 0:
        nameTables.nameTable1.write(offset, data);
        break;
      case 1:
        nameTables.nameTable2.write(offset, data);
        break;
      case 2:
        if (this.extendedRamMode < 2) {
          this.extendedRam[offset] = data;
        }
        break;
    }
  }

  /**
   * The MMC5 counts the lines that are drawn by watching what the PPU fetches, and raises its IRQ on the chosen one.
   *
   * @param drawing     true at the start of a visible line with rendering enabled
   */
  detectScanline(drawing) {
    if (!drawing) {
      this.inFrame = false;
    } else if (!this.inFrame) {
      this.inFrame = true;
      this.scanlineCounter = 0;
      this.irqPending = false;
    } else if (++this.scanlineCounter === this.irqTarget) {
      this.irqPending = true;       // A target of 0 never matches, as the counter starts there
    }
  }

  irqState() {
    return this.irqPending && this.irqEnabled;
  }

  reset() {
    this.programMode = 3;
    this.programRegister.fill(0);
    this.programRegister[4] = 0xFF;       // The last bank, which holds the reset vector
    this.ramProtect.fill(0);
    this.characterMode = 0;
    this.characterRegister.fill(0);
    this.characterUpperBits = 0;
    this.lastWroteBackgroundSet = false;
    this.extendedRam.fill(0);
    this.extendedRamMode = 3;
    this.extendedByte = 0;
    this.nameTableSources = 0;
    this.fillTile = this.fillPalette = 0;
    this.tallSprites = this.rendering = false;
    this.splitControl = this.splitScroll = this.splitBank = 0;
    this.inSplit = false;
    this.splitColumn = this.splitY = 0;
    this.lengthCounters.forEach(counter => counter.reset());
    this.soundEnabled = 0;
    this.soundTicks = 0;
    this.soundChannels = 0;
    this.irqTarget = 0;
    this.irqEnabled = this.irqPending = this.inFrame = false;
    this.scanlineCounter = 0;
    this.factors.fill(0xFF);
  }
}
