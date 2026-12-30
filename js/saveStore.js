/**
 * Keeps battery-backed cartridge RAM in IndexedDB, so that saved games survive a reload of the page.
 */
const DATABASE = 'nes-emulator';
const STORE = 'saves';

let database;

function open() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database;
}

/**
 * Identifies a game by its content (FNV-1a hash and length), whatever the file is called.
 */
export function gameKey(rom) {
  let hash = 0x811C9DC5;
  for (const byte of rom) {
    hash = Math.imul(hash ^ byte, 0x01000193);
  }
  return `${(hash >>> 0).toString(16).padStart(8, '0')}-${rom.length}`;
}

/**
 * @returns {Promise<Uint8Array|undefined>}   the saved RAM, or undefined if the game has not been saved
 */
export async function readSave(key) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE).objectStore(STORE).get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function writeSave(key, data) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, 'readwrite');
    transaction.objectStore(STORE).put(data, key);
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
  });
}
