/**
 * The timing of the two kinds of console. PAL consoles (Europe, Australia) have a slower CPU, 50 frames a second, a
 * longer vertical blank and 3.2 instead of 3 PPU dots to a CPU cycle, so their APU has tables of its own.
 */
export const Region = Object.freeze({
  NTSC: {
    name: 'NTSC',
    cpuRate: 1789773,           // CPU cycles a second
    frameRate: 60.0988,
    cpuDivider: 12,             // Master clocks to a CPU cycle
    ppuDivider: 4,              // Master clocks to a PPU dot
    lastScanline: 260,          // The last line of vertical blank, before the pre-render line (-1) comes again
    oddFrameSkip: true,         // Every other frame is one dot shorter while the screen is drawn
    swapEmphasis: false,
    // CPU cycles, for the frame counter next to the CPU
    halfFrame: 14913,
    fourStepPeriod: 29830,
    fiveStepPeriod: 37282,
    // APU cycles (half as many), for the frame sequence in the audio thread
    apuSteps: {first: 3729, second: 7457, third: 11186, fourStep: 14915, fiveStep: 18641},
    // Both in CPU cycles
    noisePeriods: [4, 8, 16, 32, 64, 96, 128, 160, 202, 254, 380, 508, 762, 1016, 2034, 4068],
    dmcRates: [428, 380, 340, 320, 286, 254, 226, 214, 190, 160, 142, 128, 106, 84, 72, 54]
  },
  PAL: {
    name: 'PAL',
    cpuRate: 1662607,
    frameRate: 50.007,
    cpuDivider: 16,
    ppuDivider: 5,
    lastScanline: 310,
    oddFrameSkip: false,
    swapEmphasis: true,         // The red and green emphasis bits of $2001 change places
    halfFrame: 16627,
    fourStepPeriod: 33254,
    fiveStepPeriod: 41566,
    apuSteps: {first: 4157, second: 8314, third: 12470, fourStep: 16627, fiveStep: 20783},
    noisePeriods: [4, 8, 14, 30, 60, 88, 118, 148, 188, 236, 354, 472, 708, 944, 1890, 3778],
    dmcRates: [398, 354, 316, 298, 276, 236, 210, 198, 176, 148, 132, 118, 98, 78, 66, 50]
  }
});
