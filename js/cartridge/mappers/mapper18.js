import { BankedMapper } from "./bankedMapper.js";
import { Mirror } from "../../mirror.js";

/**
 * Mapper 18 is the Jaleco SS 88006. It only takes four data bits at a time, so every bank number is written in two halves.
 *
 * CPU $6000-$7FFF: 8 KB PRG RAM (optional)
 * CPU $8000-$DFFF: Three 8 KB switchable PRG ROM banks
 * CPU $E000-$FFFF: 8 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$1FFF: Eight 1 KB switchable CHR ROM banks
 *
 * The sample player that some of these boards also have is not implemented.
 *
 * Example games:
 *
 * Magic John
 * The Lord of King
 * Pizza Pop
 */
export class MapperEighteen extends BankedMapper {
  id = 18;
  programRamEnabled = false;
  programRamWritable = false;
  irqEnabled = false;
  irqCounter = 0;
  irqReload = 0;
  irqMask = 0xFFFF;       // The bits of the counter that count

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  /**
   * $8000-$9001: PRG banks, $9002: PRG RAM control, $A000-$D003: CHR banks
   * $E000-$E003: the IRQ reload value, four bits at a time
   * $F000: reload the counter, $F001: IRQ control, $F002: mirroring
   */
  mapWriteByCPU(address, data) {
    if (address < 0x8000) {
      return;
    }
    const register = address & 0xF003;
    const value = data & 0x0F;
    const high = register & 0x01;
    if (register <= 0x9001) {
      const slot = ((register >> 12) - 8) * 2 + ((register >> 1) & 0x01);
      this.programBank[slot] = this.setNibble(this.programBank[slot], value, high) & 0x3F;
    } else if (register === 0x9002) {
      this.programRamEnabled = (data & 0x01) !== 0;
      this.programRamWritable = (data & 0x02) !== 0;
    } else if (register >= 0xA000 && register <= 0xD003) {
      const slot = ((register >> 12) - 0xA) * 2 + ((register >> 1) & 0x01);
      this.characterBank[slot] = this.setNibble(this.characterBank[slot], value, high);
    } else if (register >= 0xE000 && register <= 0xE003) {
      const shift = (register & 0x03) * 4;
      this.irqReload = (this.irqReload & ~(0x0F << shift)) | (value << shift);
    } else if (register === 0xF000) {
      this.irqCounter = this.irqReload;
      this.irqActive = false;
    } else if (register === 0xF001) {
      this.irqEnabled = (data & 0x01) !== 0;
      this.irqMask = data & 0x08 ? 0x000F : (data & 0x04 ? 0x00FF : (data & 0x02 ? 0x0FFF : 0xFFFF));
      this.irqActive = false;
    } else if (register === 0xF002) {
      this.mirrorMode = [Mirror.HORIZONTAL, Mirror.VERTICAL, Mirror.SINGLE_SCREEN_LOW,
        Mirror.SINGLE_SCREEN_HIGH][data & 0x03];
    }
  }

  setNibble(bank, value, high) {
    return high ? (bank & 0x0F) | (value << 4) : (bank & 0xF0) | value;
  }

  handlesProgramRAM() {
    return !this.programRamEnabled;
  }

  isProgramRAMWritable() {
    return this.programRamWritable;
  }

  mapProgramRAM(address) {
    return address < 0x8000 && this.programRamEnabled ? address & 0x1FFF : -1;
  }

  hasCycleCounter() {
    return true;
  }

  /**
   * The counter runs down, and interrupts as the counting bits wrap around. The bits above them stay as they are.
   */
  cpuCycle() {
    if (this.irqEnabled) {
      if ((this.irqCounter & this.irqMask) === 0) {
        this.irqActive = true;
      }
      this.irqCounter = (this.irqCounter & ~this.irqMask) | ((this.irqCounter - 1) & this.irqMask);
    }
  }

  reset() {
    super.reset();
    this.programRamEnabled = this.programRamWritable = this.irqEnabled = false;
    this.irqCounter = this.irqReload = 0;
    this.irqMask = 0xFFFF;
  }
}
