/** Type-level checks against the shipped declarations (typechecked, never run). */
import { strop, map, pipeline, type Result, type Stream, type Transform } from 'strop';

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const assertType = <T extends true>(_: T) => {};

declare const animals: Stream<{ name: string }>;
const dogs = strop([{ name: 'rex', bark: true }]);
const asAnimals: Stream<{ name: string }> = dogs; // covariant
void asAnimals;
void animals;

assertType<Equal<typeof dogs, Stream<{ name: string; bark: boolean }>>>(true);
const names = dogs.pluck('name');
assertType<Equal<typeof names, Stream<string>>>(true);
assertType<Equal<Awaited<ReturnType<Stream<number>['toArray']>>, number[]>>(true);

const nested = strop([[1, 2], strop([3]), Promise.resolve(4)]).sequence();
assertType<Equal<typeof nested, Stream<number>>>(true);

const zipped = strop(['a']).zip([1]);
assertType<Equal<typeof zipped, Stream<[string, number]>>>(true);

const replaced = strop([1]).errors(() => 'oops' as const);
assertType<Equal<typeof replaced, Stream<number | 'oops'>>>(true);

const caught = strop([1]).catch(TypeError, (e) => e.message.length);
assertType<Equal<typeof caught, Stream<number>>>(true);

const attempted = strop([1]).attempt((x) => String(x));
assertType<Equal<typeof attempted, Stream<Result<string, Error>>>>(true);

const t = pipeline(map((s: string) => s.length), map((n) => n > 1));
assertType<Equal<typeof t, Transform<string, boolean>>>(true);

// @ts-expect-error strings are not split into characters
strop('abc');
// @ts-expect-error pluck checks keys
strop([{ a: 1 }]).pluck('b');
// @ts-expect-error sequence needs a stream of stream-likes
strop([1]).sequence();
// @ts-expect-error pipeline steps must line up
pipeline(map((x: number) => x), map((s: string) => s));
