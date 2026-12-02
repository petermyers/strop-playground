/** The public surface, as a user sees it: exactly these exports, and nothing reachable past them. */
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as strop from 'strop';

const EXPECTED = {
  symbol: ['END'],
  class: ['Fault', 'NonErrorThrown', 'Pending', 'Stream'],
  function: [
    'append', 'attempt', 'batch', 'batchWithTimeOrCount', 'catchError', 'collect', 'compact', 'concat',
    'consume', 'debounce', 'drop', 'err', 'errors', 'filter', 'find', 'findWhere', 'flatFilter', 'flatMap',
    'flatten', 'group', 'head', 'intersperse', 'isStream', 'last', 'latest', 'map', 'merge', 'mergeWithLimit',
    'ok', 'otherwise', 'parallel', 'pick', 'pickBy', 'pipeline', 'pluck', 'ratelimit', 'reduce', 'reduce1',
    'reject', 'scan', 'scan1', 'sequence', 'slice', 'sort', 'sortBy', 'split', 'splitBy', 'stopOnError',
    'strop', 'take', 'takeWhile', 'tap', 'throttle', 'toError', 'uniq', 'uniqBy', 'unwrap', 'where', 'zip',
    'zipAll',
  ],
};

test('exports exactly the documented names', () => {
  const kind = (v: unknown) =>
    typeof v === 'symbol' ? 'symbol' : typeof v === 'function' && /^class\b/.test(Function.prototype.toString.call(v)) ? 'class' : typeof v;
  const actual: Record<string, string[]> = {};
  for (const [name, value] of Object.entries(strop)) (actual[kind(value)] ??= []).push(name);
  for (const list of Object.values(actual)) list.sort();
  assert.deepEqual(actual, EXPECTED);
});

test('internal modules are not importable', async () => {
  await assert.rejects(import('strop/dist/stream.js' as string), { code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' });
  await assert.rejects(import('strop/src/stream.ts' as string), { code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' });
});

test('CommonJS can require it (Node 26 require(esm))', () => {
  const out = execFileSync(
    process.execPath,
    ['-e', "const { strop } = require('strop'); strop([1, 2]).map((x) => x * 2).toArray().then((a) => console.log(JSON.stringify(a)))"],
    { encoding: 'utf8' },
  );
  assert.equal(out.trim(), '[2,4]');
});

test('ships no runtime dependencies', async () => {
  const { readFile } = await import('node:fs/promises');
  const pkg = JSON.parse(await readFile(new URL('../node_modules/strop/package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.dependencies, undefined);
  assert.match(pkg.version, /^1\./);
});
