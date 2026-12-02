/** Older projects: TypeScript 5.x with "moduleResolution": "node" (ignores `exports`). */
import { strop, type Stream } from 'strop';
export const s: Stream<number> = strop([1]).map((x) => x + 1);
