import { BankedMapper } from "./bankedMapper.js";

/**
 * Mapper 73 is Konami's VRC3.
 *
 * CPU $6000-$7FFF: 8 KB PRG RAM
 * CPU $8000-$BFFF: 16 KB switchable PRG ROM bank
 * CPU $C000-$FFFF: 16 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$1FFF: 8 KB CHR RAM
 *
 * Its IRQ counter has 16 bits, or 8, and counts up CPU cycles.
 *
 * Example games:
 *
 * Salamander
 */
export class MapperSeventyThree extends BankedMapper {
  id = 73;
  irqEnabled = false;
  enableAfterAcknowledge = false;
  eightBit = false;
  irqCounter = 0;
  irqLatch = 0;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  /**
   * $8000-$BFFF: the IRQ latch, four bits at a time, lowest first
   * $C000: IRQ control, $D000: IRQ acknowledge, $F000: PRG bank
   */
  mapWriteByCPU(address, data) {
    switch (address & 0xF000) {
      case 0x8000:
      case 0x9000:
      case 0xA000:
      case 0xB000: {
        const shift = ((address >> 12) - 8) * 4;
        this.irqLatch = (this.irqLatch & ~(0x0F << shift)) | ((data & 0x0F) << shift);
        break;
      }
      case 0xC000:
        this.enableAfterAcknowledge = (data & 0x01) !== 0;
        this.irqEnabled = (data & 0x02) !== 0;
        this.eightBit = (data & 0x04) !== 0;
        this.irqActive = false;
        if (this.irqEnabled) {
          this.irqCounter = this.irqLatch;
        }
        break;
      case 0xD000:
        this.irqActive = false;
        this.irqEnabled = this.enableAfterAcknowledge;
        break;
      case 0xF000:
        this.setProgram16(0, data & 0x07);
        break;
    }
  }

  hasCycleCounter() {
    return true;
  }

  cpuCycle() {
    if (!this.irqEnabled) {
      return;
    }
    const mask = this.eightBit ? 0x00FF : 0xFFFF;
    if ((this.irqCounter & mask) === mask) {
      this.irqCounter = (this.irqCounter & ~mask) | (this.irqLatch & mask);
      this.irqActive = true;
    } else {
      this.irqCounter++;
    }
  }

  reset() {
    super.reset();
    this.setProgram16(1, this.programBanks - 1);
    this.irqEnabled = this.enableAfterAcknowledge = this.eightBit = false;
    this.irqCounter = this.irqLatch = 0;
  }
}
