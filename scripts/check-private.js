// Keeps personal things out of the public repository (plan.md, chapter 11).
// Findings name the place and the reason, never the text found: terminal output ends up in chats.
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ALLOWED_FILES = [
  'icons/icon.svg', 'icons/icon-512.png', 'icons/icon-192.png', 'icons/apple-touch-icon.png',
  'data/foods.json', 'data/dishes.json', 'package.json',
];

// .gitignore blocks the same list; a test keeps the two in step.
export const FORBIDDEN_EXTENSIONS = `
  jpg jpeg jpe jfif png gif webp bmp tif tiff heic heif heics avif svg ico psd xcf dng cr2 cr3 nef arw orf rw2 raf aae livp
  mp3 m4a aac wav ogg oga opus flac amr aif aiff caf wma mid midi
  mp4 m4v mov avi mkv webm wmv flv 3gp 3g2 mpg mpeg mts m2ts
  csv tsv xls xlsx xlsm xlsb xltx ods numbers
  zip gz tgz tar bz2 tbz2 xz txz zst 7z rar jar apk ipa dmg iso cab lz4 br
  db db3 sqlite sqlite3 sql mdb accdb realm ldb
  pdf doc docx odt rtf ppt pptx odp pages
  json json5 jsonc jsonl ndjson geojson
  bak backup old orig save swp swo tmp dump har vcf ics eml msg mbox
  pem key p12 pfx
`.trim().split(/\s+/);

export const ALLOWED_NAMES = ['SimonSoller', 'Claude', 'GitHub', 'github-actions[bot]'];

const PATTERNS = [
  ['Google API key', /(?:AIza|AQ\.)[A-Za-z0-9_.-]{20,}/g],
  // The lookbehind lets a match start only at the beginning of a word, which keeps long lines fast.
  ['e-mail address', /(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]+@(?:[\p{L}\p{N}-]+\.)+\p{L}{2,}/gu,
    (mail) => isNoreply(mail) || mail === 'git@github.com' || /@[1-9]x\.(png|jpe?g|webp|gif|svg|avif)$/i.test(mail)],
  ['link to an AI conversation', /(?:claude\.ai\/(?:code|chat|share|public|artifacts?)\/|chatgpt\.com\/(?:c|share|g)\/|chat\.openai\.com\/|gemini\.google\.com\/(?:app|share)\/|copilot\.microsoft\.com\/|perplexity\.ai\/search\/|aistudio\.google\.com\/app\/prompts\/)[\w-]|g\.co\/gemini\/share/gi],
  ['AI session trailer', /^[ \t]*Claude-Session[ \t]*:/gim],
  ['embedded image, audio or video', /data:(?:image|audio|video)\/[\w.+-]+(?:;[\w.+=-]+)*?(?:;base64,(?:[\w+/=-]|\\[nr]|\\?\s){100,}|,[^\s"'`)]{100,})/gi,
    (url) => url.slice(url.indexOf(',') + 1).replace(/\\[nr]|[\\\s]/g, '').length < 100],
  // The same without the data: prefix: the typical start of a base64 JPEG or PNG.
  ['embedded image, audio or video', /(?<![A-Za-z0-9+/])(?:\/9j\/|iVBORw0KGgo)[A-Za-z0-9+/=]{100,}/g],
];

export function isNoreply(email) {
  return /^(?:no-?reply@[^@]+|[^@]+@users\.noreply\.github\.com)$/i.test(email);
}

export function checkText(text) {
  const findings = [];
  for (const [reason, pattern, allowed] of PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      if (!allowed?.(match[0])) findings.push({ line: text.slice(0, match.index).split('\n').length, reason });
    }
  }
  return findings;
}

// Makes a path or ref name safe to print.
export function redact(name) {
  let safe = name;
  for (const [, pattern, allowed] of PATTERNS) safe = safe.replace(pattern, (found) => (allowed?.(found) ? found : '***'));
  return safe.replace(/[\x00-\x1f\x7f]/g, '?');
}

const MAGIC = [
  /^\x89PNG/, /^\xff\xd8\xff/, /^GIF8[79]a/, /^RIFF[\s\S]{4}(?:WEBP|WAVE|AVI )/, /^[\s\S]{4}ftyp/, /^II\*\x00/, /^MM\x00\*/,
  /^PK(?:\x03\x04|\x05\x06)/, /^\x1f\x8b/, /^BZh\d/, /^\xfd7zXZ/, /^7z\xbc\xaf/, /^Rar!/, /^\x28\xb5\x2f\xfd/,
  /^%PDF-/, /^SQLite format 3/, /^OggS/, /^ID3/, /^fLaC/, /^\x1a\x45\xdf\xa3/, /^\xd0\xcf\x11\xe0/,
];

function isUtf8(bytes) {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

export function checkPath(path) {
  const reasons = [];
  if (!ALLOWED_FILES.includes(path)) {
    const name = path.split('/').pop().toLowerCase();
    const extension = name.includes('.') ? name.split('.').pop() : '';
    if (FORBIDDEN_EXTENSIONS.includes(extension) || name.endsWith('~')) reasons.push('forbidden file type');
    else if (name.startsWith('.env') || name === '.ds_store' || /(^|\/)node_modules(\/|$)/.test(path)) reasons.push('forbidden file');
  }
  if (path.includes('\ufffd')) reasons.push('file name is not valid UTF-8');
  return [...reasons, ...checkText(path).map(({ reason }) => `${reason} in the file name`)];
}

// Returns [{ line?, reason }] for one file; mode is the git file mode.
export function checkFile(path, mode, bytes) {
  const findings = checkPath(path).map((reason) => ({ reason }));
  if (mode === '120000') return [...findings, { reason: 'symbolic link' }];
  if (mode === '160000') return [...findings, { reason: 'submodule or nested repository' }];
  const latin1 = bytes.toString('latin1');
  const allowed = ALLOWED_FILES.includes(path);
  const png = allowed && path.endsWith('.png');
  if (png) {
    if (!latin1.startsWith('\x89PNG')) findings.push({ reason: 'not a PNG file' });
  } else if (MAGIC.some((magic) => magic.test(latin1))) {
    findings.push({ reason: 'content is an image, media, archive or document file' });
  } else if (bytes.includes(0) || !isUtf8(bytes)) {
    findings.push({ reason: 'binary file' });
  }
  return [...findings, ...checkText(png ? latin1 : bytes.toString('utf8'))];
}

export function checkIdentity(role, name, email) {
  const reasons = [];
  if (!ALLOWED_NAMES.includes(name)) reasons.push(`${role} name is not on the allow list`);
  if (!isNoreply(email)) reasons.push(`${role} e-mail is not a noreply address`);
  return reasons;
}

export function checkMessage(message) {
  const findings = checkText(message);
  message.split('\n').forEach((text, index) => {
    const trailer = text.match(/^\s*(?:co-authored-by|signed-off-by)\s*:(.*)$/i);
    if (!trailer) return;
    const [, name = '', email = ''] = trailer[1].match(/^\s*(.*?)\s*<([^<>]*)>\s*$/) ?? [];
    if (!ALLOWED_NAMES.includes(name) && !name.startsWith('Claude ')) findings.push({ line: index + 1, reason: 'trailer name is not on the allow list' });
    if (!isNoreply(email)) findings.push({ line: index + 1, reason: 'trailer e-mail is not a noreply address' });
  });
  return findings;
}

// What git keeps of an edited message: no comment lines, nothing below the scissors line.
export function stripComments(message) {
  return message.split(/^# -+ >8 -+$/m)[0].split('\n').map((line) => (line.startsWith('#') ? '' : line)).join('\n');
}

// Everything below reads from git. Any failure throws, and the check fails.

let root = process.cwd();

function git(args, input) {
  return execFileSync('git', args, {
    cwd: root, input, maxBuffer: 2 ** 30, stdio: ['pipe', 'pipe', 'ignore'],
    env: { ...process.env, GIT_NO_REPLACE_OBJECTS: '1' }, // a replace ref must not hide what gets uploaded
  });
}

const gitText = (...args) => git(args).toString('utf8');
const records = (...args) => gitText(...args).split('\0').filter(Boolean);

function gitSucceeds(...args) {
  try {
    git(args);
    return true;
  } catch (error) {
    if (typeof error.status !== 'number') throw error;
    return false;
  }
}

function createReport() {
  const lines = new Set();
  const seen = new Set();
  const add = (place, { line, reason }) => lines.add(`${redact(place)}${line ? `:${line}` : ''}: ${reason}`);
  const blob = (place, path, mode, sha) => {
    const id = `${mode} ${sha} ${path}`;
    if (seen.has(id)) return;
    seen.add(id);
    const bytes = mode === '160000' ? Buffer.alloc(0) : git(['cat-file', 'blob', sha]);
    for (const finding of checkFile(path, mode, bytes)) add(place, finding);
  };
  return { lines, add, blob };
}

function checkWorkingTree(report) {
  const modes = new Map();
  for (const record of records('ls-files', '-s', '-z')) {
    const tab = record.indexOf('\t');
    modes.set(record.slice(tab + 1), record.slice(0, 6));
  }
  for (const path of records('ls-files', '-o', '--exclude-standard', '-z')) modes.set(path, '');
  for (const [path, indexMode] of modes) {
    let mode = indexMode;
    let bytes = Buffer.alloc(0);
    if (mode !== '120000' && mode !== '160000') {
      const stat = lstatSync(join(root, path), { throwIfNoEntry: false });
      if (!stat && !path.includes('\ufffd')) continue; // deleted
      if (stat?.isSymbolicLink()) mode = '120000';
      else if (stat?.isDirectory()) mode = '160000';
      else if (stat) bytes = readFileSync(join(root, path));
    }
    for (const finding of checkFile(path, mode, bytes)) report.add(path, finding);
  }
}

// Reads `git diff --raw -z` output: pairs of ":oldmode newmode oldsha newsha status" and path.
function checkChanges(report, output, place) {
  for (let i = 0; i < output.length; i += 2) {
    const [, mode, , sha] = output[i].split(' ');
    const path = output[i + 1];
    if (mode !== '000000') report.blob(place(path), path, mode, sha);
  }
}

// Commit and tag objects: headers, an empty line, the message.
function checkObject(report, place, raw) {
  const split = raw.indexOf('\n\n');
  const headers = split < 0 ? raw : raw.slice(0, split);
  const message = split < 0 ? '' : raw.slice(split + 2);
  const others = [];
  for (const header of headers.split('\n')) {
    const identity = header.match(/^(author|committer|tagger) (.*?) ?<([^<>]*)> /);
    if (!identity) others.push(header);
    else for (const reason of checkIdentity(identity[1], identity[2], identity[3])) report.add(place, { reason });
  }
  for (const { reason } of checkText(others.join('\n'))) report.add(place, { reason: `${reason} in the header` });
  for (const finding of checkMessage(message)) report.add(`${place} message`, finding);
}

function checkCommits(report, revisions) {
  for (const sha of gitText('rev-list', ...revisions).split('\n').filter(Boolean)) {
    const place = `commit ${sha.slice(0, 8)}`;
    checkObject(report, place, gitText('cat-file', 'commit', sha));
    // -m: a merge commit is compared with each parent.
    const changes = records('diff-tree', '-r', '-z', '-m', '--root', '--no-commit-id', '--no-renames', '--no-abbrev', '--ignore-submodules=none', sha);
    checkChanges(report, changes, (path) => `${place} ${path}`);
  }
}

function checkAll(report) {
  checkWorkingTree(report);
  if (gitSucceeds('rev-parse', '-q', '--verify', 'HEAD')) checkCommits(report, ['HEAD', '--not', '--remotes']);
  else gitText('symbolic-ref', 'HEAD'); // only a branch without commits may lack HEAD
}

function checkStaged(report) {
  const changes = records('diff', '--cached', '--raw', '-z', '--no-renames', '--no-abbrev', '--ignore-submodules=none');
  checkChanges(report, changes, (path) => path);
  for (const [role, variable] of [['author', 'GIT_AUTHOR_IDENT'], ['committer', 'GIT_COMMITTER_IDENT']]) {
    const [, name, email] = gitText('var', variable).match(/^(.*?) ?<([^<>]*)> /);
    for (const reason of checkIdentity(role, name, email)) report.add('commit identity', { reason });
  }
}

function checkPush(report, input) {
  const tips = [];
  const uploaded = [];
  for (const line of input.split('\n').filter(Boolean)) {
    const fields = line.split(' ');
    // The local ref can be an expression with spaces, so count from the end.
    const [localSha, remoteRef, remoteSha] = fields.slice(-3);
    if (fields.length < 4 || !/^[0-9a-f]{40,}$/.test(localSha) || !/^[0-9a-f]{40,}$/.test(remoteSha)) throw new Error('unreadable push line');
    if (/^0+$/.test(localSha)) continue; // deletion
    const ref = `ref ${remoteRef}`;
    for (const { reason } of checkText(`${fields.slice(0, -3).join(' ')}\n${remoteRef}`)) report.add(ref, { reason: `${reason} in the name` });
    // An unknown remote commit excludes nothing, so more gets checked rather than less.
    if (gitSucceeds('cat-file', '-e', `${remoteSha}^{commit}`)) uploaded.push(remoteSha);

    let sha = localSha;
    let type = gitText('cat-file', '-t', sha).trim();
    while (type === 'tag') {
      const raw = gitText('cat-file', 'tag', sha);
      checkObject(report, ref, raw);
      [, sha, type] = raw.match(/^object (\w+)\ntype (\w+)\n/);
    }
    if (type === 'blob') {
      report.blob(ref, 'tagged-content', '100644', sha);
      continue;
    }
    if (type === 'commit') tips.push(sha);
    for (const record of records('ls-tree', '-r', '-z', '--full-tree', sha)) {
      const tab = record.indexOf('\t');
      const [mode, , object] = record.slice(0, tab).split(' ');
      const path = record.slice(tab + 1);
      report.blob(path, path, mode, object);
    }
  }
  if (tips.length) checkCommits(report, [...tips, '--not', '--remotes', ...uploaded]);
}

function main([option, file, ...rest]) {
  const messageFile = option === '--message' && file ? resolve(file) : null;
  root = gitText('rev-parse', '--show-toplevel').replace(/\n$/, '');
  const report = createReport();
  if (option === undefined) checkAll(report);
  else if (option === '--staged') checkStaged(report);
  else if (messageFile && !rest.length) {
    for (const finding of checkMessage(stripComments(readFileSync(messageFile, 'utf8')))) report.add('commit message', finding);
  } else if (option === '--push') checkPush(report, readFileSync(0, 'utf8')); // git adds remote name and URL; not needed
  else throw new Error('unknown option');

  if (!report.lines.size) return console.log('Private-data check: nothing found.');
  for (const line of report.lines) console.error(line);
  console.error('Do not upload this; ask the repository owner what to do.');
  process.exitCode = 1;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    // Only the command name: a full message could repeat what was found.
    const what = error.spawnargs ? `git ${error.spawnargs[1]} failed` : error.code ?? 'internal error';
    console.error(`Private-data check could not run (${what}). Do not upload; ask the repository owner.`);
    process.exitCode = 2;
  }
}
