'use strict';

const urlParams = new URLSearchParams(window.location.search);
const gameId = urlParams.get('id');
const worker = new Worker('js/emulator.js',{ type: "module" });
let nesWorkletNode;
let apuBacklog = {writes: [], end: 0};    // Writes made before the audio had loaded, null once there is no need to keep any
let audioContext;
let userInteraction = false;
let gameStarted = false;      // Once true, the keys of the controllers belong to the game
let gameKeys = new Set();     // Key codes bound to a controller button

/**
 * |******************|
 * | Initialize Audio |
 * |******************|
 */


/**
 * The control of the canvas is transferred to the NES worker thread as soon as this script runs. As a result, the
 * worker thread takes care of the graphical processing and the player can interact with the interface without noticing
 * too much lag. This has to be the first message to the worker: messages arrive in the order they are sent, and a ROM
 * cannot be run before there is a canvas to draw on. The script is at the end of the body, so the canvas exists.
 */
const canvas = document.getElementById("canvas").transferControlToOffscreen();
worker.postMessage({ canvas: canvas }, [canvas]);

/**
 * The player's settings are kept in local storage. A browser can refuse access to it, for example when site data is
 * blocked, and then they last only until the page is closed.
 */
const unstoredSettings = new Map();     // Those that could not be stored

function readSetting(name) {
  if (unstoredSettings.has(name)) {
    return unstoredSettings.get(name);
  }
  try {
    return localStorage.getItem(name);
  } catch (error) {
    console.warn('Could not read a setting', error);
    return null;
  }
}

function writeSetting(name, value) {
  try {
    localStorage.setItem(name, value);
    unstoredSettings.delete(name);
  } catch (error) {
    console.warn('Could not store a setting', error);
    unstoredSettings.set(name, value);
  }
}

/**
 * The TV system the player has chosen is remembered. The emulator is told at once, so that it applies to every game.
 */
const regionSelect = document.getElementById("region");
regionSelect.value = readSetting('region') ?? 'Auto';
if (regionSelect.selectedIndex < 0) {     // Not one of the choices
  regionSelect.value = 'Auto';
}
let chosenRegion = regionSelect.value;
worker.postMessage({ event: 'region', value: chosenRegion });

/**
 * A game finds out which console it is on when it starts, so a change restarts the one that is running, if the player
 * agrees.
 */
regionSelect.addEventListener('change', () => {
  regionSelect.blur();      // The keys that follow are meant for the game
  if (gameStarted && !confirm('The game has to restart to change the TV system. Restart it now?')) {
    regionSelect.value = chosenRegion;
    return;
  }
  chosenRegion = regionSelect.value;
  writeSetting('region', chosenRegion);
  worker.postMessage({ event: 'region', value: chosenRegion });
});

/**
 * The Audio Context and Audio Source are also initialized straight away.
 */
audioContext = new AudioContext();
if (audioContext.audioWorklet) {
  audioContext.audioWorklet.addModule('js/apu-worklet.js', { credentials: "omit" }).then(() => {
    nesWorkletNode = new AudioWorkletNode(audioContext, "apu-worklet");
    nesWorkletNode.connect(audioContext.destination);
    const source = audioContext.createBufferSource();
    source.buffer = audioContext.createBuffer(2, audioContext.sampleRate, audioContext.sampleRate);
    if (apuBacklog.writes.length > 0) {
      nesWorkletNode.port.postMessage(apuBacklog);    // Their moment has passed, so the APU applies them at once, in order
    }
    apuBacklog = null;
  }).catch(error => {
    apuBacklog = null;      // There will be no sound, so nothing is kept
    console.log(error);
  });
} else {
  // Browsers only offer it over HTTPS or from localhost. Everything but the sound works without it.
  apuBacklog = null;
  document.querySelector('.no-sound').classList.remove('hidden');
}

/**
 * Messages from the emulator say that a game has started or stopped, give an error to show the player, or carry writes to
 * pass on to the APU. The handler is set up straight away, so that an error is not missed while the audio is still loading.
 */
worker.onmessage = function(message) {
  if (message.data.event === 'started') {
    gameStarted = true;
    return;
  }
  if (message.data.event === 'stopped') {
    gameStarted = false;
    return;
  }
  if (message.data.event === 'error') {
    alert(message.data.message);
    document.getElementById("nesfile").value = '';   // The name of a file that could not be run is not shown
    if (!gameStarted && downloadedRom) {
      startButton.classList.remove('hidden');       // Picking the file hid it
    }
    return;
  }
  if (apuBacklog === null) {
    nesWorkletNode?.port?.postMessage(message.data);   // Send address and data to APU
  } else if (message.data.writes) {
    apuBacklog.writes.push(...message.data.writes);
    apuBacklog.end = message.data.end;
    apuBacklog.region = message.data.region;
  } else {
    apuBacklog = {writes: [], end: 0};    // A reset, the writes before it no longer matter
  }
};

/**
 * Loads a game from query parameter 'id' if available.
 */
document.addEventListener("DOMContentLoaded", async (event) => {
  if (gameId) {
    await getRom();
  }
});

/**
 * |*************************|
 * | Handle controller input |
 * |*************************|
 */

/**
 * While a game is played, its keys must not also act on the page, where Space and Enter click whatever has focus. The
 * controller dialog keeps its keyboard handling, and so do browser shortcuts such as Ctrl+R and Alt+Left. An Alt key that
 * is bound to a button does not make a shortcut of the keys pressed with it.
 */
function keepFromPage(event) {
  const altShortcut = event.altKey && !gameKeys.has('AltLeft') && !gameKeys.has('AltRight');
  if (gameStarted && !dialog.open && gameKeys.has(event.code) && !event.ctrlKey && !event.metaKey && !altShortcut) {
    event.preventDefault();
  }
}

const keyUpEventLogger = function(event) {
  keepFromPage(event);      // Some browsers click a button when Space is released
  worker.postMessage({event: 'keyup', value: event.code});

  if (navigator.userActivation.isActive && !userInteraction) {    // A user needs to interact with the page before the audio context can be resumed
    userInteraction = true;
    audioContext.resume();
  }
};

const keyDownEventLogger = function(event) {
  if (dialog.open) {      // Keys pressed in the controller dialog are not meant for the game
    return;
  }
  worker.postMessage({event: 'keydown', value: event.code});
  keepFromPage(event);
};

window.addEventListener("keyup", keyUpEventLogger);
window.addEventListener("keydown", keyDownEventLogger);

/**
 * |**********************|
 * | Handle gamepad input |
 * |**********************|
 */

// The bit of the controller's status word for each of its buttons
const PAD_ACTIONS = {A: 0x80, B: 0x40, Select: 0x20, Start: 0x10, Up: 0x08, Down: 0x04, Left: 0x02, Right: 0x01};

// Which gamepad buttons press them unless the player has chosen others, numbered as in the browser's standard layout.
// Either of the lower and right face buttons is A, and either of the left and upper ones B.
const DEFAULT_PAD_BINDINGS = {A: [0, 1], B: [2, 3], Select: [8], Start: [9], Up: [12], Down: [13], Left: [14], Right: [15]};
const PAD_BUTTON_NAMES = ['Bottom', 'Right', 'Left', 'Top', 'L1', 'R1', 'L2', 'R2', 'Select', 'Start', 'L3', 'R3',
  'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Home'];
const STICK_THRESHOLD = 0.5;                // How far the left stick has to be pushed to count as a direction

const padBindings = [loadPadBindings(0), loadPadBindings(1)];     // For player 1 and player 2
const heldPadButtons = new Map();           // What each gamepad had held down when last read, by its index
const playerPads = [null, null];            // Which gamepad each player has, by its index
let sentPadButtons = [0, 0];                // As last sent to the emulator
let pollingGamepads = false;

/**
 * @returns {object}    the gamepad buttons of each of the player's controller buttons, as saved or else the default ones
 */
function loadPadBindings(player) {
  let saved;
  try {
    saved = JSON.parse(readSetting(`gamepad${player + 1}`));
  } catch (error) {
    console.log(error);
  }
  return Object.fromEntries(Object.entries(DEFAULT_PAD_BINDINGS).map(([action, standard]) => {
    const chosen = saved?.[action];
    return [action, Array.isArray(chosen) && chosen.every(Number.isInteger) ? chosen : standard];
  }));
}

/**
 * @returns {number}    the controller buttons the gamepad holds down. The left stick is always the D-pad.
 */
function gamepadButtons(pad, bindings) {
  let buttons = 0;
  for (const [action, indexes] of Object.entries(bindings)) {
    if (indexes.some(index => pad.buttons[index]?.pressed)) {
      buttons |= PAD_ACTIONS[action];
    }
  }
  const [x = 0, y = 0] = pad.axes;
  if (x <= -STICK_THRESHOLD) {
    buttons |= 0x02;
  } else if (x >= STICK_THRESHOLD) {
    buttons |= 0x01;
  }
  if (y <= -STICK_THRESHOLD) {
    buttons |= 0x08;
  } else if (y >= STICK_THRESHOLD) {
    buttons |= 0x04;
  }
  return buttons;
}

/**
 * Reads the gamepads and tells the emulator if the buttons have changed. The first one to be used is player 1's and the
 * next player 2's. A player whose gamepad is unplugged keeps the place free for it, or for another one.
 *
 * @returns {boolean}   true while a gamepad is connected
 */
function readGamepads() {
  const pads = [...(navigator.getGamepads?.() ?? [])].filter(pad => pad?.connected);
  playerPads.forEach((index, player) => {
    if (!pads.some(pad => pad.index === index)) {
      playerPads[player] = null;
    }
  });
  for (const pad of pads) {
    const free = playerPads.indexOf(null);
    if (free >= 0 && !playerPads.includes(pad.index)) {
      playerPads[free] = pad.index;
    }
  }

  for (const pad of pads) {
    const held = pad.buttons.flatMap((button, index) => button.pressed ? [index] : []);
    const pressed = held.find(index => !heldPadButtons.get(pad.index)?.includes(index));
    heldPadButtons.set(pad.index, held);
    if (dialog.open && pressed !== undefined) {
      bindPadButton(pressed);
    }
  }

  const buttons = playerPads.map((index, player) => {
    const pad = pads.find(candidate => candidate.index === index);
    // Nothing is meant for the game while the dialog is open
    return pad && !dialog.open ? gamepadButtons(pad, padBindings[player]) : 0;
  });
  if (buttons.some((value, player) => value !== sentPadButtons[player])) {
    sentPadButtons = buttons;
    worker.postMessage({ event: 'gamepad', value: buttons });
  }
  return pads.length > 0;
}

/**
 * The browser sends no events for the buttons, so they are read before each screen refresh while there is a gamepad.
 */
function pollGamepads() {
  pollingGamepads = readGamepads();
  if (pollingGamepads) {
    requestAnimationFrame(pollGamepads);
  }
}

// Browsers tell about a gamepad that was already plugged in once one of its buttons is pressed
window.addEventListener('gamepadconnected', () => {
  if (!pollingGamepads) {
    pollGamepads();
  }
});
window.addEventListener('gamepaddisconnected', readGamepads);      // Releases what it was holding

// A key let go while the window is out of focus sends no keyup, so every button is released when focus is lost
window.addEventListener("blur", () => worker.postMessage({ event: 'releaseAll' }));

// That released the gamepads' buttons too. Unlike a key, one still held on return can be read, so all are sent again
window.addEventListener("focus", () => sentPadButtons = [null, null]);

let resumeAudioWhenShown = false;     // True if there was sound to bring back when the page was hidden

/**
 * A hidden page gets no animation frames, so the emulator stands still, but the audio thread would carry on playing the
 * notes it was last given. The audio is therefore suspended along with it. Battery-backed progress is also saved at once
 * when the page is hidden, closed or reloaded.
 */
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    worker.postMessage({ event: 'save' });
    resumeAudioWhenShown ||= audioContext.state === 'running';
    audioContext.suspend();
  } else if (resumeAudioWhenShown) {
    audioContext.resume();
  }
});

/**
 * |**************|
 * | Read NES ROM |
 * |**************|
 */

function readFile(event) {
  try {
    worker.postMessage({event: 'readFile', data: event.target.result});
    audioContext.resume();
  } catch (e) {
    console.log(e);
  }
}

// No change event is sent for the file that is already selected, so the selection is dropped before a new one is made
document.getElementById("nesfile").addEventListener('click', event => event.target.value = '');

/**
 * Performs check if file is NES ROM. If controller configuration is stored in local storage it is sent to the emulator.
 * Otherwise a default configuration is used. Then the input file is read.
 */
document.getElementById("nesfile").addEventListener('change', input => {
  if (!input.target.files.length) {
    alert('No file');
    return;
  }

  sendControllerConfiguration();
  startButton.classList.add('hidden');      // A file picked by the player replaces the downloaded game

  const fileReader = new FileReader();
  fileReader.addEventListener('load', readFile);
  fileReader.readAsArrayBuffer(input.target.files[0]);
});

/**
 * |**************************|
 * | Controller Configuration |
 * |**************************|
 */

const dialog = document.getElementById("dialog");
const showButton = document.querySelector(".show-button");
const closeButton = document.querySelector(".close-button");
const saveButton = document.querySelector(".save-button");

/**
 * Creates an array containing the controller configuration for player 1 and player 2.
 */
function setControllerConfiguration() {
  const controllerConfiguration = [];

  for (const key of keys) {
    controllerConfiguration.push( { button: key.id, value: readSetting(key.id) || key.value } );
  }

  return controllerConfiguration;
}

/**
 * Sends the controller configuration to the emulator and remembers which keys it uses.
 */
function sendControllerConfiguration() {
  const configuration = setControllerConfiguration();
  gameKeys = new Set(configuration.map(({value}) => value));
  worker.postMessage({ event: 'configuration', data: configuration });
}

/**
 * Puts the keys that are in effect in the dialog's fields: the saved ones, or else the default ones.
 */
function showKeyBindings() {
  for (const key of keys) {
    key.value = readSetting(key.id) || key.defaultValue;
  }
}

/**
 * Retrieve controller configuration from local storage. Use default values for buttons if configuration is not found.
 */
showButton.addEventListener("click", () => {
  showKeyBindings();
  chosenPadBindings = structuredClone(padBindings);     // Changes take effect when saved
  showPadBindings();
  worker.postMessage({ event: 'releaseAll' });    // A button held down now is not held in the dialog
  dialog.showModal();
  dialog.classList.remove('hidden');
});

closeButton.addEventListener("click", () => dialog.close());

// Sent however the dialog was closed, also with the Escape key
dialog.addEventListener('close', () => {
  showKeyBindings();      // Drops changes that were not saved
  for (const field of [...keys, ...padFields]) {
    field.classList.remove('missing');
  }
  dialog.classList.add('hidden');
});

/**
 * Do not store configuration if player has left empty input fields when trying to save the controller configuration.
 * Store the controller configuration in local storage if all fields are nonempty, and send it to the emulator so that
 * it also applies to a game that is already running.
 */
saveButton.addEventListener("click", (event) => {
  let missingValue = false;

  for (const key of keys) {
    if (!key.value) {
      missingValue = true;
      key.classList.add('missing');
    }
  }

  for (const field of padFields) {
    if (!field.value) {
      missingValue = true;
      field.classList.add('missing');
    }
  }

  if (missingValue) {
    alert("Missing configuration");
    event.preventDefault();
    return;
  }

  for (const key of keys) {
    if (key.value) {
      writeSetting(key.id, key.value);
    } else {
      writeSetting(key.id, key.defaultValue);
    }
  }

  chosenPadBindings.forEach((bindings, player) => {
    padBindings[player] = bindings;
    writeSetting(`gamepad${player + 1}`, JSON.stringify(bindings));
  });

  sendControllerConfiguration();
  worker.postMessage({ event: 'releaseAll' });    // A button held down now may no longer get its release
  dialog.close();
});

const keys = document.getElementsByClassName('key');
for (const key of keys) {
  key.addEventListener('focus', removeInputCharacter);
  key.addEventListener('focusout', restoreBindingIfEmpty);
  key.addEventListener('keydown', setKeyCode);
  key.addEventListener('keyup', restoreBindingIfKeyCodeMissing);
  key.addEventListener('keyup', bindShift);
}

/**
 * Next to each key's field there is one for the gamepad. While it has focus, the next button pressed on a gamepad is
 * bound to it.
 */
const padFields = [...keys].map(key => {
  const field = document.createElement('input');
  field.type = 'text';
  field.readOnly = true;
  field.className = 'pad';
  field.title = 'Select, then press a button on the gamepad';
  field.player = key.id.endsWith('2') ? 1 : 0;
  field.action = key.id.replace('Arrow', '').replace('2', '');
  field.setAttribute('aria-label', `Player ${field.player + 1} ${field.action}, gamepad button`);
  key.after(field);
  return field;
});

let chosenPadBindings = structuredClone(padBindings);     // As shown in the dialog, not in effect until saved

function showPadBindings() {
  for (const field of padFields) {
    field.value = chosenPadBindings[field.player][field.action]
      .map(index => PAD_BUTTON_NAMES[index] ?? `Button ${index}`).join(', ');
  }
}

/**
 * Binds a gamepad button to the field that has focus, if it is one of the gamepad's, and takes it from the player's
 * other controller buttons.
 */
function bindPadButton(index) {
  const field = document.activeElement;
  if (!padFields.includes(field)) {
    return;
  }
  const bindings = chosenPadBindings[field.player];
  for (const action of Object.keys(bindings)) {
    bindings[action] = bindings[action].filter(other => other !== index);
  }
  bindings[field.action] = [index];
  field.classList.remove('missing');
  showPadBindings();
}

/**
 *  Remove the input character in order to prepare the field for the pressed key's code. The binding is remembered in
 *  case no key is pressed.
 */
function removeInputCharacter(event) {
  event.target.previousBinding = event.target.value;
  event.target.value = '';
}

/**
 *  If input text field is empty when focus is removed, put back the binding it had before.
 */
function restoreBindingIfEmpty(event) {
  event.target.classList.remove('missing');
  if (!event.target.value) {
    event.target.value = event.target.previousBinding;
  }
}

/**
 *  Put back the previous binding if the pressed key has no code.
 */
function restoreBindingIfKeyCodeMissing(event) {
  if (!event.code) {
    event.target.value = event.target.previousBinding;
  }
}

/**
 *  Binds the pressed key to the field. Tab and Escape are left to move between the fields and to close the dialog. Shift
 *  is not bound until it is released, as it may turn out to be the start of Shift+Tab.
 */
function setKeyCode(event) {
  pendingShift = null;
  if (event.code === 'Tab' || event.code === 'Escape') {
    return;
  }
  event.preventDefault();
  if (event.code.startsWith('Shift')) {
    pendingShift = event.code;
  } else {
    bindKey(event.target, event.code);
  }
}

let pendingShift = null;      // A Shift key pressed in a field, not yet bound

function bindShift(event) {
  if (event.code === pendingShift) {
    bindKey(event.target, event.code);
    pendingShift = null;
  }
}

/**
 *  Show key code in input text field.
 */
function bindKey(field, keyCode) {
  removeKeyWhereAlreadyUsed(keyCode);
  field.value = keyCode;
}

/**
 *  Removes the chosen key from other buttons if already in use.
 */
function removeKeyWhereAlreadyUsed(keyCode) {
  for (const key of keys) {
    if (Object.is(key.value, keyCode)) {
      key.value = '';
    }
  }
}



/*************************
 * Load NES ROM from API *
 *************************/

const startButton = document.querySelector(".start-button");    // Start loaded rom

let downloadedRom = null;     // The game named by the 'id' query parameter, waiting for the player to start it

/**
 * Downloads the game named by the 'id' query parameter. It is not run until the player presses "Start Game", as the
 * browser does not allow sound before the player has interacted with the page.
 */
async function getRom() {
    try {
      if (/[\/\\]/.test(gameId)) {      // The id is the name of a file, not a path to one
        throw new Error('The game id is not valid');
      }
      // Encoded, so that characters such as ? and # stay part of the file name
      const url = `https://tnkcekyijuynctkddkwy.supabase.co/storage/v1/object/public/roms//${encodeURIComponent(gameId)}.nes?download`;
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Could not download the game (HTTP ${response.status})`);
      }
      downloadedRom = new Uint8Array(await response.arrayBuffer());     // Waits for the whole file
      if (!document.getElementById("nesfile").files.length) {       // The player may have picked a file meanwhile
        startButton.classList.remove('hidden');
      }
    } catch (error) {
      console.log(error);
      if (!document.getElementById("nesfile").files.length) {       // Not of interest once the player has picked a file
        alert(`Could not load the game: ${error.message}`);
      }
    }
}

startButton.addEventListener('click', () => {
  audioContext.resume();
  sendControllerConfiguration();
  worker.postMessage({ event: 'readFile', data: downloadedRom });
  downloadedRom = null;       // Not offered again, also if it turns out to be damaged
  startButton.classList.add('hidden');
});
