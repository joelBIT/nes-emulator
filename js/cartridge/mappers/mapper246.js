import { BankedMapper } from "./bankedMapper.js";

/**
 * Mapper 246 is the G0151-1 board, made for a single Taiwanese game. Its registers are where other boards have their
 * PRG RAM, and it has 2 KB of battery backed RAM above them.
 *
 * CPU $6000-$67FF: Registers
 * CPU $6800-$6FFF: 2 KB of PRG RAM
 * CPU $8000-$FFFF: Four 8 KB switchable PRG ROM banks
 * PPU $0000-$1FFF: Four 2 KB switchable CHR ROM banks
 *
 * Example games:
 *
 * Fengshenbang: Fumo San Taizi
 *
 */
export class MapperTwoHundredFortySix extends BankedMapper {
  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  /**
   * Reads at the top of the last window, where the interrupt vectors are, see bit 4 of the bank forced on. These are
   * $FFE4-$FFE7, $FFEC-$FFEF, $FFF4-$FFF7 and $FFFC-$FFFF.
   */
  mapReadByCPU(address) {
    if ((address & 0xFFE4) === 0xFFE4) {
      return (this.programBank[3] | 0x10) * this.EIGHT_KILOBYTES_BANK + (address & 0x1FFF);
    }
    return super.mapReadByCPU(address);
  }

  mapProgramRAM(address) {
    return address >= 0x6800 && address <= 0x6FFF ? address & 0x07FF : -1;
  }

  handlesProgramRAM() {
    return true;
  }

  /**
   * $6000 - $6003: the 8 KB PRG ROM banks at $8000, $A000, $C000 and $E000
   * $6004 - $6007: the 2 KB CHR ROM banks at $0000, $0800, $1000 and $1800
   */
  mapWriteByCPU(address, data) {
    if (address < 0x6000 || address > 0x67FF) {
      return;
    }
    const register = address & 0x07;
    if (register < 4) {
      this.programBank[register] = data & 0x3F;
    } else {
      this.setCharacter(2, register - 4, data);
    }
  }

  reset() {
    super.reset();
    this.programBank[3] = 0x3F;       // All bits set, so the game starts at the end of the ROM
  }
}
