import { BankedMapper } from "./bankedMapper.js";
import { MIRROR_MODES } from "./bankedMapper.js";
import { I2cEeprom } from "../memory/i2cEeprom.js";

/**
 * Mapper 16 is Bandai's FCG boards, with the FCG-1, FCG-2 and LZ93D50 chips.
 *
 * CPU $8000-$BFFF: 16 KB switchable PRG ROM bank
 * CPU $C000-$FFFF: 16 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$1FFF: Eight 1 KB switchable CHR ROM banks
 *
 * The FCG-1 and FCG-2 (submapper 4) have their registers at $6000-$7FFF. The LZ93D50 (submapper 5) has them at
 * $8000-$FFFF, latches the IRQ counter value, and can have a 24C02 serial EEPROM for saving. Without a submapper the
 * registers are found in both places.
 *
 * Example games:
 *
 * Dragon Ball: Daimaou Fukkatsu
 * Dragon Ball Z II: Gekishin Freezer!!
 * Rokudenashi Blues
 */
export class MapperSixteen extends BankedMapper {
  id = 16;
  submapper;
  eeprom;                 // Undefined on boards without one
  irqEnabled = false;
  irqCounter = 0;
  irqLatch = 0;

  constructor(programBanks, characterBanks, submapper = 0, programRAM = undefined) {
    super(programBanks, characterBanks);
    this.submapper = submapper;
    if (programRAM && submapper !== 4) {
      this.eeprom = new I2cEeprom(programRAM, false);
    }
  }

  getId() {
    return this.id;
  }

  /**
   * The registers are selected by the lowest four address bits:
   *  $0-$7: CHR bank
   *  $8:    PRG bank
   *  $9:    mirroring
   *  $A:    IRQ control, which also acknowledges the IRQ
   *  $B-$C: IRQ counter, low and high byte
   *  $D:    EEPROM control (LZ93D50): bit 5 is its clock line and bit 6 its data line
   */
  mapWriteByCPU(address, data) {
    const low = address < 0x8000;
    if ((low && this.submapper === 5) || (!low && this.submapper === 4) || address < 0x6000) {
      return;
    }
    const register = address & 0x0F;
    if (register < 8) {
      this.writeCharacterRegister(register, data);
    } else if (register === 0x8) {
      this.writeProgramRegister(data);
    } else if (register === 0x9) {
      this.mirrorMode = MIRROR_MODES[data & 0x03];
    } else if (register === 0xA) {
      this.irqActive = false;
      this.irqEnabled = (data & 0x01) !== 0;
      if (!low) {
        this.irqCounter = this.irqLatch;
      }
      if (this.irqEnabled && this.irqCounter === 0) {
        this.irqActive = true;
      }
    } else if (register === 0xB || register === 0xC) {
      const shift = (register - 0xB) * 8;
      this.irqLatch = (this.irqLatch & ~(0xFF << shift)) | (data << shift);
      if (low) {      // The older chips write straight to the counter
        this.irqCounter = (this.irqCounter & ~(0xFF << shift)) | (data << shift);
      }
    } else if (register === 0xD && !low) {
      this.writeControl(data);
    }
  }

  writeCharacterRegister(register, data) {
    this.characterBank[register] = data;
  }

  writeProgramRegister(data) {
    this.setProgram16(0, data & 0x0F);
  }

  writeControl(data) {
    this.eeprom?.write((data >> 5) & 0x01, (data >> 6) & 0x01);
  }

  /**
   * Reads of $6000-$7FFF return the EEPROM's data line in bit 4. The top bits are left over from the address.
   */
  readInProgramRAMArea(address) {
    if (this.eeprom) {
      return ((address >> 8) & 0xE0) | (this.eeprom.output << 4);
    }
  }

  handlesProgramRAM() {
    return true;
  }

  hasCycleCounter() {
    return true;
  }

  cpuCycle() {
    if (this.irqEnabled) {
      this.irqCounter = (this.irqCounter - 1) & 0xFFFF;
      if (this.irqCounter === 0) {
        this.irqActive = true;
      }
    }
  }

  reset() {
    super.reset();
    this.setProgram16(1, this.programBanks - 1);
    this.irqEnabled = false;
    this.irqCounter = this.irqLatch = 0;
    this.eeprom?.reset();
  }
}
