import { MapperSixteen } from "./mapper16.js";

/**
 * Mapper 153 is Bandai's LZ93D50 board with 8 KB of battery backed PRG RAM and 512 KB of PRG ROM.
 *
 * CPU $6000-$7FFF: 8 KB PRG RAM, disabled until enabled by the game
 * CPU $8000-$BFFF: 16 KB switchable PRG ROM bank
 * CPU $C000-$FFFF: 16 KB PRG ROM bank, fixed to the last bank of the 256 KB half
 * PPU $0000-$1FFF: 8 KB CHR RAM
 *
 * Registers 0 - 3, which select CHR banks on Mapper 16, select the 256 KB half of the PRG ROM with bit 0.
 *
 * Example games:
 *
 * Famicom Jump II: Saikyou no 7-nin
 */
export class MapperOneHundredFiftyThree extends MapperSixteen {
  id = 153;
  programRamEnabled = false;
  programRegister = 0;
  outerBank = 0;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks, 5);
  }

  writeCharacterRegister(register, data) {
    if (register < 4) {
      this.outerBank = (data & 0x01) << 4;
      this.updateProgramBanks();
    }
  }

  writeProgramRegister(data) {
    this.programRegister = data & 0x0F;
    this.updateProgramBanks();
  }

  updateProgramBanks() {
    this.setProgram16(0, this.outerBank | this.programRegister);
    this.setProgram16(1, this.outerBank | 0x0F);
  }

  writeControl(data) {
    this.programRamEnabled = (data & 0x20) !== 0;
  }

  handlesProgramRAM() {
    return !this.programRamEnabled;
  }

  reset() {
    super.reset();
    this.programRamEnabled = false;
    this.programRegister = this.outerBank = 0;
    this.updateProgramBanks();
  }
}
