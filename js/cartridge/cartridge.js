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

    index += this.setProgramROM(cartridge, index);
    this.setCharacterROM(cartridge, index);

    this.setMapper();
    this.loadTrainer();       // After the mapper, which decides how much program RAM there is
  }

  /**
   * Puts the trainer, if there is one, at $7000-$71FF in the program RAM. Needs doing again if the whole RAM is
   * replaced, as when a saved game is restored.
   */
  loadTrainer() {
    if (this.trainer) {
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
        return this.programRAM.read(address);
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
        this.programRAM.write(address, data);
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

  clearIRQ() {
    this.mapper.irqClear();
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
      case 552:
        this.mapper = new MapperFiveHundredFiftyTwo(this.programBanks, this.characterBanks);
        break;
      default:
        throw `Mapper ${this.header.getMapperID()} is not supported`;
    }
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
