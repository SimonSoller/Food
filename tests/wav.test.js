import assert from 'node:assert/strict';
import { test } from 'node:test';
import { joinWav, MAX_SECONDS, RATE, soundProblem, wavBase64 } from '../wav.js';

const tone = (seconds, level = 0.3) => Float32Array.from({ length: Math.round(seconds * RATE) },
  (_, i) => level * Math.sin((2 * Math.PI * 440 * i) / RATE));
const bytes = (wav) => Buffer.from(wav, 'base64');
const data = (wav) => bytes(wav).subarray(44);

test('a mono 16 bit WAV at 16 kHz', () => {
  const file = bytes(wavBase64(tone(1)));
  assert.equal(file.toString('latin1', 0, 4), 'RIFF');
  assert.equal(file.toString('latin1', 8, 16), 'WAVEfmt ');
  assert.equal(file.toString('latin1', 36, 40), 'data');
  assert.equal(file.length, 44 + 2 * RATE);
  assert.equal(file.readUInt32LE(4), file.length - 8);
  assert.equal(file.readUInt32LE(16), 16);
  assert.deepEqual([file.readUInt16LE(20), file.readUInt16LE(22)], [1, 1]);
  assert.deepEqual([file.readUInt32LE(24), file.readUInt32LE(28)], [16000, 32000]);
  assert.deepEqual([file.readUInt16LE(32), file.readUInt16LE(34)], [2, 16]);
  assert.equal(file.readUInt32LE(40), 2 * RATE);
});

test('louder than full is clipped, and no more than 60 seconds', () => {
  const file = data(wavBase64(Float32Array.from([2, -2, 0, 1, -1, NaN])));
  assert.deepEqual(Array.from({ length: 6 }, (_, i) => file.readInt16LE(i * 2)), [32767, -32768, 0, 32767, -32768, 0]);
  assert.equal(data(wavBase64(tone(MAX_SECONDS + 2))).length, MAX_SECONDS * RATE * 2);
});

test('too short or practically silent', () => {
  assert.equal(soundProblem(tone(0.4)), 'short');
  assert.equal(soundProblem(new Float32Array(0)), 'short');
  assert.equal(soundProblem(new Float32Array(RATE * 2)), 'silent');
  assert.equal(soundProblem(tone(2, 0.002)), 'silent');
  assert.equal(soundProblem(tone(0.5, 0.03)), null);
  // One short word in a long silence counts.
  const word = new Float32Array(RATE * 10);
  word.set(tone(0.3), RATE * 4);
  assert.equal(soundProblem(word), null);
});

test('two recordings in a row, at most two minutes', () => {
  const one = wavBase64(tone(1));
  const two = wavBase64(tone(2, 0.1));
  const both = bytes(joinWav(one, two));
  assert.equal(both.readUInt32LE(40), 6 * RATE);
  assert.ok(both.subarray(44).equals(Buffer.concat([data(one), data(two)])));
  assert.equal(joinWav(null, one), one);
  assert.equal(joinWav(one, undefined), one);
  assert.equal(joinWav(undefined, null), null);
  const long = wavBase64(tone(MAX_SECONDS));
  assert.equal(data(joinWav(joinWav(long, long), one)).length, 2 * MAX_SECONDS * RATE * 2);
});
