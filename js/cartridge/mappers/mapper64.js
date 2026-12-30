import { BankedMapper } from "./bankedMapper.js";
import { Mirror } from "../../mirror.js";

/**
 * Mapper 64 is Tengen's RAMBO-1, which is like an MMC3 (Mapper 4) with a third switchable PRG ROM bank, the option of
 * eight 1 KB CHR banks, and an IRQ counter that can count CPU cycles instead of scanlines.
 *
 * CPU $8000-$DFFF: Three 8 KB switchable PRG ROM banks
 * CPU $E000-$FFFF: 8 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$1FFF: CHR ROM banks of 2 KB and 1 KB
 *
 * Example games:
 *
 * Klax
 * Rolling Thunder
 * Shinobi
 * Skull & Crossbones
 */
export class MapperSixtyFour extends BankedMapper {
  id = 64;
  registers = new Uint8Array(16);     // R0 - R9 and RF
  bankSelect = 0;                     // The last value written to $8000
  irqLatch = 0;
  irqCounter = 0;
  irqEnabled = false;
  irqReload = false;
  cycleMode = false;
  prescaler = 0;
  irqDelay = 0;                       // CPU cycles until the IRQ is raised

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  /**
   * $8000 (even): bank select, $8001 (odd): bank data, $A000: mirroring
   * $C000: IRQ latch, $C001: IRQ mode and reload, $E000: IRQ disable, $E001: IRQ enable
   *
   * Bank select
   * 7  bit  0
   * ---- ----
   * CPKx RRRR
   * |||  ||||
   * |||  ++++- The register that the next bank data is for
   * ||+------- 1: eight 1 KB CHR banks, with R8 and R9
   * |+-------- PRG bank order
   * +--------- Swap the two CHR pattern tables
   */
  mapWriteByCPU(address, data) {
    if (address < 0x8000) {
      return;
    }
    switch (address & 0xE001) {
      case 0x8000:
        this.bankSelect = data;
        this.updateBanks();
        break;
      case 0x8001:
        this.registers[this.bankSelect & 0x0F] = data;
        this.updateBanks();
        break;
      case 0xA000:
        this.mirrorMode = data & 0x01 ? Mirror.HORIZONTAL : Mirror.VERTICAL;
        break;
      case 0xC000:
        this.irqLatch = data;
        break;
      case 0xC001:
        this.cycleMode = (data & 0x01) !== 0;
        this.irqReload = true;
        this.prescaler = 0;
        break;
      case 0xE000:
        this.irqEnabled = this.irqActive = false;
        this.irqDelay = 0;
        break;
      case 0xE001:
        this.irqEnabled = true;
        break;
    }
  }

  updateBanks() {
    const r = this.registers;
    const banks = this.bankSelect & 0x20
        ? [r[0], r[8], r[1], r[9], r[2], r[3], r[4], r[5]]
        : [r[0] & 0xFE, r[0] | 0x01, r[1] & 0xFE, r[1] | 0x01, r[2], r[3], r[4], r[5]];
    const swap = this.bankSelect & 0x80 ? 4 : 0;
    for (let slot = 0; slot < 8; slot++) {
      this.characterBank[slot] = banks[slot ^ swap];
    }
    const swapped = (this.bankSelect & 0x40) !== 0;
    this.programBank[0] = swapped ? r[15] : r[6];
    this.programBank[1] = r[7];
    this.programBank[2] = swapped ? r[6] : r[15];
  }

  /**
   * One clock of the IRQ counter. A reload asked for through $C001 adds one to the latch value, unless it is zero.
   */
  clockCounter() {
    if (this.irqReload) {
      this.irqCounter = this.irqLatch === 0 ? 0 : this.irqLatch | 0x01;
      this.irqReload = false;
    } else if (this.irqCounter === 0) {
      this.irqCounter = this.irqLatch;
    } else {
      this.irqCounter--;
    }
    if (this.irqCounter === 0 && this.irqEnabled) {
      this.irqDelay = this.cycleMode ? 1 : 2;
    }
  }

  watchesA12() {
    return true;
  }

  a12Rise() {
    if (!this.cycleMode) {
      this.clockCounter();
    }
  }

  hasCycleCounter() {
    return true;
  }

  cpuCycle() {
    if (this.irqDelay > 0 && --this.irqDelay === 0) {
      this.irqActive = true;
    }
    if (this.cycleMode && ++this.prescaler === 4) {
      this.prescaler = 0;
      this.clockCounter();
    }
  }

  handlesProgramRAM() {
    return true;
  }

  mapCharacterRAM(address) {
    return this.mapReadByPPU(address);      // CHR RAM is banked the same way as CHR ROM
  }

  reset() {
    super.reset();
    this.registers.fill(0);
    this.registers.set([0, 2, 4, 5, 6, 7, 0, 1]);
    this.bankSelect = this.irqLatch = this.irqCounter = this.prescaler = this.irqDelay = 0;
    this.irqEnabled = this.irqReload = this.cycleMode = false;
    this.updateBanks();
  }
}
