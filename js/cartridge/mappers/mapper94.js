import { BankedMapper } from "./bankedMapper.js";

/**
 * Mapper 94 is Capcom's version of UxROM, HVC-UN1ROM, with the bank number higher up in the byte.
 *
 * CPU $8000-$BFFF: 16 KB switchable PRG ROM bank
 * CPU $C000-$FFFF: 16 KB PRG ROM bank, fixed to the last bank
 * PPU $0000-$1FFF: 8 KB CHR RAM
 *
 * Example games:
 *
 * Senjou no Ookami (Commando in Japan)
 */
export class MapperNinetyFour extends BankedMapper {
  id = 94;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  mapWriteByCPU(address, data) {
    if (address >= 0x8000) {
      this.setProgram16(0, (data >> 2) & 0x07);
    }
  }

  reset() {
    super.reset();
    this.setProgram16(1, this.programBanks - 1);
  }
}
