import { BankedMapper } from "./bankedMapper.js";
import { MIRROR_MODES } from "./bankedMapper.js";
import { VrcIrq } from "./vrcIrq.js";

/**
 * Mapper 24 is Konami's VRC6a, which also has two square channels and a sawtooth channel.
 *
 * CPU $6000-$7FFF: 8 KB PRG RAM, disabled until enabled by the game
 * CPU $8000-$BFFF: 16 KB switchable PRG ROM bank
 * CPU $C000-$DFFF: 8 KB switchable PRG ROM bank
 * CPU $E000-$FFFF: 8 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$1FFF: CHR ROM banks of 1 KB, or of 2 KB, see $B003
 *
 * The nametables in CHR ROM that the chip is also capable of are not implemented, as no game uses them.
 *
 * Example games:
 *
 * Akumajou Densetsu (Castlevania III in Japan)
 */
export class MapperTwentyFour extends BankedMapper {
  id = 24;
  swapLines = false;      // Mapper 26 has A0 and A1 the other way around
  irq = new VrcIrq();
  characterRegister = new Array(8);
  style = 0;              // The last value written to $B003

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  /**
   * $8000: 16 KB PRG bank, $9000-$B002: sound, $B003: banking and mirroring, $C000: 8 KB PRG bank
   * $D000-$E003: CHR banks R0 - R7
   * $F000: IRQ latch, $F001: IRQ control, $F002: IRQ acknowledge
   */
  mapWriteByCPU(address, data) {
    if (address < 0x8000) {
      return;
    }
    const register = this.decode(address);
    if (register < 0x9000) {
      this.setProgram16(0, data & 0x0F);
    } else if (register === 0xB003) {
      this.style = data;
      this.mirrorMode = MIRROR_MODES[(data >> 2) & 0x03];
      this.updateCharacterBanks();
    } else if (register >= 0xC000 && register < 0xD000) {
      this.programBank[2] = data & 0x1F;
    } else if (register >= 0xD000 && register < 0xF000) {
      this.characterRegister[((register >> 12) - 0xD) * 4 + (register & 0x03)] = data;
      this.updateCharacterBanks();
    } else if (register === 0xF000) {
      this.irq.latch = data;
    } else if (register === 0xF001) {
      this.irq.writeControl(data);
    } else if (register === 0xF002) {
      this.irq.acknowledge();
    }
  }

  /**
   * @returns {number} the register at an address, as numbered on Mapper 24
   */
  decode(address) {
    let low = address & 0x03;
    if (this.swapLines) {
      low = ((low & 0x01) << 1) | (low >> 1);
    }
    return (address & 0xF000) | low;
  }

  /**
   * $B003
   * 7  bit  0
   * ---- ----
   * W.PN MMDD
   * | || ||||
   * | || ||++- 0: eight 1 KB banks, 1: four 2 KB banks, 2 - 3: four 1 KB banks and two 2 KB banks
   * | || ++--- Mirroring
   * | |+------ Nametables from CHR ROM
   * | +------- 2 KB banks take their lowest bit from the PPU address instead of from the register
   * +--------- Enable PRG RAM
   */
  updateCharacterBanks() {
    const mode = this.style & 0x03;
    for (let slot = 0; slot < 8; slot++) {
      let register = slot;
      let paired = false;
      if (mode === 1) {
        register = slot >> 1;
        paired = true;
      } else if (mode >= 2 && slot >= 4) {
        register = 4 + ((slot - 4) >> 1);
        paired = true;
      }
      const bank = this.characterRegister[register];
      this.characterBank[slot] = paired && (this.style & 0x20) ? (bank & 0xFE) | (slot & 0x01) : bank;
    }
  }

  isSoundRegister(address) {
    const register = this.decode(address);
    return address >= 0x9000 && address < 0xC000 && register !== 0xB003;
  }

  soundWrite(address, data) {
    if (this.isSoundRegister(address)) {
      return {address: this.decode(address), data: data};
    }
  }

  handlesProgramRAM() {
    return (this.style & 0x80) === 0;
  }

  mapProgramRAM(address) {
    return address < 0x8000 && !this.handlesProgramRAM() ? address & 0x1FFF : -1;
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
    this.characterRegister = [0, 1, 2, 3, 4, 5, 6, 7];
    this.style = 0;
    this.irq.reset();
  }
}
