/**
 * The CPU cannot read from the audio thread, so everything about the APU that the CPU can observe (the length counters,
 * the frame counter and the DMC's reading of samples) is worked out next to the CPU, see ApuStatus and FrameCounter, and
 * MapperFive for the length counters of the MMC5's channels. The audio thread does not keep its own version of it, but is told what happened, along with the writes to the registers.
 * These are the addresses of those messages, which are above the CPU's address space.
 */
export const ApuEvent = Object.freeze({
  FRAME: 0x10000,         // A step of the frame sequence, data is true if it also clocks the half frame units
  CHANNELS: 0x10001,      // Which length counters are above zero: bit 0 and 1 the squares, 2 triangle, 3 noise
  DMC_SAMPLE: 0x10002,    // The DMC starts to play the byte in data
  CARTRIDGE_CHANNELS: 0x10003,  // As CHANNELS, for the cartridge's sound channels
  SUNSOFT_5B: 0x10004     // A write to the Sunsoft 5B, data is the register in the high byte and the value in the low
});
