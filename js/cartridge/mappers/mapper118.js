import { MapperFour } from "./mapper4.js";

/**
 * Mapper 118 is Nintendo's TKSROM and TLSROM boards. It is an MMC3 (Mapper 4) wired so that bit 7 of the character bank
 * registers selects the nametables: it picks which page of the console's memory is shown. The mirroring register at
 * $A000 has no effect. This leaves 128 KB for CHR ROM.
 *
 * The four nametables follow the banks of the pattern table at $0000. Normally R0 selects the page for $2000 and $2400,
 * and R1 the one for $2800 and $2C00. With the pattern tables swapped (bit 7 of $8000), R2 - R5 select one each.
 *
 * Example games:
 *
 * Armadillo
 * NES Play Action Football
 * Pro Sport Hockey
 * Ys III
 *
 */
export class MapperOneHundredEighteen extends MapperFour {
  id = 118;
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
    const slot = (address >> 10) + (this.characterInversion ? 4 : 0);
    // The banks are kept as positions in CHR ROM, where bit 7 of a register has become the bit worth 128 KB
    return this.characterBank[slot] & this.CHARACTER_SIZE ? nameTables.nameTable2 : nameTables.nameTable1;
  }

  readNameTable(address, nameTables) {
    return this.nameTableAt(address, nameTables).read(address & 0x03FF);
  }

  writeNameTable(address, data, nameTables) {
    this.nameTableAt(address, nameTables).write(address & 0x03FF, data);
  }
}
