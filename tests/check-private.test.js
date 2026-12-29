// Runs the check and the real hooks in throwaway repositories.
// Everything it must find is assembled from pieces, so that this file does not report itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALLOWED_FILES, FORBIDDEN_EXTENSIONS, checkFile, checkMessage, checkText, stripComments } from '../scripts/check-private.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ENV = {
  ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'))),
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
};

const KEY = 'AI' + 'za' + 'Sy0123456789_abcdefg-HIJ';
const KEY2 = 'A' + 'Q.' + 'Ab8RN6-invented_0123456789';
const MAIL = 'someone' + '@' + 'example.org';
const NOREPLY = 'noreply' + '@' + 'anthropic.com';
const LINK = 'https://claude' + '.ai/code/' + 'session_invented123';
const IMAGE = 'data:' + 'image/png;base64,' + 'A'.repeat(200);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0]);

function makeRepo(t) {
  const base = mkdtempSync(join(tmpdir(), 'food-private-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const dir = join(base, 'repo');
  mkdirSync(dir);
  const run = (command, args, env = {}) => spawnSync(command, args, { cwd: dir, encoding: 'utf8', env: { ...ENV, ...env } });
  const git = (...args) => {
    const result = run('git', args);
    assert.equal(result.status, 0, `git ${args[0]}: ${result.stderr}`);
    return result.stdout;
  };
  const write = (path, content = 'invented\n') => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  };
  const check = (...args) => {
    const result = run(process.execPath, ['scripts/check-private.js', ...args]);
    return { status: result.status, output: result.stdout + result.stderr };
  };
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Claude');
  git('config', 'user.email', NOREPLY);
  git('config', 'commit.gpgsign', 'false');
  git('config', 'tag.gpgsign', 'false');
  for (const path of ['scripts/check-private.js', '.githooks', '.gitignore', 'package.json']) {
    cpSync(join(ROOT, path), join(dir, path), { recursive: true });
  }
  git('add', '-A');
  git('commit', '-q', '-m', 'Start');
  const commit = (message, ...options) => {
    git('add', '-A', '-f');
    git('commit', '-q', ...options, '-m', message);
  };
  return { base, dir, run, git, write, check, commit };
}

function assertFound(result, ...expected) {
  assert.equal(result.status, 1, result.output);
  for (const part of expected) assert.ok(result.output.includes(part), `missing "${part}" in:\n${result.output}`);
  for (const secret of [KEY, KEY2, MAIL, LINK, 'session_invented', 'A'.repeat(100), 'Invented Person']) {
    assert.ok(!result.output.includes(secret), 'the output repeats what was found');
  }
}

const passes = (result) => assert.equal(result.status, 0, result.output);

test('a clean repository passes', (t) => {
  const { check, commit, write } = makeRepo(t);
  passes(check());
  write('icons/icon.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>');
  for (const path of ALLOWED_FILES.filter((file) => file.endsWith('.png'))) write(path, PNG);
  write('data/foods.json', '[]');
  write('data/dishes.json', '[]');
  write('notes.md', [
    'Keys start with `AI' + 'za` or `A' + 'Q.`.', NOREPLY, '1+name@users.noreply.github.com', 'git@github.com:owner/repo',
    'icon@2x.png', '/** @param {string} x */', '@scope/name', 'https://claude.com/claude-code', 'https://claude.ai/',
    'https://aistudio.google.com/docs/', "img-src 'self' data:", 'data:' + 'image/png;base64,iVBORw0KGgo=',
  ].join('\n'));
  passes(check());
  commit(`Add files\n\nCo-Authored-By: Claude Opus <${NOREPLY}>`);
  passes(check());
});

test('every forbidden kind of file is rejected, even when added with -f', (t) => {
  const { check, git, write } = makeRepo(t);
  const paths = FORBIDDEN_EXTENSIONS.map((extension, i) => `f/file${i}.${i % 2 ? extension.toUpperCase() : extension}`);
  paths.push('.env', '.env.local', 'f/.DS_Store', 'f/notes.txt~', 'node_modules/a/index.js', 'icons/other.png', 'data/other.json', 'sub/package.json');
  for (const path of paths) write(path);
  git('add', '-f', ...paths);
  assertFound(check('--staged'), ...paths.map((path) => `${path}: forbidden`));
  assertFound(check(), ...paths);
});

test('.gitignore ignores every forbidden kind and keeps the allowed files', (t) => {
  const { run } = makeRepo(t);
  const ignored = (path) => run('git', ['check-ignore', '-q', '--no-index', path]).status === 0;
  for (const extension of FORBIDDEN_EXTENSIONS) {
    for (const name of [extension, extension.toUpperCase()]) assert.ok(ignored(`a/b.${name}`), name);
  }
  for (const path of ['.env', '.env.local', 'a/.DS_Store', 'node_modules/x.js', 'a.txt~', 'icons/other.png', 'data/x.json', 'sub/package.json']) {
    assert.ok(ignored(path), path);
  }
  for (const path of [...ALLOWED_FILES, 'app.js', 'index.html', 'manifest.webmanifest', 'style.css']) assert.ok(!ignored(path), path);
});

test('secrets in files are reported with place and reason only', (t) => {
  const { check, write } = makeRepo(t);
  write('a.js', `ok\n${KEY}\n`);
  write('b.js', KEY2);
  write('c.md', `write to ${MAIL}`);
  write('d.md', `see ${LINK}`);
  write('e.css', `a { background: url("${IMAGE}") }`);
  write('f.js', `const photo = '${'/9' + 'j/'}${'A'.repeat(200)}';`);
  write('g.md', 'Claude' + '-Session: invented');
  write(`${MAIL}.txt`);
  assertFound(check(), 'a.js:2: Google API key', 'b.js:1: Google API key', 'c.md:1: e-mail address',
    'd.md:1: link to an AI conversation', 'e.css:1: embedded image', 'f.js:1: embedded image', 'g.md:1: AI session trailer', '***');
});

test('conversation links of the known services are found', () => {
  const links = ['claude' + '.ai/chat/x', 'claude' + '.ai/share/x', 'chatgpt' + '.com/c/x', 'chat.openai' + '.com/share/x',
    'gemini.google' + '.com/app/x', 'g.co/' + 'gemini/share/x', 'copilot.microsoft' + '.com/chats/x',
    'perplexity' + '.ai/search/x', 'aistudio.google' + '.com/app/prompts/x'];
  for (const link of links) assert.equal(checkText(`https://${link}`).length, 1, link);
});

test('renamed photos, binary files and symbolic links are rejected', (t) => {
  const { check, write, dir } = makeRepo(t);
  write('notes.txt', JPEG);
  write('blob.js', Buffer.from([1, 0, 2]));
  write('icons/icon-192.png', JPEG);
  write('icons/icon.svg', PNG);
  symlinkSync('package.json', join(dir, 'link.js'));
  assertFound(check(), 'notes.txt: content is an image', 'blob.js: binary file', 'icons/icon-192.png: not a PNG',
    'icons/icon.svg: content is an image', 'link.js: symbolic link');
  assert.equal(checkFile('module', '160000', Buffer.alloc(0))[0].reason, 'submodule or nested repository');
});

test('umlauts and spaces in file names', (t) => {
  const { check, git, write, commit } = makeRepo(t);
  write('Ordner ä/Grüße an alle.txt', KEY);
  assertFound(check(), 'Ordner ä/Grüße an alle.txt:1: Google API key');
  git('add', '-A');
  assertFound(check('--staged'), 'Ordner ä/Grüße an alle.txt:1');
  commit('Add');
  assertFound(check(), 'Ordner ä/Grüße an alle.txt:1');
});

test('what was added and removed again is still found in the unpushed commits', (t) => {
  const { check, git, commit, write } = makeRepo(t);
  write('photo.jpg', JPEG);
  commit('Add');
  git('rm', '-q', 'photo.jpg');
  commit('Remove');
  assertFound(check(), 'photo.jpg: forbidden file type');
});

test('a merge commit is checked too', (t) => {
  const { check, git, commit, write } = makeRepo(t);
  git('checkout', '-q', '-b', 'side');
  write('side.txt');
  commit('Side');
  git('checkout', '-q', 'main');
  git('merge', '-q', '--no-ff', '--no-commit', 'side');
  write('merged.txt', KEY);
  commit('Merge');
  git('rm', '-q', 'merged.txt');
  commit('Remove');
  assertFound(check(), 'merged.txt:1: Google API key');
});

test('commit messages, identities and trailers', (t) => {
  const { check, git, commit, write } = makeRepo(t);
  write('a.txt');
  commit(`Add\n\nSee ${LINK}`);
  write('b.txt');
  commit('Add', `--author=Invented Person <${MAIL}>`);
  write('c.txt');
  commit(`Add\n\nSigned-off-by: Invented Person <${MAIL}>`);
  assertFound(check(), 'message:3: link to an AI conversation', 'author name is not on the allow list',
    'author e-mail is not a noreply address', 'trailer name is not on the allow list', 'trailer e-mail is not a noreply address');
  git('reset', '-q', '--hard', 'HEAD~3');
  passes(check());
});

test('comment lines of a commit message are ignored', () => {
  const message = `Title\n# ${MAIL}\n# ------------------------ >8 ------------------------\n+${KEY}\n`;
  assert.deepEqual(checkMessage(stripComments(message)), []);
  assert.equal(checkMessage(stripComments(`Title\n\n${LINK}\n`)).length, 1);
});

test('--staged reads the index, not the working tree', (t) => {
  const { check, git, write } = makeRepo(t);
  write('a.txt', KEY);
  git('add', 'a.txt');
  write('a.txt', 'harmless');
  assertFound(check('--staged'), 'a.txt:1: Google API key');
  git('add', 'a.txt');
  write('a.txt', KEY);
  passes(check('--staged'));
});

test('the hooks stop git commit', (t) => {
  const { git, run, write, commit } = makeRepo(t);
  write('a.txt');
  write('b.txt');
  commit('Add');
  git('config', 'core.hooksPath', '.githooks');
  const count = () => git('rev-list', '--count', 'HEAD');
  const before = count();
  const refused = (args, expected, env) => {
    const result = run('git', args, env);
    assertFound({ status: result.status, output: result.stdout + result.stderr }, expected);
    assert.equal(count(), before);
  };

  write('a.txt', KEY);
  refused(['commit', '-a', '-m', 'Change'], 'a.txt:1: Google API key');
  refused(['commit', '-m', 'Change', 'a.txt'], 'a.txt:1: Google API key');
  git('checkout', '-q', 'a.txt');
  write('b.txt', 'changed');
  refused(['commit', '-a', '-m', `See ${LINK}`], 'link to an AI conversation');
  refused(['commit', '-a', '-m', 'Change', `--author=Invented Person <${NOREPLY}>`], 'author name');
  refused(['commit', '-a', '-m', 'Change'], 'committer e-mail', { GIT_COMMITTER_EMAIL: MAIL });
  // Another file with a finding in the working tree does not block a partial commit.
  write('a.txt', KEY);
  passes({ status: run('git', ['commit', '-q', '-m', 'Change', 'b.txt']).status });
});

test('the hook stops git push', (t) => {
  const { base, git, run, write, commit, check } = makeRepo(t);
  git('init', '-q', '--bare', join(base, 'remote.git'));
  git('remote', 'add', 'origin', join(base, 'remote.git'));
  git('config', 'core.hooksPath', '.githooks');
  const push = (...args) => {
    const result = run('git', ['push', '-q', 'origin', ...args]);
    return { status: result.status, output: result.stderr };
  };
  passes(push('main'));
  const refused = (result, expected) => {
    assert.notEqual(result.status, 0);
    assertFound({ ...result, status: 1 }, expected);
  };

  git('config', 'core.hooksPath', '/dev/null');
  git('checkout', '-q', '-b', 'topic');
  write('photo.jpg', JPEG);
  commit('Add');
  git('rm', '-q', 'photo.jpg');
  commit('Remove');
  git('config', 'core.hooksPath', '.githooks');
  refused(push('topic'), 'photo.jpg: forbidden file type');
  refused(push('HEAD:refs/heads/other'), 'photo.jpg');
  git('checkout', '-q', 'main');

  git('tag', '-a', 'v1', '-m', `See ${LINK}`);
  refused(push('v1'), 'link to an AI conversation');
  git('tag', '-d', 'v1');
  git('tag', '-a', 'v2', '-m', 'Release');
  passes(push('v2'));
  refused(push(`main:refs/heads/${KEY}`), 'Google API key in the name');
  passes(push('main:refs/heads/copy'));
  passes(push('--delete', 'copy'));

  // A remote commit that is unknown here must neither crash nor let anything through.
  const zero = '0'.repeat(40);
  const feed = (line) => spawnSync(process.execPath, ['scripts/check-private.js', '--push'], { cwd: join(base, 'repo'), env: ENV, input: line, encoding: 'utf8' });
  const tip = git('rev-parse', 'topic').trim();
  assert.equal(feed(`refs/heads/topic ${tip} refs/heads/topic ${'1'.repeat(40)}\n`).status, 1);
  assert.equal(feed(`(delete) ${zero} refs/heads/topic ${tip}\n`).status, 0);
  assert.equal(feed('nonsense\n').status, 2);
  assert.equal(feed(`refs/heads/x ${'2'.repeat(40)} refs/heads/x ${zero}\n`).status, 2);
  assert.equal(check('--unknown').status, 2);
});

test('this repository is clean', () => {
  const result = spawnSync(process.execPath, ['scripts/check-private.js'], { cwd: ROOT, env: ENV, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
