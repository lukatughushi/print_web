// Unit tests run against the compiled backend (npm run build → dist/).
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(join(root, 'package.json'));

/** Loads a compiled module, e.g. dist('common/pagination'). */
export const dist = (path) => require(join(root, 'dist', path));

/** A mongoose-like query: awaitable and with .exec()/.lean()/.select()/.sort(). */
export function query(value) {
  const q = {
    exec: async () => value,
    lean: () => q,
    select: () => q,
    sort: () => q,
    skip: () => q,
    limit: () => q,
    then: (res, rej) => Promise.resolve(value).then(res, rej),
  };
  return q;
}
