// What the tests of „Sprechen“ share. The fake microphone of Chromium beeps once a second.
import assert from 'node:assert/strict';
import { fakeMicrophone, until } from './helpers.js';

fakeMicrophone();

export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
export const HEARD = 1100; // long enough for a beep

/** Keeps every stream the app gets, to see that each is switched off again. */
export async function watchMicrophone(app) {
  await app.context.addInitScript(() => {
    window.__streams = [];
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (wanted) => {
      const stream = await real(wanted);
      window.__streams.push(stream);
      return stream;
    };
  });
  await app.reload();
}

export const liveTracks = (page) => page.evaluate(() => window.__streams
  .flatMap((stream) => stream.getTracks()).filter((track) => track.readyState === 'live').length);
export const microphoneOff = (app) => until(async () => await liveTracks(app.page) === 0, 'the microphone to be off');

export async function speak(app, ms = HEARD) {
  await app.button('Sprechen').click();
  await app.page.getByText('Ich höre zu …').waitFor();
  await sleep(ms);
}

export const stored = (app, name) => app.db('getAll', name);

/** The recording of a request: one channel at 16 kHz as WAV. Returns its length in seconds. */
export function assertWav(request) {
  const part = request.body.contents[0].parts.at(-1).inlineData;
  assert.equal(part.mimeType, 'audio/wav');
  const file = Buffer.from(part.data, 'base64');
  assert.equal(file.toString('latin1', 0, 4) + file.toString('latin1', 8, 12), 'RIFFWAVE');
  assert.deepEqual([file.readUInt16LE(22), file.readUInt32LE(24), file.readUInt16LE(34)], [1, 16000, 16]);
  assert.equal(file.readUInt32LE(40), file.length - 44);
  return (file.length - 44) / 32000;
}
