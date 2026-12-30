import { MapperSixtyFour } from "./mapper64.js";

/**
 * Mapper 158 is Tengen's RAMBO-1, as on Mapper 64, wired as the boards of Mapper 118 are: bit 7 of the CHR bank registers
 * for the pattern table at $0000 selects the nametables, and the mirroring register has no effect.
 *
 * Example games:
 *
 * Alien Syndrome
 */
export class MapperOneHundredFiftyEight extends MapperSixtyFour {
  id = 158;
  CHARACTER_SIZE = 0x20000;     // Bytes

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  mapReadByPPU(address) {
    return super.mapReadByPPU(address) & (this.CHARACTER_SIZE - 1);
  }

  handlesNameTables() {
    return true;
  }

  /**
   * @returns the console's nametable shown at an address within the four
   */
  nameTableAt(address, nameTables) {
    return this.characterBank[address >> 10] & 0x80 ? nameTables.nameTable2 : nameTables.nameTable1;
  }

  readNameTable(address, nameTables) {
    return this.nameTableAt(address, nameTables).read(address & 0x03FF);
  }

  writeNameTable(address, data, nameTables) {
    this.nameTableAt(address, nameTables).write(address & 0x03FF, data);
  }
}
