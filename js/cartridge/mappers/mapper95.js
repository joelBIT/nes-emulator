import { MapperTwoHundredSix } from "./mapper206.js";

/**
 * Mapper 95 is the board of Dragon Buster, a Namco 108 as on Mapper 206 where bit 5 of the two 2 KB CHR bank registers
 * also selects the nametables: R0 the one for $2000 and $2400, and R1 the one for $2800 and $2C00.
 *
 * Example games:
 *
 * Dragon Buster (Japan)
 */
export class MapperNinetyFive extends MapperTwoHundredSix {
  id = 95;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  handlesNameTables() {
    return true;
  }

  /**
   * @returns the console's nametable shown at an address within the four
   */
  nameTableAt(address, nameTables) {
    return this.bankRegister[address >> 11] & 0x20 ? nameTables.nameTable2 : nameTables.nameTable1;
  }

  readNameTable(address, nameTables) {
    return this.nameTableAt(address, nameTables).read(address & 0x03FF);
  }

  writeNameTable(address, data, nameTables) {
    this.nameTableAt(address, nameTables).write(address & 0x03FF, data);
  }
}
