import { MapperEighty } from "./mapper80.js";

/**
 * Mapper 207 is the board of Fudou Myouou Den. It has Taito's X1-005, as Mapper 80 does, wired so that the two 2 KB
 * character bank registers also select the nametables: bit 7 of $7EF0 picks the console's page of memory shown at
 * $2000 and $2400, and bit 7 of $7EF1 the one at $2800 and $2C00. The mirroring register, $7EF6, is not used.
 *
 * Example games:
 *
 * Fudou Myouou Den
 *
 */
export class MapperTwoHundredSeven extends MapperEighty {
  id = 207;
  nameTablePage = new Uint8Array(2);

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  mapWriteByCPU(address, data) {
    if (address === 0x7EF0 || address === 0x7E70 || address === 0x7EF1 || address === 0x7E71) {
      this.nameTablePage[address & 0x01] = data >> 7;
      super.mapWriteByCPU(address, data & 0x7F);
    } else {
      super.mapWriteByCPU(address, data);
    }
  }

  handlesNameTables() {
    return true;
  }

  /**
   * @returns the console's nametable shown at an address within the four
   */
  nameTableAt(address, nameTables) {
    return this.nameTablePage[address >> 11] ? nameTables.nameTable2 : nameTables.nameTable1;
  }

  readNameTable(address, nameTables) {
    return this.nameTableAt(address, nameTables).read(address & 0x03FF);
  }

  writeNameTable(address, data, nameTables) {
    this.nameTableAt(address, nameTables).write(address & 0x03FF, data);
  }

  reset() {
    super.reset();
    this.nameTablePage.fill(0);
  }
}
