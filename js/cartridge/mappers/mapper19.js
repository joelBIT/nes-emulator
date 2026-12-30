import { Mapper } from "./mapper.js";

const CHIP_RAM = 0x2000;      // Where the chip's 128 bytes are kept, above the PRG RAM, so that they are saved with it

/**
 * Mapper 19 is used by the boards with the Namco 129 and Namco 163.
 *
 * CPU $4800-$4FFF: The chip's own 128 bytes of RAM, which holds the sound registers and waveforms
 * CPU $5000-$5FFF: IRQ counter
 * CPU $6000-$7FFF: 8 KB PRG RAM, write protected in 2 KB parts
 * CPU $8000-$DFFF: Three 8 KB switchable PRG ROM banks
 * CPU $E000-$FFFF: 8 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$1FFF: Eight 1 KB banks, of CHR ROM or of the console's nametable memory
 * PPU $2000-$2FFF: Each nametable is the console's memory or 1 KB of CHR ROM
 *
 * The sound is made in the audio thread, see Namco163Audio. That thread does not report back, so reading a channel's
 * phase gives the value last written.
 *
 * Example games:
 *
 * Megami Tensei II
 * Sangokushi II
 * Rolling Thunder
 *
 */
export class MapperNineteen extends Mapper {
  id = 19;
  characterROM;
  memory;                                   // PRG RAM followed by the chip's RAM
  submapper;

  programBank = new Uint8Array(3);
  characterBank = new Uint8Array(8);
  nameTableBank = new Uint8Array(4);
  lowFromNameTables = true;                 // Whether banks $E0 - $FF mean the console's memory at PPU $0000-$0FFF
  highFromNameTables = true;                // and at $1000-$1FFF
  programRamProtect = 0;                    // $F800: bits 4-7 have to be $4, bits 0-3 protect one part each

  ramAddress = 0;                           // In the chip's RAM
  autoIncrement = false;
  soundWritten;                             // The last write to the chip's RAM, to be passed to the audio thread

  irqCounter = 0;
  irqEnabled = false;
  irqPending = false;
  ticks = 0;

  constructor(programBanks, characterBanks, characterROM, memory, submapper = 0) {
    super(programBanks, characterBanks);
    this.characterROM = characterROM;
    this.memory = memory;
    this.submapper = submapper;
  }

  getId() {
    return this.id;
  }

  mapReadByCPU(address) {
    if (address < 0x8000) {
      return -1;
    }
    const slot = (address - 0x8000) >> 13;
    const bank = slot < 3 ? this.programBank[slot] : this.programBanks * 2 - 1;
    return bank * this.EIGHT_KILOBYTES_BANK + (address & 0x1FFF);
  }

  mapProgramRAM(address) {
    return address >= 0x6000 && address <= 0x7FFF ? address & 0x1FFF : -1;
  }

  isProgramRAMWritable(address) {
    return (this.programRamProtect & 0xF0) === 0x40 && (this.programRamProtect & (1 << ((address >> 11) & 0x03))) === 0;
  }

  /**
   * Gives the chip RAM address to use, and moves on to the next one if asked to. It stops at the end.
   */
  nextRamAddress() {
    const address = this.ramAddress;
    if (this.autoIncrement && address < 0x7F) {
      this.ramAddress++;
    }
    return address;
  }

  readRegister(address) {
    if (address >= 0x4800 && address <= 0x4FFF) {
      return this.memory.read(CHIP_RAM + this.nextRamAddress());
    }
    if (address >= 0x5000 && address <= 0x57FF) {
      return this.irqCounter & 0xFF;
    }
    if (address >= 0x5800 && address <= 0x5FFF) {
      return this.irqCounter >> 8;
    }
  }

  /**
   * $4800: data port of the chip's RAM
   * $5000: low byte of the IRQ counter
   * $5800: bits 0-6 are the high bits of the counter, bit 7 lets it run
   */
  writeRegister(address, data) {
    if (address >= 0x4800 && address <= 0x4FFF) {
      const ramAddress = this.nextRamAddress();
      this.memory.write(CHIP_RAM + ramAddress, data);
      this.soundWritten = {address: 0x4800 + ramAddress, data: data};
    } else if (address >= 0x5000 && address <= 0x57FF) {
      this.irqCounter = (this.irqCounter & 0x7F00) | data;
      this.irqPending = false;
    } else if (address >= 0x5800 && address <= 0x5FFF) {
      this.irqCounter = (this.irqCounter & 0x00FF) | ((data & 0x7F) << 8);
      this.irqEnabled = (data & 0x80) !== 0;
      this.irqPending = false;
    }
  }

  /**
   * Each register takes up $800 addresses.
   *
   * $8000-$BFFF: the eight 1 KB banks of the pattern tables
   * $C000-$DFFF: the four nametables
   * $E000: bits 0-5 select the PRG ROM bank at $8000, bit 6 halts the sound
   * $E800: bits 0-5 select the bank at $A000, bits 6 and 7 give the pattern tables CHR ROM in place of nametable memory
   * $F000: bits 0-5 select the bank at $C000
   * $F800: PRG RAM write protection, and the address of the chip's RAM with auto increment in bit 7
   */
  mapWriteByCPU(address, data) {
    if (address < 0x8000) {
      return;
    }
    const register = (address - 0x8000) >> 11;
    if (register < 8) {
      this.characterBank[register] = data;
    } else if (register < 12) {
      this.nameTableBank[register - 8] = data;
    } else if (register === 12) {
      this.programBank[0] = data & 0x3F;
    } else if (register === 13) {
      this.programBank[1] = data & 0x3F;
      this.lowFromNameTables = (data & 0x40) === 0;
      this.highFromNameTables = (data & 0x80) === 0;
    } else if (register === 14) {
      this.programBank[2] = data & 0x3F;
    } else {
      this.programRamProtect = data;
      this.ramAddress = data & 0x7F;
      this.autoIncrement = (data & 0x80) !== 0;
    }
  }

  /**
   * Submappers 1 and 2 are the boards without the sound wired up. The others differ in how loud it is, which the audio
   * thread is told along with each byte.
   */
  soundWrite(address, data) {
    if (this.submapper === 1 || this.submapper === 2) {
      return;
    }
    if (address >= 0x4800 && address <= 0x4FFF) {
      return {address: this.soundWritten.address, data: (this.submapper << 8) | data};
    }
    if (address >= 0xE000 && address <= 0xE7FF) {
      return {address: 0xE000, data: data & 0x40};
    }
  }

  mapReadByPPU(address) {
    return this.characterBank[address >> 10] * this.ONE_KILOBYTE_BANK + (address & 0x03FF);
  }

  mapCharacterRAM(address) {
    return this.mapReadByPPU(address);
  }

  usesNameTablesForPatterns() {
    return true;
  }

  /**
   * @returns the console's nametable that is at a pattern table address, undefined if the cartridge's memory is there
   */
  nameTableAt(address, nameTables) {
    const bank = this.characterBank[address >> 10];
    if (bank >= 0xE0 && (address < 0x1000 ? this.lowFromNameTables : this.highFromNameTables)) {
      return bank & 0x01 ? nameTables.nameTable2 : nameTables.nameTable1;
    }
  }

  handlesNameTables() {
    return true;
  }

  readNameTable(address, nameTables) {
    const bank = this.nameTableBank[address >> 10];
    if (bank >= 0xE0 || !this.hasCharacterBanks()) {
      return (bank & 0x01 ? nameTables.nameTable2 : nameTables.nameTable1).read(address & 0x03FF);
    }
    return this.characterROM.read(bank * this.ONE_KILOBYTE_BANK + (address & 0x03FF));
  }

  writeNameTable(address, data, nameTables) {
    const bank = this.nameTableBank[address >> 10];
    if (bank >= 0xE0 || !this.hasCharacterBanks()) {
      (bank & 0x01 ? nameTables.nameTable2 : nameTables.nameTable1).write(address & 0x03FF, data);
    }
  }

  hasCycleCounter() {
    return true;
  }

  /**
   * The counter goes up once every CPU cycle, and stops with an IRQ when it reaches $7FFF.
   */
  tickCycleCounter() {
    if (++this.ticks < 3) {
      return;
    }
    this.ticks = 0;
    if (this.irqEnabled && this.irqCounter < 0x7FFF && ++this.irqCounter === 0x7FFF) {
      this.irqPending = true;
    }
  }

  irqState() {
    return this.irqPending;
  }

  reset() {
    this.programBank.set([0, 1, 2]);
    this.characterBank.set([0, 1, 2, 3, 4, 5, 6, 7]);
    this.nameTableBank.set([0xE0, 0xE1, 0xE0, 0xE1]);
    this.lowFromNameTables = this.highFromNameTables = true;
    this.programRamProtect = 0;
    this.ramAddress = 0;
    this.autoIncrement = false;
    this.soundWritten = undefined;
    this.irqCounter = 0;
    this.irqEnabled = this.irqPending = false;
    this.ticks = 0;
  }
}
