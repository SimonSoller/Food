// A recording as the only form of sound Google is sure to read: 16 kHz, one channel, 16 bit WAV, as base64. Pure:
// the samples come from the caller (ui/voice.js decodes what the phone recorded).

export const RATE = 16000;
export const MAX_SECONDS = 60; // of one recording
const MAX_JOINED_SECONDS = 2 * MAX_SECONDS; // two recordings that wait to be read together
const MIN_SECONDS = 0.5;
const WINDOW = RATE / 10;
const QUIET = 0.004; // RMS of the loudest tenth of a second; speech is far above it
const HEADER = 44;

/** Why this is not worth sending: 'short', 'silent', or null. @param {Float32Array} samples at RATE */
export function soundProblem(samples) {
  if (samples.length < MIN_SECONDS * RATE) return 'short';
  for (let start = 0; start < samples.length; start += WINDOW) {
    const end = Math.min(start + WINDOW, samples.length);
    let sum = 0;
    for (let i = start; i < end; i += 1) sum += samples[i] * samples[i];
    if (Math.sqrt(sum / (end - start)) > QUIET) return null;
  }
  return 'silent';
}

// An empty WAV of `size` bytes of samples.
function container(size) {
  const bytes = new Uint8Array(HEADER + size);
  const view = new DataView(bytes.buffer);
  const word = (at, text) => [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF');
  view.setUint32(4, HEADER - 8 + size, true);
  word(8, 'WAVE');
  word(12, 'fmt ');
  view.setUint32(16, 16, true); // length of this block
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // channels
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true); // bytes per second
  view.setUint16(32, 2, true); // bytes per sample
  view.setUint16(34, 16, true); // bits
  word(36, 'data');
  view.setUint32(40, size, true);
  return { bytes, view };
}

function base64(bytes) {
  let text = '';
  // In pieces: a call takes only so many arguments.
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

/** At most MAX_SECONDS of the samples (-1 to 1, louder is clipped). @param {Float32Array} samples at RATE */
export function wavBase64(samples) {
  const count = Math.min(samples.length, MAX_SECONDS * RATE);
  const { bytes, view } = container(count * 2);
  for (let i = 0; i < count; i += 1) {
    const value = Math.max(-1, Math.min(1, samples[i] || 0));
    view.setInt16(HEADER + i * 2, Math.round(value < 0 ? value * 0x8000 : value * 0x7fff), true);
  }
  return base64(bytes);
}

/** How long a recording of wavBase64() is. */
export const wavSeconds = (wav) => Math.max(0, wav.length / 4 * 3 - (wav.endsWith('==') ? 2 : wav.endsWith('=') ? 1 : 0) - HEADER)
  / 2 / RATE;

const sound = (wav) => Uint8Array.from(atob(wav), (c) => c.charCodeAt(0)).subarray(HEADER);

/** Two WAVs of wavBase64() in a row; either may be missing. Null without any. */
export function joinWav(first, second) {
  if (!first || !second) return first || second || null;
  const parts = [sound(first), sound(second)];
  const size = Math.min(parts[0].length + parts[1].length, MAX_JOINED_SECONDS * RATE * 2);
  const { bytes } = container(size);
  bytes.set(parts[0].subarray(0, size), HEADER);
  bytes.set(parts[1].subarray(0, Math.max(0, size - parts[0].length)), HEADER + Math.min(parts[0].length, size));
  return base64(bytes);
}
