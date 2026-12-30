import { BankedMapper } from "./bankedMapper.js";
import { MIRROR_MODES } from "./bankedMapper.js";

/**
 * Mapper 75 is Konami's VRC1.
 *
 * CPU $8000-$DFFF: Three 8 KB switchable PRG ROM banks
 * CPU $E000-$FFFF: 8 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$0FFF: 4 KB switchable CHR ROM bank
 * PPU $1000-$1FFF: 4 KB switchable CHR ROM bank
 *
 * Example games:
 *
 * Ganbare Goemon! Karakuri Douchuu
 * King Kong 2: Ikari no Megaton Punch
 * Tetsuwan Atom
 */
export class MapperSeventyFive extends BankedMapper {
  id = 75;
  characterRegister = [0, 1];

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  /**
   * $8000, $A000, $C000: PRG banks
   * $9000: bit 0 is the mirroring, bits 1 and 2 are the highest bits of the two CHR banks
   * $E000, $F000: the low four bits of the CHR banks
   */
  mapWriteByCPU(address, data) {
    switch (address & 0xF000) {
      case 0x8000:
        this.programBank[0] = data & 0x0F;
        break;
      case 0xA000:
        this.programBank[1] = data & 0x0F;
        break;
      case 0xC000:
        this.programBank[2] = data & 0x0F;
        break;
      case 0x9000:
        this.mirrorMode = MIRROR_MODES[data & 0x01];
        this.characterRegister[0] = (this.characterRegister[0] & 0x0F) | ((data & 0x02) << 3);
        this.characterRegister[1] = (this.characterRegister[1] & 0x0F) | ((data & 0x04) << 2);
        this.updateCharacterBanks();
        break;
      case 0xE000:
      case 0xF000: {
        const half = (address >> 12) & 0x01;
        this.characterRegister[half] = (this.characterRegister[half] & 0x10) | (data & 0x0F);
        this.updateCharacterBanks();
        break;
      }
    }
  }

  updateCharacterBanks() {
    this.setCharacter(4, 0, this.characterRegister[0]);
    this.setCharacter(4, 1, this.characterRegister[1]);
  }

  reset() {
    super.reset();
    this.characterRegister = [0, 1];
  }
}
