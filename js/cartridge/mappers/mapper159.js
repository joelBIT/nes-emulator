import { MapperSixteen } from "./mapper16.js";
import { I2cEeprom } from "../memory/i2cEeprom.js";

/**
 * Mapper 159 is Bandai's LZ93D50 board with the smaller X24C01 serial EEPROM (128 bytes). It is otherwise the same as
 * submapper 5 of Mapper 16.
 *
 * Example games:
 *
 * Dragon Ball Z: Kyoushuu! Saiya-jin
 * Magical Taruruuto-kun: Fantastic World!!
 * SD Gundam Gaiden - Knight Gundam Monogatari
 */
export class MapperOneHundredFiftyNine extends MapperSixteen {
  id = 159;

  constructor(programBanks, characterBanks, programRAM) {
    super(programBanks, characterBanks, 5);
    this.eeprom = new I2cEeprom(programRAM, true);
  }

}
