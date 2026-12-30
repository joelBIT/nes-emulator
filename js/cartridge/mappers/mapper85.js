import { BankedMapper } from "./bankedMapper.js";
import { MIRROR_MODES } from "./bankedMapper.js";
import { VrcIrq } from "./vrcIrq.js";

/**
 * Mapper 85 is Konami's VRC7, which also has six channels of FM sound.
 *
 * CPU $6000-$7FFF: 8 KB PRG RAM, disabled until enabled by the game
 * CPU $8000-$DFFF: Three 8 KB switchable PRG ROM banks
 * CPU $E000-$FFFF: 8 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$1FFF: Eight 1 KB switchable CHR banks
 *
 * The second register of each pair is at $x010 on the VRC7a and at $x008 on the VRC7b. Both are decoded.
 *
 * Example games:
 *
 * Lagrange Point
 * Tiny Toon Adventures 2 (Japan)
 */
export class MapperEightyFive extends BankedMapper {
  id = 85;
  irq = new VrcIrq();
  programRamEnabled = false;
  soundRegister = 0;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  /**
   * $8000, $8010, $9000: PRG banks, $9010 and $9030: sound register number and value
   * $A000-$D010: CHR banks, $E000: mirroring and control
   * $E010: IRQ latch, $F000: IRQ control, $F010: IRQ acknowledge
   */
  mapWriteByCPU(address, data) {
    if (address < 0x8000 || this.isSoundAddress(address)) {
      return;
    }
    const register = (address & 0xF000) | (address & 0x18 ? 1 : 0);
    if (register === 0x8000) {
      this.programBank[0] = data & 0x3F;
    } else if (register === 0x8001) {
      this.programBank[1] = data & 0x3F;
    } else if (register === 0x9000) {
      this.programBank[2] = data & 0x3F;
    } else if (register >= 0xA000 && register < 0xE000) {
      this.characterBank[((register >> 12) - 0xA) * 2 + (register & 0x01)] = data;
    } else if (register === 0xE000) {
      this.mirrorMode = MIRROR_MODES[data & 0x03];
      this.programRamEnabled = (data & 0x80) !== 0;
    } else if (register === 0xE001) {
      this.irq.latch = data;
    } else if (register === 0xF000) {
      this.irq.writeControl(data);
    } else if (register === 0xF001) {
      this.irq.acknowledge();
    }
  }

  isSoundAddress(address) {
    return (address & 0xF030) === 0x9010 || (address & 0xF030) === 0x9030;
  }

  isSoundRegister(address) {
    return this.isSoundAddress(address) || (address & 0xF018) === 0xE000;
  }

  /**
   * The audio thread is sent the register number together with its value, and the bit of $E000 that silences the chip.
   */
  soundWrite(address, data) {
    if ((address & 0xF030) === 0x9010) {
      this.soundRegister = data;
    } else if ((address & 0xF030) === 0x9030) {
      return {address: 0x9030, data: (this.soundRegister << 8) | data};
    } else if ((address & 0xF018) === 0xE000) {
      return {address: 0x9040, data: data & 0x40};
    }
  }

  mapCharacterRAM(address) {
    return this.mapReadByPPU(address);      // CHR RAM is banked the same way as CHR ROM
  }

  handlesProgramRAM() {
    return !this.programRamEnabled;
  }

  mapProgramRAM(address) {
    return address < 0x8000 && this.programRamEnabled ? address & 0x1FFF : -1;
  }

  hasCycleCounter() {
    return true;
  }

  cpuCycle() {
    this.irq.clock();
  }

  irqState() {
    return this.irq.active;
  }

  irqClear() {
    this.irq.active = false;
  }

  reset() {
    super.reset();
    this.programRamEnabled = false;
    this.soundRegister = 0;
    this.irq.reset();
  }
}
