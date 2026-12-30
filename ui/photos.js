// Pictures of meals: made small before anything is done with them. Drawing them anew leaves out where and with what
// they were taken.
import { getRecord } from '../db.js';

const MAX_EDGE = 1024;
const QUALITY = 0.8;
export const MAX_PICTURES = 6;

const shrinking = new Set();
/** Resolves once no picture is being made small any more, and what waits for it has run. */
export async function picturesDone() {
  await Promise.allSettled([...shrinking]);
  await new Promise((done) => setTimeout(done, 0));
}

/** The picture as base64 JPEG, at most 1024 px on its long edge. */
export function shrink(file) {
  const made = small(file);
  shrinking.add(made);
  const gone = () => shrinking.delete(made);
  made.then(gone, gone);
  return made;
}

async function small(file) {
  const url = URL.createObjectURL(file);
  try {
    // An <img> turns the picture the way its orientation says, also where createImageBitmap does not.
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, MAX_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', QUALITY).split(',')[1];
  } finally {
    URL.revokeObjectURL(url);
  }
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
