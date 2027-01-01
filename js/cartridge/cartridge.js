import { Region } from "../region.js";
import { Mirror } from "../mirror.js";
import { FormatHeader } from "./header.js";
import { MapperZero } from "./mappers/mapper0.js";
import { MapperOne } from "./mappers/mapper1.js";
import { MapperTwo } from "./mappers/mapper2.js";
import { MapperThree } from "./mappers/mapper3.js";
import { MapperNineteen } from "./mappers/mapper19.js";
import { MapperThirteen } from "./mappers/mapper13.js";
import { MapperThirtyThree } from "./mappers/mapper33.js";
import { MapperFortyEight } from "./mappers/mapper48.js";
import { MapperFiveHundredFiftyTwo } from "./mappers/mapper552.js";
import { MapperFortySeven } from "./mappers/mapper47.js";
import { MapperThirtySeven } from "./mappers/mapper37.js";
import { MapperOneHundredEighteen } from "./mappers/mapper118.js";
import { MapperOneHundredNineteen } from "./mappers/mapper119.js";
import { MapperSeventyFour } from "./mappers/mapper74.js";
import { MapperSeventySix } from "./mappers/mapper76.js";
import { MapperSixtySix } from "./mappers/mapper66.js";
import { MapperFour } from "./mappers/mapper4.js";
import { MapperFive } from "./mappers/mapper5.js";
import { MapperSeven } from "./mappers/mapper7.js";
import { CharacterROM } from "./memory/characterROM.js";
import { ProgramROM } from "./memory/programROM.js";
import { ProgramRAM } from "./memory/ProgramRAM.js";
import { CharacterRAM } from "./memory/characterRAM.js";
import { MapperSixtyNine } from "./mappers/mapper69.js";
import { MapperNine } from "./mappers/mapper9.js";
import { MapperTen } from "./mappers/mapper10.js";
import { MapperEleven } from "./mappers/mapper11.js";
import { MapperThirtyFour } from "./mappers/mapper34.js";
import { MapperSeventyOne } from "./mappers/mapper71.js";
import { MapperSeventyNine } from "./mappers/mapper79.js";
import { MapperEighty } from "./mappers/mapper80.js";
import { MapperEightyTwo } from "./mappers/mapper82.js";
import { MapperEightySeven } from "./mappers/mapper87.js";
import { MapperOneHundredForty } from "./mappers/mapper140.js";
import { MapperOneHundredEighty } from "./mappers/mapper180.js";
import { MapperOneHundredEightyFive } from "./mappers/mapper185.js";
import { MapperTwoHundredSix } from "./mappers/mapper206.js";
import { MapperTwoHundredSeven } from "./mappers/mapper207.js";
import { MapperTwoHundredTen } from "./mappers/mapper210.js";
import { MapperTwoHundredTwentyFive } from "./mappers/mapper225.js";
import { MapperTwoHundredTwentySix } from "./mappers/mapper226.js";
import { MapperTwoHundredTwentyEight } from "./mappers/mapper228.js";
import { MapperTwoHundredThirtyTwo } from "./mappers/mapper232.js";
import { MapperSixtyEight } from "./mappers/mapper68.js";
import { MapperSixteen } from "./mappers/mapper16.js";
import { MapperEighteen } from "./mappers/mapper18.js";
import { MapperTwentyOne } from "./mappers/mapper21.js";
import { MapperTwentyTwo } from "./mappers/mapper22.js";
import { MapperTwentyThree } from "./mappers/mapper23.js";
import { MapperTwentyFour } from "./mappers/mapper24.js";
import { MapperTwentyFive } from "./mappers/mapper25.js";
import { MapperTwentySix } from "./mappers/mapper26.js";
import { MapperThirty } from "./mappers/mapper30.js";
import { MapperThirtyOne } from "./mappers/mapper31.js";
import { MapperThirtyTwo } from "./mappers/mapper32.js";
import { MapperSixtyFour } from "./mappers/mapper64.js";
import { MapperSixtyFive } from "./mappers/mapper65.js";
import { MapperSixtySeven } from "./mappers/mapper67.js";
import { MapperSeventy } from "./mappers/mapper70.js";
import { MapperSeventyTwo } from "./mappers/mapper72.js";
import { MapperSeventyThree } from "./mappers/mapper73.js";
import { MapperSeventyFive } from "./mappers/mapper75.js";
import { MapperSeventySeven } from "./mappers/mapper77.js";
import { MapperSeventyEight } from "./mappers/mapper78.js";
import { MapperEightyFive } from "./mappers/mapper85.js";
import { MapperEightySix } from "./mappers/mapper86.js";
import { MapperEightyEight } from "./mappers/mapper88.js";
import { MapperEightyNine } from "./mappers/mapper89.js";
import { MapperNinetyTwo } from "./mappers/mapper92.js";
import { MapperNinetyThree } from "./mappers/mapper93.js";
import { MapperNinetyFour } from "./mappers/mapper94.js";
import { MapperNinetyFive } from "./mappers/mapper95.js";
import { MapperNinetySeven } from "./mappers/mapper97.js";
import { MapperOneHundredOne } from "./mappers/mapper101.js";
import { MapperOneHundredFive } from "./mappers/mapper105.js";
import { MapperOneHundredFiftyOne } from "./mappers/mapper151.js";
import { MapperOneHundredFiftyTwo } from "./mappers/mapper152.js";
import { MapperOneHundredFiftyThree } from "./mappers/mapper153.js";
import { MapperOneHundredFiftyFour } from "./mappers/mapper154.js";
import { MapperOneHundredFiftyFive } from "./mappers/mapper155.js";
import { MapperOneHundredFiftyEight } from "./mappers/mapper158.js";
import { MapperOneHundredFiftyNine } from "./mappers/mapper159.js";
import { MapperOneHundredEightyFour } from "./mappers/mapper184.js";
import { MapperOneHundredSeventyTwo } from "./mappers/mapper172.js";
import { MapperOneHundredFortyEight } from "./mappers/mapper148.js";
import { MapperOneHundredThirteen } from "./mappers/mapper113.js";
import { MapperTwoHundredFortySix } from "./mappers/mapper246.js";
import { MapperNinetySix } from "./mappers/mapper96.js";

/**
 * A Cartridge contains game code and data, i.e., Program Rom, Mapper and an 8-kilobyte Pattern table. An NES cartridge
 * has at least two memory chips on it: PRG (connected to the CPU) and CHR (connected to the PPU). There is always at
 * least one PRG ROM, and there may be an additional PRG RAM to hold data. A Cartridge is connected to both buses (CPU
 * bus and PPU bus), though, only one Bus is used for both the CPU and PPU in this emulator.
 *
 */
export class Cartridge {
  header;
  EIGHT_KILOBYTES = 8192;
  SIXTEEN_KILOBYTES = 16384;
  HEADER_BYTES = 16;
  TRAINER_BYTES = 512;

  programROM;
  characterROM;
  programRAM = new ProgramRAM();
  trainer;                // 512 bytes of code that a few dumps carry, undefined for the rest
  characterRAM = new CharacterRAM();
  mapper;

  mirror = Mirror.HORIZONTAL;
  hasBattery = false;     // True if the program RAM keeps its contents when the console is off
  region = Region.NTSC;   // The kind of console the game is made for

  constructor(cartridge) {
    this.header = new FormatHeader(cartridge.subarray(0, this.HEADER_BYTES));
    if (!this.header.isINES()) {
      throw 'Not an iNES Rom';
    }
    let index = this.HEADER_BYTES;

    if (this.header.hasTrainer()) {
      this.trainer = cartridge.slice(index, index + this.TRAINER_BYTES);
      index += this.TRAINER_BYTES;
    }

    // More data than the header announces is let through, some dumps have extra bytes at the end
    const programSize = this.header.getProgramSize();
    const characterSize = this.header.getCharacterSize();
    if (programSize === 0 || cartridge.length < index + programSize + characterSize) {
      throw 'The ROM file is incomplete or damaged';
    }
    // The mappers switch whole banks, which the exponent form of a NES 2.0 size does not have to add up to
    if (programSize % this.SIXTEEN_KILOBYTES !== 0 || characterSize % this.EIGHT_KILOBYTES !== 0) {
      throw 'The ROM size is not supported';
    }

    this.mirror = this.header.getMirrorMode();
    this.hasBattery = this.header.hasBattery();
    this.region = this.header.isPAL() ? Region.PAL : Region.NTSC;

    index += this.setProgramROM(cartridge, index);
    this.setCharacterROM(cartridge, index);

    this.setMapper();
    this.sizeRAM();
    this.loadTrainer();       // After the mapper, which decides how much program RAM there is
  }

  /**
   * Gives the board more RAM than it usually has, if a NES 2.0 header asks for it. It is never given less, as not every
   * header can be trusted to tell all of it. The memory sizes are powers of two, so two chips that do not add up to one
   * are rounded up.
   */
  sizeRAM() {
    // On these the memory holds a serial EEPROM, whose size the board decides
    const usesEeprom = [16, 159].includes(this.header.getMapperID());
    for (const [memory, bytes] of [[this.programRAM, usesEeprom ? undefined : this.header.getProgramRamBytes()],
      [this.characterRAM, this.header.getCharacterRamBytes()]]) {
      if (bytes > memory.data.length) {
        memory.data = new Uint8Array(2 ** Math.ceil(Math.log2(bytes)));   // In place, as some mappers hold the memory
      }
    }
    this.mapper.programRamBytes = this.programRAM.data.length;
    this.mapper.characterRamBytes = this.characterRAM.data.length;
  }

  /**
   * Puts the trainer, if there is one, at $7000-$71FF in the program RAM. Needs doing again if the whole RAM is
   * replaced, as when a saved game is restored.
   */
  loadTrainer() {
    if (this.trainer && this.programRAM.data.length >= 0x2000) {
      this.programRAM.data.set(this.trainer, 0x1000);     // $7000 within the first 8 KB bank
    }
  }

  /**
   * A read performed by the CPU. Data is either read from the Program RAM or mapped (in a mapper) to an address
   * suitable for the program ROM.
   *
   * @param address       the address to be mapped, if possible
   * @returns {number}    the data read from the given address in program memory
   */
  readByCPU(address) {
    if (address < 0x6000) {
      return this.mapper.readRegister(address);
    }
    const ramOffset = this.mapper.mapProgramRAM(address);
    if (ramOffset >= 0) {
      return this.programRAM.read(ramOffset);
    }
    if (address >= 0x6000 && address <= 0x7FFF) {
      if (!this.mapper.handlesProgramRAM()) {
        return this.programRAM.read(address & 0x1FFF);
      }
      const value = this.mapper.readInProgramRAMArea(address);
      if (value !== undefined) {
        return value;
      }
    }
    return this.programROM.read(this.mapper.mapReadByCPU(address));
  }

  /**
   * A write performed by the CPU. Data is either written to the Program RAM or mapped (in a mapper) to an address
   * suitable for the program ROM.
   *
   * @param address         the address to be mapped, if possible
   * @param data            data to be written, or used to switch banks and other settings
   */
  writeByCPU(address, data, followsWrite = false) {
    if (address < 0x6000) {
      this.mapper.writeRegister(address, data);
      return;
    }
    const ramOffset = this.mapper.mapProgramRAM(address);
    if (ramOffset >= 0) {
      if (this.mapper.isProgramRAMWritable(address)) {
        this.programRAM.write(ramOffset, data);
      }
      return;
    }
    if (address >= 0x6000 && address <= 0x7FFF) {
      if (!this.mapper.handlesProgramRAM()) {
        this.programRAM.write(address & 0x1FFF, data);
        this.mapper.programRAMWritten(address, data);
        return;
      }
    }
    this.mapper.mapWriteByCPU(address, data, followsWrite);
  }

  /**
   * A read made by the PPU. If a loaded game has Character memory the address is mapped by the mapper to the desired
   * place in the Character read-only memory. Otherwise, the CharacterRAM is read from.
   *
   * @param address       the address in Character memory
   * @returns {number}    the data read from the given address
   */
  readByPPU(address) {
    if (!this.mapper.isCharacterRAM(address)) {
      // Nothing is read while a mapper has the memory turned off, and the data lines then stay high
      return this.characterROM.read(this.mapper.mapReadByPPU(address)) ?? 0xFF;
    }

    return this.characterRAM.read(this.mapper.mapCharacterRAM(address));
  }

  /**
   * A write made by the PPU. If a loaded game has no Character memory the CharacterRAM is used instead for reading
   * and writing.
   *
   * @param address     the target address for the data
   * @param data        the data to be written to the given address
   */
  writeByPPU(address, data) {
    if (this.mapper.isCharacterRAM(address)) {
      this.characterRAM.write(this.mapper.mapCharacterRAM(address), data);
    }
  }

  /**
   * A nametable read made by the PPU on a cartridge that currently provides the nametables from its CHR ROM.
   *
   * @param address       the address within the four nametables, 0x000 - 0xFFF
   * @returns {number}    the data read from CHR ROM
   */
  readNameTableByPPU(address) {
    return this.characterROM.read(this.mapper.mapNameTableByPPU(address));
  }

  getMirror() {
    if (Object.is(Mirror.FOUR_SCREEN, this.mirror)) {
      return this.mirror;       // Wired on the board, the mapper's mirroring setting has no effect
    }
    if (Object.is(Mirror.HARDWARE, this.mapper.mirror())) {
      return this.mirror;
    }
    return this.mapper.mirror();
  }

  getMapper() {
    return this.mapper;
  }

  irqState() {
    return this.mapper.irqState();
  }

  setProgramROM(cartridge, index) {
    const programMemoryLength = this.header.getProgramSize();
    this.programBanks = programMemoryLength / this.SIXTEEN_KILOBYTES;
    this.programROM = new ProgramROM(cartridge.subarray(index, index + programMemoryLength));
    return programMemoryLength;
  }

  setCharacterROM(cartridge, index) {
    const characterMemoryLength = this.header.getCharacterSize();
    this.characterBanks = characterMemoryLength / this.EIGHT_KILOBYTES;
    if (this.characterBanks !== 0) {
      this.characterROM = new CharacterROM(cartridge.subarray(index, index + characterMemoryLength));
    } else {
      this.characterROM = new CharacterROM();
    }
  }

  setMapper() {
    switch (this.header.getMapperID()) {
      case 0:
        this.mapper = new MapperZero(this.programBanks, this.characterBanks);
        break;
      case 1:
        this.mapper = new MapperOne(this.programBanks, this.characterBanks);
        if (this.characterBanks === 0) {
          this.programRAM = new ProgramRAM(0x8000);     // Boards with CHR RAM have up to 32 KB
        }
        break;
      case 2:
        this.mapper = new MapperTwo(this.programBanks, this.characterBanks);
        break;
      case 3:
        this.mapper = new MapperThree(this.programBanks, this.characterBanks);
        break;
      case 4:
        this.mapper = new MapperFour(this.programBanks, this.characterBanks);
        break;
      case 5:
        this.mapper = new MapperFive(this.programBanks, this.characterBanks);
        this.programRAM = new ProgramRAM(0x10000);      // The header does not tell, this is the most a board has
        break;
      case 7:
        this.mapper = new MapperSeven(this.programBanks, this.characterBanks);
        break;
      case 9:
        this.mapper = new MapperNine(this.programBanks, this.characterBanks);
        break;
      case 10:
        this.mapper = new MapperTen(this.programBanks, this.characterBanks);
        break;
      case 11:
        this.mapper = new MapperEleven(this.programBanks, this.characterBanks);
        break;
      case 33:
        this.mapper = new MapperThirtyThree(this.programBanks, this.characterBanks);
        break;
      case 34:
        this.mapper = new MapperThirtyFour(this.programBanks, this.characterBanks, this.isNINA());
        break;
      case 13:
        this.mapper = new MapperThirteen(this.programBanks, this.characterBanks);
        this.characterRAM = new CharacterRAM(0x4000);       // Four banks of 4 KB
        break;
      case 19:
        this.programRAM = new ProgramRAM(0x4000);       // 8 KB of PRG RAM, and room for the chip's own RAM
        this.mapper = new MapperNineteen(this.programBanks, this.characterBanks, this.characterROM, this.programRAM,
            this.header.getSubmapperID());
        break;
      case 37:
        this.mapper = new MapperThirtySeven(this.programBanks, this.characterBanks);
        break;
      case 47:
        this.mapper = new MapperFortySeven(this.programBanks, this.characterBanks);
        break;
      case 48:
        this.mapper = new MapperFortyEight(this.programBanks, this.characterBanks);
        break;
      case 66:
        this.mapper = new MapperSixtySix(this.programBanks, this.characterBanks);
        break;
      case 68:
        this.mapper = new MapperSixtyEight(this.programBanks, this.characterBanks);
        break;
      case 69:
        this.mapper = new MapperSixtyNine(this.programBanks, this.characterBanks);
        break;
      case 71:
        this.mapper = new MapperSeventyOne(this.programBanks, this.characterBanks);
        break;
      case 74:
        this.mapper = new MapperSeventyFour(this.programBanks, this.characterBanks);
        break;
      case 76:
        this.mapper = new MapperSeventySix(this.programBanks, this.characterBanks);
        break;
      case 79:
        this.mapper = new MapperSeventyNine(this.programBanks, this.characterBanks);
        break;
      case 80:
        this.mapper = new MapperEighty(this.programBanks, this.characterBanks);
        break;
      case 82:
        this.mapper = new MapperEightyTwo(this.programBanks, this.characterBanks);
        break;
      case 87:
        this.mapper = new MapperEightySeven(this.programBanks, this.characterBanks);
        break;
      case 113:
        this.mapper = new MapperOneHundredThirteen(this.programBanks, this.characterBanks);
        break;
      case 118:
        this.mapper = new MapperOneHundredEighteen(this.programBanks, this.characterBanks);
        break;
      case 119:
        this.mapper = new MapperOneHundredNineteen(this.programBanks, this.characterBanks);
        break;
      case 140:
        this.mapper = new MapperOneHundredForty(this.programBanks, this.characterBanks);
        break;
      case 180:
        this.mapper = new MapperOneHundredEighty(this.programBanks, this.characterBanks);
        break;
      case 185:
        this.mapper = new MapperOneHundredEightyFive(this.programBanks, this.characterBanks, this.header.getSubmapperID());
        break;
      case 206:
        this.mapper = new MapperTwoHundredSix(this.programBanks, this.characterBanks, this.header.getSubmapperID());
        break;
      case 207:
        this.mapper = new MapperTwoHundredSeven(this.programBanks, this.characterBanks);
        break;
      case 210:
        this.mapper = new MapperTwoHundredTen(this.programBanks, this.characterBanks, this.isNamco175(),
            this.header.getProgramRamBytes());
        break;
      case 225:
        this.mapper = new MapperTwoHundredTwentyFive(this.programBanks, this.characterBanks);
        break;
      case 226:
        this.mapper = new MapperTwoHundredTwentySix(this.programBanks, this.characterBanks);
        break;
      case 228:
        this.mapper = new MapperTwoHundredTwentyEight(this.programBanks, this.characterBanks);
        break;
      case 232:
        this.mapper = new MapperTwoHundredThirtyTwo(this.programBanks, this.characterBanks, this.header.getSubmapperID());
        break;
      case 246:
        this.mapper = new MapperTwoHundredFortySix(this.programBanks, this.characterBanks);
        break;
      case 552:
        this.mapper = new MapperFiveHundredFiftyTwo(this.programBanks, this.characterBanks);
        break;
      case 16:
        if (this.header.getSubmapperID() !== 4) {
          this.programRAM = new ProgramRAM(256);        // A serial EEPROM, saved as battery backed RAM is
        }
        this.mapper = new MapperSixteen(this.programBanks, this.characterBanks, this.header.getSubmapperID(),
            this.programRAM);
        break;
      case 18:
        this.mapper = new MapperEighteen(this.programBanks, this.characterBanks);
        break;
      case 21:
        this.mapper = new MapperTwentyOne(this.programBanks, this.characterBanks, this.header.getSubmapperID());
        break;
      case 22:
        this.mapper = new MapperTwentyTwo(this.programBanks, this.characterBanks);
        break;
      case 23:
        this.mapper = new MapperTwentyThree(this.programBanks, this.characterBanks, this.header.getSubmapperID());
        break;
      case 24:
        this.mapper = new MapperTwentyFour(this.programBanks, this.characterBanks);
        break;
      case 25:
        this.mapper = new MapperTwentyFive(this.programBanks, this.characterBanks, this.header.getSubmapperID());
        break;
      case 26:
        this.mapper = new MapperTwentySix(this.programBanks, this.characterBanks);
        break;
      case 30:
        this.setMapperThirty();
        break;
      case 31:
        this.mapper = new MapperThirtyOne(this.programBanks, this.characterBanks);
        break;
      case 32:
        this.mapper = new MapperThirtyTwo(this.programBanks, this.characterBanks, this.header.getSubmapperID());
        break;
      case 64:
        this.mapper = new MapperSixtyFour(this.programBanks, this.characterBanks);
        break;
      case 65:
        this.mapper = new MapperSixtyFive(this.programBanks, this.characterBanks);
        break;
      case 67:
        this.mapper = new MapperSixtySeven(this.programBanks, this.characterBanks);
        break;
      case 70:
        this.mapper = new MapperSeventy(this.programBanks, this.characterBanks);
        break;
      case 72:
        this.mapper = new MapperSeventyTwo(this.programBanks, this.characterBanks);
        break;
      case 73:
        this.mapper = new MapperSeventyThree(this.programBanks, this.characterBanks);
        break;
      case 75:
        this.mapper = new MapperSeventyFive(this.programBanks, this.characterBanks);
        break;
      case 77:
        this.mapper = new MapperSeventySeven(this.programBanks, this.characterBanks);
        break;
      case 78:
        // Dumps without a submapper mark Holy Diver with the bit for another nametable layout
        this.mapper = new MapperSeventyEight(this.programBanks, this.characterBanks, this.header.getSubmapperID() === 3
            || (this.header.getSubmapperID() !== 1 && this.header.hasAlternativeNametableLayout() !== 0));
        this.mirror = Mirror.HORIZONTAL;                // The board is not four screen, whatever that bit says
        break;
      case 85:
        this.mapper = new MapperEightyFive(this.programBanks, this.characterBanks);
        break;
      case 86:
        this.mapper = new MapperEightySix(this.programBanks, this.characterBanks);
        break;
      case 88:
        this.mapper = new MapperEightyEight(this.programBanks, this.characterBanks);
        break;
      case 89:
        this.mapper = new MapperEightyNine(this.programBanks, this.characterBanks);
        break;
      case 92:
        this.mapper = new MapperNinetyTwo(this.programBanks, this.characterBanks);
        break;
      case 93:
        this.mapper = new MapperNinetyThree(this.programBanks, this.characterBanks);
        break;
      case 94:
        this.mapper = new MapperNinetyFour(this.programBanks, this.characterBanks);
        break;
      case 95:
        this.mapper = new MapperNinetyFive(this.programBanks, this.characterBanks);
        break;
      case 96:
        this.mapper = new MapperNinetySix(this.programBanks, this.characterBanks);
        this.characterRAM = new CharacterRAM(0x8000);       // Eight banks of 4 KB
        break;
      case 97:
        this.mapper = new MapperNinetySeven(this.programBanks, this.characterBanks);
        break;
      case 101:
        this.mapper = new MapperOneHundredOne(this.programBanks, this.characterBanks);
        break;
      case 105:
        this.mapper = new MapperOneHundredFive(this.programBanks, this.characterBanks);
        break;
      case 148:
        this.mapper = new MapperOneHundredFortyEight(this.programBanks, this.characterBanks);
        break;
      case 151:
        this.mapper = new MapperOneHundredFiftyOne(this.programBanks, this.characterBanks);
        break;
      case 152:
        this.mapper = new MapperOneHundredFiftyTwo(this.programBanks, this.characterBanks);
        break;
      case 153:
        this.mapper = new MapperOneHundredFiftyThree(this.programBanks, this.characterBanks);
        this.programRAM.data.fill(0xFF);                // Famicom Jump II hangs on RAM full of zeros
        break;
      case 154:
        this.mapper = new MapperOneHundredFiftyFour(this.programBanks, this.characterBanks);
        break;
      case 155:
        this.mapper = new MapperOneHundredFiftyFive(this.programBanks, this.characterBanks);
        if (this.characterBanks === 0) {
          this.programRAM = new ProgramRAM(0x8000);
        }
        break;
      case 158:
        this.mapper = new MapperOneHundredFiftyEight(this.programBanks, this.characterBanks);
        break;
      case 159:
        this.programRAM = new ProgramRAM(128);          // A serial EEPROM, saved as battery backed RAM is
        this.mapper = new MapperOneHundredFiftyNine(this.programBanks, this.characterBanks, this.programRAM);
        break;
      case 172:
        this.mapper = new MapperOneHundredSeventyTwo(this.programBanks, this.characterBanks);
        break;
      case 184:
        this.mapper = new MapperOneHundredEightyFour(this.programBanks, this.characterBanks);
        break;
      default:
        throw `Mapper ${this.header.getMapperID()} is not supported`;
    }
  }

  /**
   * The boards of Mapper 30 differ in where their register is, and in what the header's two nametable bits mean: with
   * the one for another layout set and the other clear, the game chooses which screen is shown.
   */
  setMapperThirty() {
    const submapper = this.header.getSubmapperID();
    const registerStart = submapper === 1 || submapper === 3 || submapper === 4 || (submapper === 0 && this.hasBattery)
        ? 0xC000 : 0x8000;
    const vertical = this.header.isVerticalMirroring();
    let nameTables = 'fixed';
    if (submapper === 3) {
      nameTables = 'switchable';
    } else if (this.header.hasAlternativeNametableLayout() && !vertical) {
      nameTables = 'one screen';
    }
    if (nameTables !== 'fixed') {
      this.mirror = vertical ? Mirror.VERTICAL : Mirror.HORIZONTAL;     // Not four screen
    }
    this.mapper = new MapperThirty(this.programBanks, this.characterBanks, registerStart, nameTables);
    this.characterRAM = new CharacterRAM(0x8000);       // Four banks of 8 KB
  }

  /**
   * Mapper 34 is two boards. Submapper 1 is the NINA-001 and 2 is the BNROM. Without one, only the NINA-001 has room for
   * more than 8 KB of character memory.
   */
  isNINA() {
    const submapper = this.header.getSubmapperID();
    return submapper === 1 || (submapper !== 2 && this.characterBanks > 1);
  }

  /**
   * Mapper 210 is two chips. Without a submapper, the games with a battery are the ones for the Namco 175. Its games
   * without one come out right as a Namco 340, as they write the mirroring that their boards are wired for.
   */
  isNamco175() {
    const submapper = this.header.getSubmapperID();
    return submapper === 1 || (submapper !== 2 && this.hasBattery);
  }

  reset() {
    if (this.mapper) {
      this.mapper.reset();
    }
  }
}
