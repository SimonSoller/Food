// Speaking instead of typing: one recording at a time, from the tap to a WAV (wav.js). The recording is kept here,
// outside of the views, so that it survives renders. The microphone is off in every way out of 'recording'. What was
// recorded when the app or the screen is left is held until „Fertig“ or „Abbrechen“; nothing of it is sent unasked.
import { MAX_SECONDS, RATE, soundProblem, wavBase64 } from '../wav.js';
import { dialog, h, svg, toast } from './dom.js';

const MUTED_MS = 1500; // a shorter silence of the track is a hiccup
const STOP_MS = 3000; // should the recorder never say that it has stopped
// „Fertig“ comes up where „Sprechen“ was: the second tap of a double tap is not meant for it.
const DOUBLE_TAP_MS = 400;
let tapped = -Infinity; // when „Sprechen“ was
let finger = false; // whether „Fertig“ is being touched: a mouse does not tap twice by accident

/**
 * `owner` is the screen it was started on; `phase`: 'asking' (for the microphone), 'recording', 'held', 'working'.
 * @type {null | { owner: string, phase: string, ms: number, since: number, done: (audio: string) => void,
 *   stream?: MediaStream, recorder?: MediaRecorder, chunks?: Blob[], stopped?: Promise<void>, timer?: number,
 *   muted?: number }}
 */
let take = null;
let redraw = () => {};

export const canRecord = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
/** Whether a recording is under way or held: it would be lost by a reload. */
export const voicePending = () => take !== null;
/** Whether the microphone is on or asked for: the screen stays on then. */
export const listening = () => take?.phase === 'asking' || take?.phase === 'recording';

const release = (stream) => stream?.getTracks().forEach((track) => track.stop());

// Ends the recorder and lets go of the microphone. What was recorded stays in `taken`.
function halt(taken) {
  clearInterval(taken.timer);
  clearTimeout(taken.muted);
  if (taken.phase === 'recording') taken.ms = Date.now() - taken.since;
  try {
    if (taken.recorder && taken.recorder.state !== 'inactive') taken.recorder.stop();
  } catch {
    // Broken off already.
  }
  release(taken.stream);
}

function hold(taken) {
  if (take !== taken || taken.phase !== 'recording') return false;
  halt(taken);
  taken.phase = 'held';
  redraw();
  return true;
}

/** Forgets what is being recorded or held. */
export function cancelVoice() {
  if (!take) return;
  halt(take);
  take = null;
}

/** Before every render, with the screen that is shown: the microphone does not stay on behind another one. */
export function voiceOnScreen(screen) {
  if (!take || take.owner === screen) return;
  if (take.phase === 'asking') take = null;
  else if (take.phase === 'recording') {
    halt(take);
    take.phase = 'held';
    toast('Aufnahme angehalten. Sie wartet dort, wo du sie begonnen hast.');
  }
}

function explain(error) {
  const name = error?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    dialog({
      title: 'Mikrofon nicht erlaubt',
      text: 'Erlaube es in den iPhone-Einstellungen unter Safari bzw. bei der Website oder öffne die App neu. Es geht auch mit der Mikrofontaste der Tastatur.',
      ok: null,
      cancel: 'Schließen',
    });
  } else if (name === 'NotFoundError' || name === 'OverconstrainedError') toast('Ich finde kein Mikrofon.');
  else if (name === 'NotReadableError' || name === 'AbortError') toast('Das Mikrofon benutzt gerade eine andere App.');
  else toast('Die Aufnahme hat nicht geklappt.');
}

export const clock = (ms) => {
  const seconds = Math.min(Math.floor(ms / 1000), MAX_SECONDS);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

function tick(taken) {
  taken.ms = Date.now() - taken.since;
  if (taken.ms >= MAX_SECONDS * 1000) {
    finishVoice();
    return;
  }
  // Only the time changes: no render of the whole screen for it.
  for (const el of document.querySelectorAll('.voice-time')) el.textContent = clock(taken.ms);
}

function begin(taken, stream) {
  taken.stream = stream;
  taken.chunks = [];
  const recorder = new MediaRecorder(stream);
  taken.recorder = recorder;
  taken.stopped = new Promise((done) => { recorder.onstop = () => done(); });
  recorder.ondataavailable = (e) => { if (e.data?.size) taken.chunks.push(e.data); };
  const broken = () => { if (hold(taken)) toast('Die Aufnahme ist abgebrochen.'); };
  recorder.onerror = broken;
  for (const track of stream.getTracks()) {
    track.onended = broken;
    track.onmute = () => { taken.muted = setTimeout(broken, MUTED_MS); };
    track.onunmute = () => clearTimeout(taken.muted);
  }
  recorder.start();
  taken.phase = 'recording';
  taken.since = Date.now();
  taken.timer = setInterval(tick, 250, taken);
}

/**
 * Starts recording for the screen `owner`; `done` gets the WAV after „Fertig“. Call it directly inside the tap: the
 * microphone is asked for before anything is awaited.
 */
export function record(owner, done) {
  if (take) {
    if (take.owner !== owner) toast('Schließ zuerst die angehaltene Aufnahme mit „Fertig“ oder „Abbrechen“ ab.');
    return;
  }
  const taken = { owner, done, phase: 'asking', ms: 0, since: 0 };
  take = taken;
  let asked;
  try {
    asked = navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (error) {
    asked = Promise.reject(error);
  }
  redraw();
  asked.then((stream) => {
    // Cancelled meanwhile, or the app was left before anything was said: off again.
    if (take !== taken || document.visibilityState === 'hidden') {
      release(stream);
      if (take === taken) take = null;
    } else {
      try {
        begin(taken, stream);
      } catch (error) {
        cancelVoice();
        release(stream);
        explain(error);
      }
    }
    redraw();
  }, (error) => {
    if (take !== taken) return;
    take = null;
    redraw();
    explain(error);
  });
}

// Whatever the phone recorded, as samples of one channel at RATE.
async function samplesOf(blob) {
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const decoded = await new Offline(1, 1, RATE).decodeAudioData(await blob.arrayBuffer());
  const mono = new Offline(1, Math.max(1, Math.ceil(decoded.duration * RATE)), RATE);
  const source = mono.createBufferSource();
  source.buffer = decoded;
  source.connect(mono.destination);
  source.start();
  return (await mono.startRendering()).getChannelData(0);
}

const PROBLEMS = {
  short: 'Das war zu kurz. Tippe auf „Sprechen“, rede und dann auf „Fertig“.',
  silent: 'Ich habe nichts gehört. Versuch es noch einmal, etwas näher am Mikrofon.',
  empty: 'Die Aufnahme ist abgebrochen. Bitte noch einmal.',
  unreadable: 'Die Aufnahme konnte nicht gelesen werden. Bitte noch einmal.',
};

/** „Fertig“: turns what was recorded into a WAV and hands it on. */
export async function finishVoice() {
  const taken = take;
  if (!taken || (taken.phase !== 'recording' && taken.phase !== 'held')) return;
  halt(taken);
  taken.phase = 'working';
  redraw();
  let problem = taken.ms < 500 ? 'short' : null;
  let audio = null;
  if (!problem) {
    await Promise.race([taken.stopped, new Promise((done) => setTimeout(done, STOP_MS))]);
    if (take !== taken) return;
    const blob = new Blob(taken.chunks, { type: taken.recorder.mimeType || taken.chunks[0]?.type || '' });
    if (!blob.size) problem = 'empty';
    else {
      try {
        const samples = await samplesOf(blob);
        problem = soundProblem(samples);
        if (!problem) audio = wavBase64(samples);
      } catch {
        problem = 'unreadable';
      }
    }
  }
  if (take !== taken) return;
  take = null;
  if (problem) toast(PROBLEMS[problem]);
  else taken.done(audio);
  redraw();
}

/** Once, at the start. */
export function startVoice(render) {
  redraw = render;
  const left = () => { if (take) hold(take); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') left(); });
  window.addEventListener('pagehide', left);
}

const MIC = 'M12 14.5a3 3 0 0 0 3-3v-5a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3zM6 11a6 6 0 0 0 12 0M12 17v4M9 21h6';

/** „Sprechen“, to be put next to „Foto“; nothing where the phone cannot record. */
export function micButton(onclick, disabled = false) {
  if (!canRecord()) return null;
  const speak = (e) => {
    tapped = e.timeStamp;
    onclick();
  };
  return h('button', { type: 'button', class: 'btn with-icon', disabled, onclick: speak },
    svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'icon' }, svg('path', { d: MIC })), 'Sprechen');
}

const STATES = {
  asking: 'Warte auf das Mikrofon …',
  recording: 'Ich höre zu …',
  held: 'Aufnahme angehalten',
  working: 'Einen Moment …',
};

/** What takes the place of the buttons while the screen `owner` records; null otherwise. */
export function voiceRow(owner) {
  if (take?.owner !== owner) return null;
  const { phase, ms } = take;
  const fertig = (e) => {
    if (!finger || e.timeStamp - tapped >= DOUBLE_TAP_MS) finishVoice();
  };
  // The buttons first, so that they stand where the others were; what is heard is said below them.
  return h('div', { class: 'voice', 'data-key': 'voice' },
    h('div', { class: 'voice-actions' },
      h('button', { type: 'button', class: 'btn', onclick: () => { cancelVoice(); redraw(); } }, 'Abbrechen'),
      (phase === 'recording' || phase === 'held')
        && h('button', {
          type: 'button', class: 'btn primary', onclick: fertig,
          onpointerdown: (e) => { finger = e.pointerType !== 'mouse'; },
        }, 'Fertig')),
    h('p', { class: 'voice-state' },
      h('span', { class: phase === 'recording' ? 'voice-dot live' : 'voice-dot', 'aria-hidden': 'true' }),
      h('span', { role: 'status' }, STATES[phase]),
      phase !== 'asking' && h('span', { class: 'voice-time' }, clock(ms))));
}
