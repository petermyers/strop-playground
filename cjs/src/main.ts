/**
 * A CommonJS consumer. Compiled by tsc to `require('strop')` (Node 26 can require ES
 * modules), then run with plain node. Exits non-zero if anything is wrong.
 */
import { strop, map, pipeline, filter, NonErrorThrown, type Stream, type Result } from 'strop';
import { Readable } from 'node:stream';

async function main(): Promise<void> {
  const failures: string[] = [];
  const check = (name: string, actual: unknown, expected: unknown) => {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      failures.push(`${name}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    }
  };

  const doubled: Stream<number> = strop([1, 2, 3]).map((x) => x * 2);
  check('map', await doubled.toArray(), [2, 4, 6]);

  const results: Result<number, Error>[] = await strop(['1', 'x'])
    .attempt((s) => {
      if (Number.isNaN(Number(s))) throw new Error('nan');
      return Number(s);
    })
    .toArray();
  check('attempt', results.map((r) => r.ok), [true, false]);

  const t = pipeline(map((s: string) => s.trim()), filter((s) => s.length > 0));
  check('pipeline', await strop([' a ', '', 'b']).through(t).toArray(), ['a', 'b']);

  check('Readable values', await strop<number>(Readable.from([1, 2])).toArray(), [1, 2]);

  const merged = await strop([strop([1]), Promise.resolve(2)]).merge().toArray();
  check('merge', merged.sort(), [1, 2]);

  try {
    await strop([1]).map((): number => { throw 'str'; }).toArray();
    failures.push('expected a rejection');
  } catch (e) {
    check('NonErrorThrown (same class across require)', e instanceof NonErrorThrown, true);
  }

  // The module system really is CommonJS here.
  check('is CommonJS', typeof require === 'function' && typeof module === 'object', true);

  if (failures.length > 0) {
    console.error(failures.join('\n'));
    process.exit(1);
  }
  console.log(`CommonJS consumer OK (${process.argv[2] ?? 'build'})`);
}

void main();
