/** Realistic use, through the installed package only. */
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { EventEmitter, on } from 'node:events';
import { Readable, Writable } from 'node:stream';
import { test } from 'node:test';
import { createGunzip, createGzip } from 'node:zlib';
import {
  END,
  NonErrorThrown,
  Stream,
  batch,
  filter,
  isStream,
  map,
  ok,
  pipeline,
  strop,
  take,
  type Result,
  type Source,
} from 'strop';

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('sources: array, Set, generators, promise, Readable, web stream, producer', async () => {
  assert.deepEqual(await strop([1, 2]).toArray(), [1, 2]);
  assert.deepEqual(await strop(new Set(['a'])).toArray(), ['a']);
  assert.deepEqual(await strop((function* () { yield 1; })()).toArray(), [1]);
  assert.deepEqual(await strop((async function* () { yield 1; })()).toArray(), [1]);
  assert.equal(await strop(Promise.resolve(42)).toPromise(), 42);
  assert.deepEqual(await strop<number>(Readable.from([1, 2])).toArray(), [1, 2]);
  const web = new ReadableStream<number>({
    start(c) {
      c.enqueue(3);
      c.enqueue(4);
      c.close();
    },
  });
  assert.deepEqual(await strop(web).toArray(), [3, 4]);
  const produced = strop<number>((ctl) => {
    ctl.push(1);
    ctl.end();
  });
  assert.deepEqual(await produced.toArray(), [1]);
  assert.throws(() => strop('abc' as never), TypeError);
});

test('a lambda-style pipeline: parse, batch, write in parallel, collect failures', async () => {
  const records = ['{"id":1}', 'not json', '{"id":2}', '{"id":3}'];
  const written: number[][] = [];
  const writeBatch = async (ids: number[]) => {
    await delay(1);
    written.push(ids);
    return ids.length;
  };
  const failures: string[] = [];
  const count = await strop(records)
    .map((r) => JSON.parse(r) as { id: number })
    .catch(SyntaxError, (e) => void failures.push(e.message))
    .pluck('id')
    .batch(2)
    .map(writeBatch)
    .parallel(2)
    .reduce(0, (a, n) => a + n)
    .toPromise();
  assert.equal(count, 3);
  assert.deepEqual(written.flat().sort(), [1, 2, 3]);
  assert.equal(failures.length, 1);
});

test('Result values', async () => {
  const results: Result<number, Error>[] = await strop(['1', 'x'])
    .attempt((s) => {
      const n = Number(s);
      if (Number.isNaN(n)) throw new Error(`bad: ${s}`);
      return n;
    })
    .toArray();
  assert.deepEqual(results.map((r) => r.ok), [true, false]);
  assert.deepEqual(await strop(results).unwrap().errors(() => -1).toArray(), [1, -1]);
  assert.equal(ok(1).ok, true);
});

test('curried operators and pipeline', async () => {
  const t = pipeline(map((s: string) => s.trim()), filter((s) => s.length > 0), take(2), batch(2));
  assert.deepEqual(await strop([' a', '', 'b ', 'c']).through(t).toArray(), [['a', 'b']]);
});

test('Node interop: through a gzip duplex, pipe to a Writable, toNodeStream', async () => {
  const text = (await strop(['hello ', 'world']).through(createGzip()).through(createGunzip()).toArray())
    .map(String)
    .join('');
  assert.equal(text, 'hello world');
  const got: unknown[] = [];
  const sink = new Writable({ objectMode: true, write: (c, _e, cb) => (got.push(c), cb()) });
  await strop([1, 2]).pipe(sink);
  assert.deepEqual(got, [1, 2]);
  assert.deepEqual(await strop([1, 2]).toNodeStream().toArray(), [1, 2]);
});

test('web interop: toWebStream as a Response body', async () => {
  const body = strop(['a', 'b']).toWebStream().pipeThrough(new TextEncoderStream());
  assert.equal(await new Response(body).text(), 'ab');
});

test('events, fork and observe', async () => {
  const emitter = new EventEmitter();
  const events = strop(on(emitter, 'data', { close: ['end'] })).map(([x]) => x as number);
  setImmediate(() => {
    emitter.emit('data', 1);
    emitter.emit('data', 2);
    emitter.emit('end');
  });
  const audit = events.observe();
  const evens = events.fork().filter((x) => x % 2 === 0);
  assert.deepEqual(await Promise.all([evens.toArray(), audit.toArray()]), [[2], [1, 2]]);
});

test('time operators, with real timers', async () => {
  const ticks = strop<number>((ctl) => {
    let i = 0;
    const t = setInterval(() => ctl.push(i++), 2);
    ctl.signal.addEventListener('abort', () => clearInterval(t));
  });
  assert.deepEqual(await ticks.take(3).toArray(), [0, 1, 2]);
  assert.deepEqual(await strop([1, 2, 3]).batchWithTimeOrCount(10, 2).toArray(), [[1, 2], [3]]);
});

test('cancellation: signal, await using, for await break', async () => {
  let cleaned = 0;
  const endless = () =>
    strop(
      (async function* () {
        try {
          for (let i = 0; ; i++) {
            await delay(1);
            yield i;
          }
        } finally {
          cleaned++;
        }
      })(),
    );
  await assert.rejects(endless().toArray({ signal: AbortSignal.timeout(10) }), { name: 'TimeoutError' });
  for await (const x of endless()) if (x === 2) break;
  {
    await using s = endless();
    assert.equal(await s.take(1).toPromise(), 0);
  }
  await delay(5);
  assert.equal(cleaned, 3);
});

test('errors are Errors; non-Errors are wrapped', async () => {
  const s = strop([1]).map((): number => {
    throw 'a string';
  });
  await assert.rejects(s.toArray(), (e: unknown) => e instanceof NonErrorThrown && e.cause === 'a string');
});

test('advanced: a custom Source', async () => {
  let n = 3;
  const source: Source<number> = { pull: () => (n > 0 ? n-- : END), cancel: () => void (n = 0) };
  const s = new Stream(source);
  assert.ok(isStream(s));
  assert.deepEqual(await s.toArray(), [3, 2, 1]);
});

test('stack traces point at strop source files', async () => {
  try {
    strop({} as never);
    assert.fail('should throw');
  } catch (e) {
    assert.match((e as Error).stack ?? '', /node_modules\/strop\/src\/stream\.ts:\d+/);
  }
  void once; // imported to make sure node:events typings resolve together with strop's
});
