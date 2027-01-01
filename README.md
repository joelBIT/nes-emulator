<b><h2>A Nintendo Entertainment System (NES) emulator implemented in JavaScript.</h2></b>

---

# Architecture  
The emulator is plain JavaScript modules with no build step or dependencies. server.js serves the page locally.

## Three threads

- Page (index.js): loads ROM files, reads the keyboard and gamepads, holds the controller and TV system settings, and passes messages along.
- Emulator worker (emulator.js): runs the console and draws to a canvas handed over by the page.
- Audio worklet (apu-worklet.js): generates the sound.
The worker sends each frame's sound register writes, stamped with their CPU cycle, through the page to the audio thread. The audio thread replays them with the same spacing, about 40 ms behind.

## Timing

bus.js connects the parts, and one clock() call is one PPU dot. The CPU runs every third dot on NTSC, or 5 times in 16 dots on PAL. The worker decides how many frames to run from elapsed time, so game speed doesn't depend on the screen's refresh rate.

## Components

- CPU (cpu.js): the 6502, with official and most unofficial instructions, run cycle by cycle, including NMI and IRQ timing.
- PPU (ppu.js): draws dot by dot, with background scrolling, sprite evaluation, sprite zero hit, the register quirks and the decaying open bus.
- APU (js/apu/): two square, triangle, noise and sample channels, plus extra cartridge sound chips. It is split in two: what the CPU can observe (length counters, sample fetches, interrupts) stays in the worker, and waveform generation runs in the audio thread.
- DMA (dma.js): copies sprite data while the CPU waits.
- Cartridge (js/cartridge/): reads iNES and NES 2.0 headers. Each board type is a "mapper" class that handles bank switching and, on some boards, interrupts, nametables or sound.


## Features

- NTSC and PAL, chosen from the ROM header or by hand.
- A long list of mappers (see below).
- Two players, on keyboard or gamepad, with remappable controls.
- Battery saves kept in the browser's IndexedDB, identified by the ROM's content.
- Loading a game by ?id= in the page address, downloaded from online storage.
- Error messages for bad ROMs or crashes.

<br>

---

<br>

## Start the emulator

One way to play on this emulator is to start a local web server using the script <b>server.js</b> that I have included in the root folder. It only needs [Node.js](https://nodejs.org), there is nothing else to install. Run
```console
foo@bar:~$ node server.js
```
from the root folder of the project. Then go to <b>localhost:8080</b> in a browser and load a game. If the page is served to another address over plain HTTP, games play without sound, as browsers only allow it over HTTPS or from localhost.


<br><br>

## Emulator Parts

 💻 <b>CPU</b>
  - All official instructions are implemented
  - The unofficial instructions are implemented, except those that lock up the CPU
  - nestest passes
  - NEStress CPU test passes
  - NES 6502 Timing test passes
  - NES 6502 Branch Timing test passes
    - 1.Branch_Basics.nes :heavy_check_mark:
    - 2.Backward_Branch.nes :heavy_check_mark:
    - 3.Forward_Branch.nes :heavy_check_mark:
  - cpu_dummy_reads test passes
  - cpu_exec_space test passes
    - test_cpu_exec_space_apu.nes :heavy_check_mark:
    - test_cpu_exec_space_ppuio.nes :heavy_check_mark:
  - blargg_nes_cpu_test5 test passes
    - cpu.nes :heavy_check_mark:
    - official.nes :heavy_check_mark:
  - cpu_dummy_writes test passes
    - cpu_dummy_writes_oam.nes :heavy_check_mark:
    - cpu_dummy_writes_ppumem.nes :heavy_check_mark:

<br><br>

<b>🖥️ PPU</b>
- NTSC and PAL timing, chosen by the header of the ROM or with the "TV system" selector on the page (most older PAL dumps do not say in the header)
- NTSC NES PPU tests passes
  - palette_ram.nes :heavy_check_mark:
  - sprite_ram.nes :heavy_check_mark:
  - vbl_clear_time.nes :heavy_check_mark:
  - vram_access.nes :heavy_check_mark:
- NES OAM Read test passes
- NTSC NES PPU Sprite 0 test passes
  - 01.basics.nes :heavy_check_mark:
  - 02.alignment.nes :heavy_check_mark:
  - 03.corners.nes :heavy_check_mark:
  - 04.flip.nes :heavy_check_mark:
  - 05.left_clip.nes :heavy_check_mark:
  - 06.right_edge.nes :heavy_check_mark:
  - 07.screen_bottom.nes :heavy_check_mark:
  - 08.double_height.nes :heavy_check_mark:
  - 09.timing_basics.nes :heavy_check_mark:
  - 10.timing_order.nes :heavy_check_mark:
  - 11.edge_timing.nes :heavy_check_mark:
- ppu_vbl_nmi test passes
  - 01-vbl_basics.nes :heavy_check_mark:
  - 02-vbl_set_time.nes :heavy_check_mark:
  - 03-vbl_clear_time.nes :heavy_check_mark:
  - 04-nmi_control.nes :heavy_check_mark:
  - 05-nmi_timing.nes :heavy_check_mark:
  - 06-suppression.nes :heavy_check_mark:
  - 07-nmi_on_timing.nes :heavy_check_mark:
  - 08-nmi_off_timing.nes :heavy_check_mark:
  - 09-even_odd_frames.nes :heavy_check_mark:
  - 10-even_odd_timing.nes :heavy_check_mark:
- ppu_sprite_overflow test passes
  - 01-basics.nes :heavy_check_mark:
  - 02-details.nes :heavy_check_mark:
  - 03-timing.nes :heavy_check_mark:
  - 04-obscure.nes :heavy_check_mark:
  - 05-emulator.nes :heavy_check_mark:
-  ppu_read_buffer test passes
-  ppu_open_bus test passes
  
<br><br>

:musical_note:  <b>APU</b>
  - All five channels (Square1, Square2, Triangle, Noise, DMC) are implemented
  - apu_test passes
    - 1-len_ctr.nes :heavy_check_mark:
    - 2-len_table.nes :heavy_check_mark:
    - 3-irq_flag.nes :heavy_check_mark:
    - 4-jitter.nes :heavy_check_mark:
    - 5-len_timing.nes :heavy_check_mark:
    - 6-irq_flag_timing.nes :heavy_check_mark:
    - 7-dmc_basics.nes :heavy_check_mark:
    - 8-dmc_rates.nes :heavy_check_mark:
  - blargg_apu_2005.07.30 test passes
    - 01.len_ctr.nes :heavy_check_mark:
    - 02.len_table.nes :heavy_check_mark:
    - 03.irq_flag.nes :heavy_check_mark:
    - 04.clock_jitter.nes :heavy_check_mark:
    - 05.len_timing_mode0.nes :heavy_check_mark:
    - 06.len_timing_mode1.nes :heavy_check_mark:
    - 07.irq_flag_timing.nes :heavy_check_mark:
    - 08.irq_timing.nes :heavy_check_mark:
    - 09.reset_timing.nes :heavy_check_mark:
    - 10.len_halt_timing.nes :heavy_check_mark:
    - 11.len_reload_timing.nes :heavy_check_mark:

<br><br>

🔌<b>Interrupts</b>
- NTSC NES MMC3 IRQ Counter test passes
  - 1.Clocking.nes :heavy_check_mark:
  - 2.Details.nes :heavy_check_mark:
  - 3.A12_clocking.nes :heavy_check_mark:
  - 4.Scanline_timing.nes :heavy_check_mark:
  - 6.MMC3_rev_B.nes :heavy_check_mark:
- cpu_interrupts_v2 test passes
  - 1-cli_latency.nes :heavy_check_mark:
  - 2-nmi_and_brk.nes :heavy_check_mark:
  - 3-nmi_and_irq.nes :heavy_check_mark:
  - 4-irq_and_dma.nes :heavy_check_mark:
  - 5-branch_delays_irq.nes :heavy_check_mark:
  
<br><br>

 <b><img width="20" height="20" alt="image" src="https://github.com/user-attachments/assets/f84d151a-cfbc-4422-9f61-72a9ea307bdb" />Cartridge</b>
  - Most of the available NES games can be played on this emulator
  - Battery-backed SRAM chip supported
  - Implemented mappers are:
      - Mapper 0: NROM
      - Mapper 1: MMC1
      - Mapper 2: UxROM
      - Mapper 3: CNROM
      - Mapper 4: MMC3
      - Mapper 5: MMC5 (without the PCM read mode of its sound)
      - Mapper 7: AxROM
      - Mapper 9: MMC2
      - Mapper 10: MMC4
      - Mapper 11: Color Dreams
      - Mapper 13: CPROM
      - Mapper 16: Bandai FCG and LZ93D50
      - Mapper 18: Jaleco SS 88006 (without its sample player)
      - Mapper 19: Namco 129 and 163
      - Mapper 21: Konami VRC4a and VRC4c
      - Mapper 22: Konami VRC2a
      - Mapper 23: Konami VRC2b and VRC4e
      - Mapper 24: Konami VRC6a
      - Mapper 25: Konami VRC2c, VRC4b and VRC4d
      - Mapper 26: Konami VRC6b
      - Mapper 30: UNROM 512 (without flash saving)
      - Mapper 31: NSF-style 4 KB banking
      - Mapper 32: Irem G-101
      - Mapper 33: Taito TC0190
      - Mapper 34: BNROM and NINA-001
      - Mapper 37: NES-ZZ, three games on an MMC3
      - Mapper 47: NES-QJ, two games on an MMC3
      - Mapper 48: Taito TC0690
      - Mapper 64: Tengen RAMBO-1
      - Mapper 65: Irem H3001
      - Mapper 66: GxROM
      - Mapper 67: Sunsoft-3
      - Mapper 68: Sunsoft-4
      - Mapper 69: JxROM (Sunsoft FME-7, with the sound of the 5B)
      - Mapper 70: Bandai 74161
      - Mapper 71: Camerica and Codemasters
      - Mapper 72: Jaleco JF-17 (without its sample player)
      - Mapper 73: Konami VRC3
      - Mapper 74: Waixing MMC3 with CHR RAM
      - Mapper 75: Konami VRC1
      - Mapper 76: Namcot 3446
      - Mapper 77: Irem, Napoleon Senki
      - Mapper 78: Holy Diver and Uchuusen
      - Mapper 79: NINA-03 and NINA-06
      - Mapper 80: Taito X1-005
      - Mapper 82: Taito X1-017
      - Mapper 85: Konami VRC7
      - Mapper 86: Jaleco JF-13 (without its sample player)
      - Mapper 87: Jaleco and Konami CHR switching
      - Mapper 88: Namcot 3443
      - Mapper 89: Sunsoft-2 on Sunsoft-3
      - Mapper 92: Jaleco JF-19 (without its sample player)
      - Mapper 93: Sunsoft-2 on Sunsoft-3R
      - Mapper 94: HVC-UN1ROM
      - Mapper 95: Namcot 3425
      - Mapper 96: Oeka Kids (not playable, as its drawing tablet is not supported)
      - Mapper 97: Irem TAM-S1
      - Mapper 101: Jaleco JF-10
      - Mapper 105: NES-EVENT
      - Mapper 113: HES NTD-8
      - Mapper 118: TxSROM (TKSROM and TLSROM)
      - Mapper 119: TQROM
      - Mapper 140: Jaleco JF-11 and JF-14
      - Mapper 148: Sachen SA-008-A and Tengen 800008
      - Mapper 151: Konami VRC1 on the Vs. System (without its coin slot)
      - Mapper 152: Bandai 74161 with screen select
      - Mapper 153: Bandai LZ93D50 with PRG RAM
      - Mapper 154: Namcot 3453
      - Mapper 155: MMC1A
      - Mapper 158: Tengen 800037
      - Mapper 159: Bandai LZ93D50 with a 128 byte EEPROM
      - Mapper 172: JV001
      - Mapper 180: UxROM with the first bank fixed
      - Mapper 184: Sunsoft-1
      - Mapper 185: CNROM with copy protection
      - Mapper 206: DxROM (Namco 108)
      - Mapper 207: Taito X1-005, Fudou Myouou Den
      - Mapper 210: Namco 175 and 340
      - Mapper 225: ET-4310 and K-1010 multicarts
      - Mapper 226: 76-in-1 and 42-in-1 multicarts
      - Mapper 228: Active Enterprises
      - Mapper 232: Camerica and Codemasters Quattro
      - Mapper 246: G0151-1
      - Mapper 552: Taito X1-017, correct program bank order

<br><br>
        
<img src="./images/smb.png" width=400>  <img src="./images/batmanjoker.png" width="400">

<img src="./images/battletoadsdoubledragon.png" width="400"> <img src="./images/ducktales.png" width="400">

<img src="./images/megaman2.png" width="400"> <img src="./images/smb3.png" width="400">




<br><br>
:video_game: <b>Controls</b>
- Support for controller 1 and 2
- Gamepads are supported: the first one used is controller 1 and the next is controller 2. The D-pad or left stick moves, the lower or right face button is A, the left or upper one is B, and Select and Start are the pad's own.
- It is possible to configure controller 1 and 2, both keys and gamepad buttons (configuration is stored in local storage)
- read_joy3 tests passes :heavy_check_mark:
  - count_errors.nes :heavy_check_mark:
  - count_errors_fast.nes :heavy_check_mark:
  - test_buttons.nes :heavy_check_mark:
  - thorough_test.nes :heavy_check_mark:

<table>
<tr><th>Controller 1 </th><th>Controller 2</th></tr>
<tr><td>

|Input | Keyboard Key(s)|
|--|--|
|Up | Arrow Up |
|Down | Arrow Down |
|Left | Arrow Left |
|Right | Arrow Right |
| A     |	X               |
 | B	    | Z               |
 | Select|	A               |
 | Start	| S            |

</td><td>

|Input|Keyboard Key(s)| 
|--|--|
|Up|U|
 | Down    	| J          |
| Left    	| H          |
| Right    	| K          |
 | A     |	G               |
 | B	    | F               |
 | Select|	R               |
 | Start	| T            |

</td></tr> </table>





