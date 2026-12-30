import { BankedMapper } from "./bankedMapper.js";

/**
 * Mapper 77 is the board of Napoleon Senki. It has both CHR ROM and CHR RAM, and RAM for two of the four nametables.
 *
 * CPU $8000-$FFFF: 32 KB switchable PRG ROM bank
 * PPU $0000-$07FF: 2 KB switchable CHR ROM bank
 * PPU $0800-$1FFF: 6 KB CHR RAM
 * PPU $2000-$27FF: 2 KB RAM on the cartridge
 * PPU $2800-$2FFF: The console's own memory
 *
 * Example games:
 *
 * Napoleon Senki
 */
export class MapperSeventySeven extends BankedMapper {
  id = 77;
  nameTableRam = new Uint8Array(0x800);

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  getId() {
    return this.id;
  }

  /**
   * $8000-$FFFF
   * 7  bit  0
   * ---- ----
   * CCCC PPPP
   * |||| ||||
   * |||| ++++- PRG bank
   * ++++------ CHR ROM bank
   */
  mapWriteByCPU(address, data) {
    if (address >= 0x8000) {
      this.setProgram32(data & 0x0F);
      this.setCharacter(2, 0, data >> 4);
    }
  }

  isCharacterRAM(address) {
    return address >= 0x800;
  }

  mapCharacterRAM(address) {
    return address;
  }

  handlesNameTables() {
    return true;
  }

  readNameTable(address, nameTables) {
    if (address < 0x800) {
      return this.nameTableRam[address];
    }
    return (address < 0xC00 ? nameTables.nameTable1 : nameTables.nameTable2).read(address & 0x03FF);
  }

  writeNameTable(address, data, nameTables) {
    if (address < 0x800) {
      this.nameTableRam[address] = data;
    } else {
      (address < 0xC00 ? nameTables.nameTable1 : nameTables.nameTable2).write(address & 0x03FF, data);
    }
  }

  reset() {
    super.reset();
    this.setProgram32(0);
    this.nameTableRam.fill(0);
  }
}
