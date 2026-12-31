// Pictures of meals: made small before anything is done with them. Drawing them anew leaves out where and with what
// they were taken.
import { getRecord } from '../db.js';

const STORE_EDGE = 1024; // what is kept
export const MEAL_EDGE = 1024; // what is sent for a meal; to be measured before it is raised
export const LABEL_EDGE = 1600; // a table of values has small print; it is not stored
const QUALITY = 0.8;
export const MAX_PICTURES = 6;

const shrinking = new Set();
/** Resolves once no picture is being made small any more, and what waits for it has run. */
export async function picturesDone() {
  await Promise.allSettled([...shrinking]);
  await new Promise((done) => setTimeout(done, 0));
}

// Larger ones than what is stored, by the stored picture, as long as the app runs: after a restart the stored is sent.
const larger = new Map();
/** The pictures of a meal as they are sent. */
export const toSend = (images) => images.map((image) => larger.get(image) ?? image);

/**
 * The picture as base64 JPEG, at most `store` px on its long edge. With a larger `send` a second one is kept for
 * toSend().
 */
export function shrink(file, { send = MEAL_EDGE, store = STORE_EDGE } = {}) {
  const made = small(file, send, store);
  shrinking.add(made);
  const gone = () => shrinking.delete(made);
  made.then(gone, gone);
  return made;
}

async function small(file, send, store) {
  const url = URL.createObjectURL(file);
  try {
    // An <img> turns the picture the way its orientation says, also where createImageBitmap does not.
    const image = new Image();
    image.src = url;
    await image.decode();
    const long = Math.max(image.naturalWidth, image.naturalHeight);
    const stored = draw(image, Math.min(1, store / long));
    if (send > store && long > store) {
      larger.set(stored, draw(image, Math.min(1, send / long)));
      // Old phones are short of memory.
      for (const old of [...larger.keys()].slice(0, -MAX_PICTURES)) larger.delete(old);
    }
    return stored;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function draw(image, scale) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  const data = canvas.toDataURL('image/jpeg', QUALITY).split(',')[1];
  canvas.width = 0; // iOS counts the memory of every canvas until it is collected
  return data;
}

/** Opens camera or library. Call it directly inside the tap, with no await before. */
export function pickPictures(onFiles) {
  pick({ id: 'picture-input', accept: 'image/*', multiple: true }, onFiles);
}

/** Opens the file picker of the phone, likewise inside the tap. */
export function pick({ id, accept, multiple }, onFiles) {
  document.getElementById(id)?.remove();
  const input = document.createElement('input');
  Object.assign(input, { type: 'file', id, accept, multiple: !!multiple, className: 'sr-only', tabIndex: -1 });
  input.setAttribute('aria-hidden', 'true');
  input.onchange = () => {
    const files = [...input.files];
    input.remove();
    if (files.length) onFiles(files);
  };
  document.body.append(input);
  input.click();
}

const loaded = new Map(); // id -> base64 JPEGs, [] while loading or if it is gone; the last used at the end
const KEPT_IN_MEMORY = 5; // records: pictures are large, and there may be thousands

/** After they were deleted. */
export const forgetPictures = (ids) => { for (const id of ids) loaded.delete(id); };

/** The stored pictures of an id, as far as loaded; renders again once they are. */
export function picturesOf(app, id) {
  if (!loaded.has(id)) {
    loaded.set(id, []);
    getRecord('photos', id).then((record) => {
      if (!record || !loaded.has(id)) return;
      loaded.set(id, record.images);
      app.render();
    }, () => loaded.delete(id));
  }
  const images = loaded.get(id);
  loaded.delete(id);
  loaded.set(id, images);
  for (const old of [...loaded.keys()].slice(0, -KEPT_IN_MEMORY)) loaded.delete(old);
  return images;
}
