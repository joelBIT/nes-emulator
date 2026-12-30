import { MapperSeventyFive } from "./mapper75.js";
import { Mirror } from "../../mirror.js";

/**
 * Mapper 151 was meant for the Vs. System games on Konami's VRC1. It is Mapper 75 with the mirroring wired on the board.
 * The Vs. System's coin slot and switches are not implemented.
 *
 * Example games:
 *
 * Vs. The Goonies
 * Vs. Gradius
 */
export class MapperOneHundredFiftyOne extends MapperSeventyFive {
  id = 151;

  constructor(programBanks, characterBanks) {
    super(programBanks, characterBanks);
  }

  mirror() {
    return Mirror.HARDWARE;
  }
}
