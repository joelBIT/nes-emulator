import { Region } from "./region.js";
import { Bus } from './bus/bus.js';
import { ppu } from './ppu/ppu.js';
import { cpu } from './cpu/cpu.js';
import { Cartridge } from './cartridge/cartridge.js';
import { Controller } from "./controller.js";
import { gameKey, readSave, writeSave } from './saveStore.js';

const bus = new Bus(cpu, ppu);
const controller1 = new Controller();
const controller2 = new Controller();
const controllerConfiguration = [];
let animationFrameID;
let regionChoice = 'Auto';                // 'Auto' goes by the ROM's header, or a key of Region
let loadedRom;                            // The last game that could be loaded, kept to restart it unless it crashes

let frameDuration = 1000 / Region.NTSC.frameRate;    // Milliseconds per frame, set for each game
const TIMING_SLACK = 2;                   // Milliseconds a screen refresh may come early and still get its frame
let lastTime;
let owed = 0;                             // Elapsed time that has not been emulated yet
let refreshInterval = frameDuration;      // Running average of the milliseconds between screen refreshes

const SAVE_INTERVAL = 1000;               // Milliseconds between checks for unsaved progress
let battery = null;                       // {key, ram, excess} of the running game, if it keeps its progress
let loadCount = 0;                        // Tells a load that another game was chosen while it waited

setInterval(saveProgress, SAVE_INTERVAL);

/**
 * Stores the battery-backed RAM of the running game, if it has changed since it was last stored.
 */
async function saveProgress() {
  if (!battery?.ram.changed) {
    return;
  }
  const {key, ram, excess} = battery;
  ram.changed = false;
  const save = new Uint8Array(ram.data.length + excess.length);    // A copy, as the game keeps writing
  save.set(ram.data);
  save.set(excess, ram.data.length);
  try {
    await writeSave(key, save);
  } catch (error) {
    ram.changed = true;                         // Try again later
    console.warn('Could not save the game', error);
  }
}

/**
 * Called once per screen refresh. Elapsed time, not the refresh rate, decides how many frames are emulated. A screen
 * that refreshes about 60 times a second or more gets at most one per refresh, so every frame is shown (many games
 * flicker sprites on alternate frames), and the frame of an occasional missed refresh is dropped rather than made up,
 * which would make the game lurch forward. Only a screen that is slower on average may get two, of which the last is
 * seen, so that the game does not run in slow motion. This gives full speed down to 30 refreshes per second.
 *
 * @param now   timestamp in milliseconds given by requestAnimationFrame
 */
function tick(now) {
  const elapsed = now - (lastTime ?? now);
  owed += elapsed;
  lastTime = now;
  // A long pause counts as two frames at most, so that it does not pass for a slow screen
  refreshInterval += (Math.min(elapsed, 2 * frameDuration) - refreshInterval) * 0.05;
  const maxFrames = refreshInterval > frameDuration + TIMING_SLACK ? 2 : 1;
  for (let frames = 0; frames < maxFrames && owed >= frameDuration - TIMING_SLACK; frames++) {
    try {
      runFrame();
    } catch (error) {
      stopGame(error);
      return;           // No further frames are requested
    }
    owed -= frameDuration;
  }
  owed = Math.min(owed, frameDuration);    // Forget older debt instead of fast-forwarding
  animationFrameID = requestAnimationFrame(tick);
}

function runFrame() {
  const writes = [];                  // The frame's writes to the APU, each with the CPU cycle it was made on
  do {
    const newWrites = bus.clock();
    if (newWrites.length > 0) {
      writes.push(...newWrites);
    }
  } while (!ppu.isFrameCompleted());
  ppu.frameComplete = false;
  // To the APU via the main thread, also when there are no writes
  postMessage({writes, end: bus.cpuCycle, region: bus.cartridge.region.name});
}

/**
 * Tells the player that the running game cannot go on. Another game can be loaded afterwards.
 */
function stopGame(error) {
  console.error(error);
  loadedRom = undefined;                              // A change of TV system does not bring it back
  postMessage({event: 'stopped'});                    // The page takes its keys back
  postMessage({address: 0x5000, data: 'reset'});      // Silences the notes the APU was last given
  postMessage({event: 'error', message: `The game stopped because of an error: ${error.message ?? error}`});
}

/**
 * Puts a new cartridge into the console and starts it, with the progress saved earlier, if any.
 */
async function loadGame(rom) {
  let cartridge;
  try {
    cartridge = new Cartridge(rom);
  } catch (e) {
    // A worker has no alert(), so the page shows the message. Any game already running carries on.
    postMessage({event: 'error', message: `Could not load the game: ${e.message ?? e}`});
    return;
  }
  if (regionChoice !== 'Auto') {
    cartridge.region = Region[regionChoice];
  }
  loadedRom = rom;
  const load = ++loadCount;
  cancelAnimationFrame(animationFrameID);
  await saveProgress();                 // The game that was running

  let newBattery = null;
  if (cartridge.hasBattery) {
    const key = gameKey(rom);
    try {
      const saved = await readSave(key);
      let excess = new Uint8Array(0);     // Of a save larger than the RAM, kept so that saving does not lose it
      if (saved) {
        const {data} = cartridge.programRAM;
        // A save smaller than the RAM, from when the game was given less of it, is repeated in every bank
        for (let offset = 0; offset < data.length; offset += saved.length) {
          data.set(saved.subarray(0, data.length - offset), offset);
        }
        excess = saved.slice(data.length);
        cartridge.loadTrainer();      // The save replaced it
      }
      newBattery = {key, ram: cartridge.programRAM, excess};
    } catch (error) {
      // Saving is left off, so that an earlier save is not overwritten with an empty one
      console.warn('Could not read the saved game', error);
    }
  }
  if (load !== loadCount) {
    return;
  }
  battery = newBattery;

  postMessage({address: 0x5000, data: 'reset'});      // Reset the APU
  bus.insertCartridge(cartridge);

  if (!bus.hasController()) {
    bus.addController(controller1);
    bus.addController(controller2);
  }
  bus.reset();
  frameDuration = 1000 / cartridge.region.frameRate;
  lastTime = undefined;       // Start timing afresh for the new game
  owed = 0;
  refreshInterval = frameDuration;
  animationFrameID = requestAnimationFrame(tick);
  postMessage({event: 'started'});      // The page gives the keys to the game from here on
}

/**
 * This class is a worker thread handling the communication between the user interface and the NES. Conceptually, this
 * class can be viewed as the NES console. A player puts in a cartridge into the console, or press buttons on a
 * controller. That player interaction with the console is handled in this class. The Bus class is used for
 * communication that takes place within the actual NES console.
 *
 */
self.onmessage = function(message) {
  switch (message.data.event) {
    case 'configuration':
      controllerConfiguration.length = 0;
      controllerConfiguration.push(...message.data.data);
      setControllerButtons();
      break;
    case 'readFile':
      loadGame(new Uint8Array(message.data.data));
      break;
    case 'region':
      if (message.data.value !== regionChoice) {
        regionChoice = message.data.value;
        if (loadedRom) {
          loadGame(loadedRom);
        }
      }
      break;
    case 'save':
      saveProgress();
      break;
    case 'keyup':
      keyUp(message.data.value);
      break;
    case 'keydown':
      keyDown(message.data.value);
      break;
    case 'gamepad':
      controller1.setGamepadButtons(message.data.value[0]);
      controller2.setGamepadButtons(message.data.value[1]);
      break;
    case 'releaseAll':
      controller1.reset();
      controller2.reset();
      break;
    default:
      break;
  }

  if (message.data.canvas) {
    ppu.setContext(message.data.canvas.getContext("2d", { willReadFrequently: true }));
  }
};

function setControllerButtons() {
  controllerConfiguration.forEach((button) => setButton(button));
}

function setButton(button) {
  switch (button.button) {
    case 'A':
      controller1.setA(button.value);
      break;
    case 'B':
      controller1.setB(button.value);
      break;
    case 'Start':
      controller1.setStart(button.value);
      break;
    case 'Select':
      controller1.setSelect(button.value);
      break;
    case 'ArrowUp':
      controller1.setUp(button.value);
      break;
    case 'ArrowDown':
      controller1.setDown(button.value);
      break;
    case 'ArrowLeft':
      controller1.setLeft(button.value);
      break;
    case 'ArrowRight':
      controller1.setRight(button.value);
      break;
    case 'A2':
      controller2.setA(button.value);
      break;
    case 'B2':
      controller2.setB(button.value);
      break;
    case 'Start2':
      controller2.setStart(button.value);
      break;
    case 'Select2':
      controller2.setSelect(button.value);
      break;
    case 'ArrowUp2':
      controller2.setUp(button.value);
      break;
    case 'ArrowDown2':
      controller2.setDown(button.value);
      break;
    case 'ArrowLeft2':
      controller2.setLeft(button.value);
      break;
    case 'ArrowRight2':
      controller2.setRight(button.value);
      break;
  }
}

function keyUp(key) {
  switch (key) {
    case controller1.getA():
      controller1.releaseA();
      break;
    case controller1.getB():
      controller1.releaseB();
      break;
    case controller1.getSelect():
      controller1.releaseSelect();
      break;
    case controller1.getStart():
      controller1.releaseStart();
      break;
    case controller1.getUp():
      controller1.releaseUp();
      break;
    case controller1.getDown():
      controller1.releaseDown();
      break;
    case controller1.getLeft():
      controller1.releaseLeft();
      break;
    case controller1.getRight():
      controller1.releaseRight();
      break;
    case controller2.getA():
      controller2.releaseA();
      break;
    case controller2.getB():
      controller2.releaseB();
      break;
    case controller2.getSelect():
      controller2.releaseSelect();
      break;
    case controller2.getStart():
      controller2.releaseStart();
      break;
    case controller2.getUp():
      controller2.releaseUp();
      break;
    case controller2.getDown():
      controller2.releaseDown();
      break;
    case controller2.getLeft():
      controller2.releaseLeft();
      break;
    case controller2.getRight():
      controller2.releaseRight();
      break;
  }
}

function keyDown(key) {
  switch (key) {
    case controller1.getA():
      controller1.pressA();
      break;
    case controller1.getB():
      controller1.pressB();
      break;
    case controller1.getSelect():
      controller1.pressSelect();
      break;
    case controller1.getStart():
      controller1.pressStart();
      break;
    case controller1.getUp():
      controller1.pressUp();
      break;
    case controller1.getDown():
      controller1.pressDown();
      break;
    case controller1.getLeft():
      controller1.pressLeft();
      break;
    case controller1.getRight():
      controller1.pressRight();
      break;
    case controller2.getA():
      controller2.pressA();
      break;
    case controller2.getB():
      controller2.pressB();
      break;
    case controller2.getSelect():
      controller2.pressSelect();
      break;
    case controller2.getStart():
      controller2.pressStart();
      break;
    case controller2.getUp():
      controller2.pressUp();
      break;
    case controller2.getDown():
      controller2.pressDown();
      break;
    case controller2.getLeft():
      controller2.pressLeft();
      break;
    case controller2.getRight():
      controller2.pressRight();
      break;
  }
}
