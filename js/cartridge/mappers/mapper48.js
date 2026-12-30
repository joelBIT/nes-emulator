import { MapperThirtyThree } from "./mapper33.js";
import { Mirror } from "../../mirror.js";

/**
 * Mapper 48 is used by boards with Taito's TC0690. It banks memory like the TC0190 (Mapper 33), but has its mirroring
 * in a register of its own and a scanline IRQ.
 *
 * The IRQ counter works like the one of the MMC3 (Mapper 4), with two differences: the latch value is written inverted,
 * and the IRQ comes a few CPU cycles later. Without the delay, the picture of some games shakes.
 *
 * Example games:
 *
 * Don Doko Don 2
 * The Flintstones: The Rescue of Dino & Hoppy (Japan)
 * The Jetsons: Cogswell's Caper! (Japan)
 *
 */
export class MapperFortyEight extends MapperThirtyThree {
  id = 48;
  IRQ_DELAY = 3 * 4;      // PPU dots, 4 CPU cycles

  irqLatch = 0;
  irqCounter = 0;
  irqEnabled = false;
  irqPending = false;
  irqCountdown = 0;       // Dots until a finished count raises the IRQ, 0 if none is on its way

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  /**
   * $8000 - $A003: the banks, as in Mapper 33 but without the mirroring bit
   * $C000: the value the counter is reloaded with, inverted
   * $C001: reload the counter at the next rise of A12
   * $C002: enable the IRQ
   * $C003: disable and acknowledge the IRQ
   * $E000: bit 6 selects the mirroring (0: vertical, 1: horizontal)
   */
  mapWriteByCPU(address, data) {
    switch (address & 0xE000) {
      case 0x8000:
      case 0xA000: {
        const mirrorMode = this.mirrorMode;
        super.mapWriteByCPU(address, data);
        this.mirrorMode = mirrorMode;
        break;
      }
      case 0xC000:
        this.writeIRQRegister(address & 0x03, data);
        break;
      case 0xE000:
        if ((address & 0x03) === 0) {
          this.mirrorMode = data & 0x40 ? Mirror.HORIZONTAL : Mirror.VERTICAL;
        }
        break;
    }
  }

  writeIRQRegister(register, data) {
    if (register === 0) {
      this.irqLatch = data ^ 0xFF;
    } else if (register === 1) {
      this.irqCounter = 0;
    } else if (register === 2) {
      this.irqEnabled = true;
    } else {
      this.irqEnabled = this.irqPending = false;
      this.irqCountdown = 0;
    }
  }

  watchesA12() {
    return true;
  }

  a12Rise() {
    if (this.irqCounter === 0) {
      this.irqCounter = this.irqLatch;
    } else {
      this.irqCounter--;
    }

    if (this.irqCounter === 0 && this.irqEnabled && !this.irqPending && this.irqCountdown === 0) {
      this.irqCountdown = this.IRQ_DELAY;
    }
  }

  hasCycleCounter() {
    return true;
  }

  tickCycleCounter() {
    if (this.irqCountdown > 0 && --this.irqCountdown === 0) {
      this.irqPending = true;
    }
  }

  irqState() {
    return this.irqPending;
  }

  reset() {
    super.reset();
    this.irqLatch = this.irqCounter = this.irqCountdown = 0;
    this.irqEnabled = this.irqPending = false;
  }
}
