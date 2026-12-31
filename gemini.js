// Requests to Google's Gemini API with the user's own key: an answer that is waited for (generateContent), one that
// is computed in the background and fetched later (Interactions API), and a free test of the key. What is asked is in
// tasks.js, the limits in quota.js. No DOM; `fetch` can be passed in. The key goes only into its header, never into
// the address or an error text.
//
// Never send the header Api-Revision of Google's examples: its CORS preflight refuses it (403). The shape of an
// interaction is therefore not fixed, and both known ones are read.

export const BASE = 'https://generativelanguage.googleapis.com/v1beta';
const TIMEOUT_MS = 30000; // for a request that only asks or drops
const START_TIMEOUT_MS = 60000; // the free queue may already hold what is being started
const GENERATE_TIMEOUT_MS = 15000; // somebody is waiting
const MEDIA_TIMEOUT_MS = 30000; // and longer for pictures and a recording: much to send on a slow network
const MAX_OUTPUT_TOKENS = 32768; // only a safety limit: thinking counts towards it

const TEXTS = {
  key: 'Google lehnt den Schlüssel ab. Prüfe ihn unter „Mehr“.',
  region: 'Google bietet die kostenlose Stufe für dieses Konto oder Land nicht an.',
  offline: 'Keine Verbindung zu Google.',
  quota: 'Das kostenlose Kontingent ist gerade aufgebraucht. Versuch es später noch einmal.',
  model: 'Google bietet das Modell nicht mehr an.',
  overloaded: 'Google ist gerade überlastet. Versuch es in ein paar Minuten noch einmal.',
  timeout: 'Google hat zu lange gebraucht. Versuch es später noch einmal.',
  busy: 'Google antwortet gerade nicht. Versuch es später noch einmal.',
  aborted: 'Abgebrochen.',
};

export class GeminiError extends Error {
  /**
   * @param {keyof typeof TEXTS} kind
   * @param {number} requests how many requests reached Google and so count against the quota
   */
  constructor(kind, requests = 0) {
    super(TEXTS[kind]);
    this.kind = kind;
    this.requests = requests;
  }
}

/**
 * Why a request brought nothing: `kind` for what to do about it, `result` in our own words, with Google's status
 * number or code word. `lost`: it may have gone through, but its answer cannot be had.
 * @typedef {{ kind: 'overloaded' | 'quota' | 'lost' | 'busy', result: string }} Failure
 */

export const LOST = { kind: 'lost', result: 'keine Antwort' };
const RESULTS = {
  overloaded: 'überlastet', quota: 'Tageskontingent aufgebraucht', lost: LOST.result, busy: 'Antwort unbrauchbar',
};
// Of what Google says only a status number or a code word is passed on, never its messages.
function failure(kind, code, result = RESULTS[kind]) {
  const said = typeof code === 'number' || /^[a-z_]{1,40}$/i.test(code ?? '') ? ` (${String(code).toLowerCase()})` : '';
  return { kind, result: result + said };
}

/** The one error to report for several failures: the one that helps most to say. @param {string[]} kinds */
export function failureError(kinds) {
  const kind = [['overloaded', 'overloaded'], ['lost', 'timeout'], ['quota', 'quota']]
    .find(([failure]) => kinds.includes(failure))?.[1];
  return new GeminiError(kind ?? 'busy');
}

/** Anything else would make fetch throw, with the key in its message. */
export const isKey = (key) => /^[\x21-\x7e]+$/.test(key);

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const list = (value) => (Array.isArray(value) ? value : []);
const texts = (parts) => list(parts).filter((part) => !part?.thought && typeof part?.text === 'string')
  .map((part) => part.text).join('');

// The object in the text of an answer, or null. Some models put it in a fence.
function answerValue(text) {
  const value = parseJson(text.trim().replace(/^```(?:json)?|```$/gi, ''));
  return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
}

// A finished interaction has its text in `steps` of the model's output or in the older `outputs`.
function interactionText(interaction) {
  const steps = list(interaction?.steps).filter((step) => step?.type === 'model_output');
  const parts = steps.length ? steps.flatMap((step) => list(step.content)) : list(interaction?.outputs);
  return texts(parts.filter((part) => part?.type === 'text'));
}

// One request. Throws if nothing came back; AbortSignal.timeout is newer than the oldest iOS of the app.
async function send(key, path, { fetch = (...args) => globalThis.fetch(...args), signal, timeout = TIMEOUT_MS,
  method = 'GET', body, keepalive = false } = {}) {
  if (!isKey(key)) throw new GeminiError('key');
  if (signal?.aborted) throw new GeminiError('aborted');
  const controller = new AbortController();
  let late = false;
  const timer = setTimeout(() => { late = true; controller.abort(); }, timeout);
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort);
  const headers = { 'x-goog-api-key': key, ...(body && { 'content-type': 'application/json' }) };
  try {
    const response = await fetch(BASE + path, {
      method, headers, body: body && JSON.stringify(body), signal: controller.signal, ...(keepalive && { keepalive }),
    });
    return { ok: response.ok, status: response.status, body: parseJson(await response.text()) };
  } catch {
    // The message of fetch is dropped: it could quote what was sent.
    if (signal?.aborted) throw new GeminiError('aborted', 1);
    throw late ? new GeminiError('timeout', 1) : new GeminiError('offline');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

// What asking again cannot help with.
function refusal({ status, body }) {
  const details = body?.error?.details;
  if (status === 401 || status === 403 || body?.error?.code === 'authentication'
    || (Array.isArray(details) && details.some((d) => d?.reason === 'API_KEY_INVALID'))) return new GeminiError('key', 1);
  if (status === 400 && (body?.error?.status === 'FAILED_PRECONDITION' || body?.error?.code === 'failed_precondition')) {
    return new GeminiError('region', 1);
  }
  return null;
}

// The same for a request that names a model.
const modelRefusal = (answer) => refusal(answer) ?? (answer.status === 404 ? new GeminiError('model', 1) : null);

// Of an HTTP status that is not fatal.
const failureOf = (status) => {
  if (status >= 500) return failure('overloaded', status);
  return status === 429 ? failure('quota', status) : failure('busy', status, 'abgelehnt');
};

/**
 * Tests the key with a request that costs no quota.
 * @returns {Promise<true>} or throws a GeminiError
 */
export async function checkKey(key, options) {
  const answer = await send(key, '/models?pageSize=1', options);
  if (answer.ok && Array.isArray(answer.body?.models)) return true;
  const fatal = refusal(answer);
  if (fatal) throw fatal;
  throw failureError(answer.ok ? [] : [failureOf(answer.status).kind]);
}

// generateContent wants the same schema with its type names in capitals.
const capitals = (schema) => ({
  ...schema,
  type: schema.type.toUpperCase(),
  ...(schema.items && { items: capitals(schema.items) }),
  ...(schema.properties && {
    properties: Object.fromEntries(Object.entries(schema.properties).map(([name, value]) => [name, capitals(value)])),
  }),
});

const content = ({ prompt, images = [], audio, schema }, thinking) => ({
  contents: [{
    role: 'user',
    parts: [
      { text: prompt },
      ...images.map((data) => ({ inlineData: { mimeType: 'image/jpeg', data } })),
      ...(audio ? [{ inlineData: { mimeType: 'audio/wav', data: audio } }] : []),
    ],
  }],
  generationConfig: {
    responseMimeType: 'application/json',
    responseSchema: capitals(schema),
    // Left to themselves these models think far longer than anyone waits.
    ...(thinking && { thinkingConfig: { thinkingLevel: 'LOW' } }),
    maxOutputTokens: MAX_OUTPUT_TOKENS,
  },
});

/**
 * Asks and waits. `requests` (also on a thrown GeminiError) is what counts against the quota: 2 if the thinking level
 * was refused and it was asked again without.
 * @param {{ model: string, prompt: string, images?: string[], audio?: string | null, schema: object }} task images as
 *   base64 JPEG, audio as base64 WAV
 * @returns {Promise<{ value?: object, failure?: Failure, requests: number }>}
 */
export async function generate(key, task, options, thinking = true) {
  let answer;
  try {
    answer = await send(key, `/models/${task.model}:generateContent`,
      { timeout: task.audio || task.images?.length ? MEDIA_TIMEOUT_MS : GENERATE_TIMEOUT_MS, ...options, method: 'POST', body: content(task, thinking) });
  } catch (error) {
    if (error.kind === 'timeout') return { failure: LOST, requests: 1 };
    throw error;
  }
  if (!answer.ok) {
    const fatal = modelRefusal(answer);
    if (fatal) throw fatal;
    if (answer.status === 400 && thinking && /thinking/i.test(answer.body?.error?.message)) {
      try {
        const again = await generate(key, task, options, false);
        return { ...again, requests: again.requests + 1 };
      } catch (error) {
        error.requests += 1;
        throw error;
      }
    }
    return { failure: failureOf(answer.status), requests: 1 };
  }
  const candidate = answer.body?.candidates?.[0];
  const value = answerValue(texts(candidate?.content?.parts));
  return value ? { value, requests: 1 } : { failure: failure('busy', candidate?.finishReason), requests: 1 };
}

/**
 * Asks the models one after the other while the earlier ones still run: the next joins once `after` ms have passed
 * since the last was asked, or as soon as that one brought nothing and `instead(outcome, model)` says so. The first
 * outcome with a `value` wins, the other requests are aborted. `ask(model, signal, index)` sends one and resolves with
 * what became of it, { value } | { failure } | { error }, or with null if nothing was sent. Resolves with
 * { winner: outcome | null, ended: [[model, outcome]] }.
 */
export function race(models, { after = Infinity, signal, instead = () => true }, ask) {
  return new Promise((resolve, reject) => {
    const controllers = [];
    const ended = [];
    let open = 0;
    let done = false;
    let timer;
    const finish = (winner) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      for (const controller of controllers) controller.abort();
      resolve({ winner, ended: [...ended] });
    };
    const abort = () => finish(null);
    const next = () => {
      clearTimeout(timer);
      if (done || controllers.length >= models.length) return;
      const index = controllers.length;
      const model = models[index];
      const controller = new AbortController();
      controllers.push(controller);
      open += 1;
      if (after < Infinity) timer = setTimeout(next, after);
      ask(model, controller.signal, index).then((outcome) => {
        open -= 1;
        if (done) return;
        if (outcome) ended.push([model, outcome]);
        if (outcome?.value) {
          finish(outcome);
          return;
        }
        const last = index === controllers.length - 1;
        // Nothing sent, or nothing the next one could mend: it does not follow.
        if (!outcome || !instead(outcome, model)) {
          if (last) clearTimeout(timer);
        } else if (last || !open) next();
        if (!open) finish(null);
      }, (error) => {
        finish(null);
        reject(error);
      });
    };
    if (signal?.aborted || !models.length) {
      finish(null);
      return;
    }
    signal?.addEventListener('abort', abort);
    next();
  });
}

// It goes into an address: nothing that could lead elsewhere.
const isId = (id) => typeof id === 'string' && /^(?!\.+$)[\w.=-]{1,1000}$/.test(id);
const address = (id) => {
  if (!isId(id)) throw new GeminiError('busy');
  return `/interactions/${id}`;
};

/**
 * Starts an answer in the background, to be asked for with check().
 * @param {{ model: string, prompt: string, images?: string[], schema: object }} task images as base64 JPEG
 * @returns {Promise<{ id?: string, failure?: Failure, requests: number }>}
 */
export async function start(key, { model, prompt, images = [], schema }, options) {
  const input = images.length
    ? [{ type: 'text', text: prompt }, ...images.map((data) => ({ type: 'image', data, mime_type: 'image/jpeg' }))]
    : prompt;
  let answer;
  try {
    answer = await send(key, '/interactions', {
      timeout: START_TIMEOUT_MS,
      ...options,
      method: 'POST',
      body: {
        model,
        input,
        background: true,
        response_format: { type: 'text', mime_type: 'application/json', schema },
        generation_config: { thinking_level: 'low', max_output_tokens: MAX_OUTPUT_TOKENS },
      },
    });
  } catch (error) {
    if (error.kind === 'timeout') return { failure: LOST, requests: 1 };
    throw error;
  }
  if (!answer.ok) {
    const fatal = modelRefusal(answer);
    if (fatal) throw fatal;
    return { failure: failureOf(answer.status), requests: 1 };
  }
  const id = answer.body?.id;
  return isId(id) ? { id, requests: 1 } : { failure: failure('busy', answer.status), requests: 1 };
}

// Why an interaction ended without an answer, from its `status` and `errors`.
function reason(status, errors) {
  const said = list(errors).map((e) => `${e?.code} ${e?.message}`).join(' ').toLowerCase();
  const code = list(errors).map((e) => e?.code).find((c) => /^[a-z_]{1,40}$/i.test(c ?? '')) ?? status;
  if (/resource_exhausted|quota|rate.?limit|too.many.requests|\b429\b/.test(said)) return failure('quota', code);
  const passing = /unavailable|deadline|internal|api_error|overloaded|\b50[0-9]\b/.test(said);
  return failure(passing ? 'overloaded' : 'busy', code);
}

/**
 * Where an answer started by start() stands. A status that cannot be had now counts as waiting. Costs no quota.
 * @returns {Promise<{ waiting?: true, value?: object, failure?: Failure }>}
 */
export async function check(key, id, options) {
  let answer;
  try {
    answer = await send(key, address(id), options);
  } catch (error) {
    if (error.kind === 'timeout') return { waiting: true };
    throw error;
  }
  if (!answer.ok) {
    const fatal = refusal(answer);
    if (fatal) throw fatal;
    if (answer.status === 404) return { failure: failure('lost', 404) };
    return answer.status === 429 || answer.status >= 500
      ? { waiting: true } : { failure: failureOf(answer.status) };
  }
  const status = String(answer.body?.status).toLowerCase();
  if (status === 'in_progress' || status === 'queued') return { waiting: true };
  if (status !== 'completed') return { failure: reason(status, answer.body?.errors) };
  const value = answerValue(interactionText(answer.body));
  return value ? { value } : { failure: failure('busy', status) };
}

/** Takes an interaction off Google, cancelling it first if it still runs. As good as it goes: errors are ignored. */
export async function drop(key, id, running, options) {
  const quietly = (path, method) => send(key, path, { ...options, method }).catch(() => {});
  if (!isId(id)) return;
  if (running) await quietly(`${address(id)}/cancel`, 'POST');
  await quietly(address(id), 'DELETE');
}
