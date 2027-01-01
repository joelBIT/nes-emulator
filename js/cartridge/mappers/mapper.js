import { Mirror } from "../../mirror.js";

// What the PPU is reading or writing memory for. Some mappers give each its own banks.
export const Fetch = Object.freeze({
  BACKGROUND: 0,
  SPRITE: 1,
  DATA: 2           // The CPU, through $2007
});

/**
 * A Mapper takes the incoming addresses from both buses and transform them to the correct memory location on
 * the Cartridge. Thus, the CPU is oblivious to the data it is reading and writing. The same goes for the PPU.
 *
 * NES games come in cartridges, and inside of those cartridges are various circuits and hardware. Different games use
 * different circuits and hardware, and the configuration and capabilities of such cartridges is commonly called
 * their mapper. Mappers are designed to extend the system and bypass its limitations, such as by adding RAM to the
 * cartridge or even extra sound channels.
 *
 * The programBanks and characterBanks variables contains the number of chunks (each program chunk corresponds to 16kb
 * of data, and each character chunk corresponds to 8kb of data) a loaded game consists of.
 *
 * The program memory is an array containing program data and the character memory is an array containing character data.
 * This data can be logically divided into 'banks', which are logical segments of the array. By using the constants in
 * this class the program data and the character data can be divided into segments of desired sizes without affecting the
 * original array.
 */
export class Mapper {
  programBanks;
  characterBanks;
  fetchKind = Fetch.DATA;       // Kept up to date by the PPU
  ONE_KILOBYTE_BANK = 0x400;
  TWO_KILOBYTES_BANK = 0x800;
  FOUR_KILOBYTES_BANK = 0x1000;
  EIGHT_KILOBYTES_BANK = 0x2000;
  SIXTEEN_KILOBYTES_BANK = 0x4000;
  THIRTY_TWO_KILOBYTES_BANK = 0x8000;

  // How much RAM the cartridge has, set by it once the mapper has been made
  programRamBytes = 0x2000;
  characterRamBytes = 0x2000;

  constructor(programBanks, characterBanks) {
    this.programBanks = programBanks;
    this.characterBanks = characterBanks;
  }

  /**
   * Maps a read operation made by the CPU. The address that the CPU wants to read from is mapped to the corresponding
   * address on the cartridge.
   *
   * @param address - the address to be mapped
   * @returns {number} the mapped address
   */
  mapReadByCPU(address) {
    return 0x00;
  }

  /**
   * Maps a write operation made by the CPU. The address that the CPU wants to write to is mapped to the corresponding
   * address on the cartridge.
   *
   * @param address - the address to be mapped
   * @param data    - data written to RAM, or used for bank selection or other settings
   */
  mapWriteByCPU(address, data) {

  }

  /**
   * Maps a read operation made by the PPU. The address that the PPU wants to read from is mapped to the corresponding
   * address on the cartridge.
   *
   * @param address -     the address to be mapped
   * @returns {number}    the mapped address
   */
  mapReadByPPU(address) {
    return 0x00;
  }

  /**
   * Where in CHR RAM a PPU address ends up, for cartridges without CHR ROM. Overridden by mappers that always bank it.
   * Others do when there is more than the 8 KB that fits, with the banks they would pick in CHR ROM.
   */
  mapCharacterRAM(address) {
    return this.characterRamBytes > this.EIGHT_KILOBYTES_BANK && !this.hasCharacterBanks()
        ? this.mapReadByPPU(address) : address;
  }

  /**
   * @returns {boolean} true if a pattern table address is in CHR RAM. Overridden by boards that have CHR ROM as well
   */
  isCharacterRAM(address) {
    return !this.hasCharacterBanks();
  }

  hasCharacterBanks() {
    return this.characterBanks > 0;
  }

  /**
   * @returns {boolean} true if the nametables are currently read from CHR ROM instead of the console's memory
   */
  hasCharacterNameTables() {
    return false;
  }

  /**
   * Where in CHR ROM a nametable address ends up. Only used while hasCharacterNameTables() is true.
   */
  mapNameTableByPPU(address) {
    return 0x00;
  }

  reset() {

  }

  /**
   * @returns {boolean} true if the mapper has to follow the PPU's address, see addressChanged()
   */
  watchesAddresses() {
    return false;
  }

  /**
   * Called with each address the PPU reads or writes, and the ones the CPU leaves on its bus through $2006 and $2007.
   */
  addressChanged(address) {

  }

  /**
   * @returns {boolean} true if the mapper counts rises of the PPU's A12 address line, see a12Rise()
   */
  watchesA12() {
    return false;
  }

  a12Rise() {

  }

  /**
   * @returns {boolean} returns true if mapper has a CPU cycle counter, false otherwise
   */
  hasCycleCounter() {
    return false;
  }

  /**
   * Invokes a CPU cycle counter. Some mappers use this to invoke an IRQ when the counter is decremented to 0 or below.
   */
  tickCycleCounter() {

  }

  irqState() {
    return false;
  }

  /**
   * Which of the cartridge's sound channels have a length counter above zero, a bit for each. It stays zero on boards
   * without length counters. Changes are reported to the audio thread, see ApuEvent.
   */
  soundChannels = 0;

  /**
   * @returns {boolean} true if a write to the address goes to sound hardware on the cartridge
   */
  isSoundRegister(address) {
    return false;
  }

  /**
   * @returns {object|undefined} what to send the audio thread for a write the cartridge has just taken
   */
  soundWrite(address, data) {
    if (this.isSoundRegister(address)) {
      return {address: address, data: data};
    }
  }

  /**
   * @returns {boolean} true if the pattern tables can be in the console's memory, see nameTableAt()
   */
  usesNameTablesForPatterns() {
    return false;
  }

  /**
   * @returns {boolean} true if the mapper has to know which background tile is being fetched, see tileStarted()
   */
  watchesTiles() {
    return false;
  }

  /**
   * Called before the fetches of each background tile.
   *
   * @param column      the tile's place from the left edge of the screen, 0 - 33
   * @param line        the line of the screen it will be drawn on
   */
  tileStarted(column, line) {

  }

  /**
   * Sometimes a mapper does something in the address space 0x6000 - 0x7FFF. Then this method can be used to inform
   * the cartridge that the read/write within the range 0x6000 - 0x7FFF should be done in the mapper, instead of
   * reading/writing to the cartridge program RAM.
   *
   * @returns {boolean} true if the mapper handles address space 0x6000 - 0x7FFF itself, false otherwise
   */
  handlesProgramRAM() {
    return false;
  }

  /**
   * A read of $6000-$7FFF on a board that handles that space itself. Undefined where no register answers, and the
   * address is then read as mapReadByCPU() says.
   */
  readInProgramRAMArea(address) {
    return undefined;
  }

  /**
   * @returns {number} where in PRG RAM an address is, if the mapper has RAM mapped there, otherwise -1
   */
  mapProgramRAM(address) {
    return -1;
  }

  isProgramRAMWritable(address) {
    return true;
  }

  /**
   * Called after a write to the PRG RAM at $6000-$7FFF, for boards with registers in the same place.
   */
  programRAMWritten(address, data) {

  }

  /**
   * A read of $5000-$5FFF. Undefined where the mapper has nothing.
   */
  readRegister(address) {
    return undefined;
  }

  writeRegister(address, data) {

  }

  /**
   * Some mappers watch the writes to the PPU's control (0) and mask (1) registers.
   */
  ppuRegisterWritten(register, data) {

  }

  /**
   * @returns {boolean} true if the mapper decides what each nametable is, see readNameTable() and writeNameTable()
   */
  handlesNameTables() {
    return false;
  }

  readNameTable(address, nameTables) {
    return 0x00;
  }

  writeNameTable(address, data, nameTables) {

  }

  /**
   * Called near the start of lines 0 - 240.
   *
   * @param drawing     true if the line is visible and rendering is enabled
   */
  detectScanline(drawing) {

  }

  mirror() {
    return Mirror.HARDWARE;
  }
}
