<b><h2>A Nintendo Entertainment System (NES) emulator implemented in JavaScript.</h2></b>

<br>

One way to play on this emulator is to start a local web server using the script <b>server.js</b> that I have included in the root folder. It only needs [Node.js](https://nodejs.org), there is nothing else to install. Run
```console
foo@bar:~$ node server.js
```
from the root folder of the project. Then go to <b>localhost:8080</b> in a browser and load a game. If the page is served to another address over plain HTTP, games play without sound, as browsers only allow it over HTTPS or from localhost.


<br><br>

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
- Implemented as NTSC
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
      - Mapper 19: Namco 129 and 163
      - Mapper 33: Taito TC0190
      - Mapper 34: BNROM and NINA-001
      - Mapper 37: NES-ZZ, three games on an MMC3
      - Mapper 47: NES-QJ, two games on an MMC3
      - Mapper 48: Taito TC0690
      - Mapper 66: GxROM
      - Mapper 68: Sunsoft-4
      - Mapper 69: JxROM
      - Mapper 71: Camerica and Codemasters
      - Mapper 74: Waixing MMC3 with CHR RAM
      - Mapper 76: Namcot 3446
      - Mapper 79: NINA-03 and NINA-06
      - Mapper 80: Taito X1-005
      - Mapper 82: Taito X1-017
      - Mapper 87: Jaleco and Konami CHR switching
      - Mapper 118: TxSROM (TKSROM and TLSROM)
      - Mapper 119: TQROM
      - Mapper 140: Jaleco JF-11 and JF-14
      - Mapper 180: UxROM with the first bank fixed
      - Mapper 185: CNROM with copy protection
      - Mapper 206: DxROM (Namco 108)
      - Mapper 207: Taito X1-005, Fudou Myouou Den
      - Mapper 210: Namco 175 and 340
      - Mapper 225: ET-4310 and K-1010 multicarts
      - Mapper 226: 76-in-1 and 42-in-1 multicarts
      - Mapper 228: Active Enterprises
      - Mapper 232: Camerica and Codemasters Quattro
      - Mapper 552: Taito X1-017, correct program bank order

<br><br>
        
<img src="./images/smb.png" width=400>  <img src="./images/batmanjoker.png" width="400">

<img src="./images/battletoadsdoubledragon.png" width="400"> <img src="./images/ducktales.png" width="400">

<img src="./images/megaman2.png" width="400"> <img src="./images/smb3.png" width="400">




<br><br>
:video_game: <b>Controls</b>
- Support for controller 1 and 2
- It is possible to configure controller 1 and 2 (configuration is stored in local storage)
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





