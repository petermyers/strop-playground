/**
 * Pack a local strop checkout (exactly what `npm publish` would upload) and install the
 * tarball here, in place of the published version. Run after every change to strop.
 *
 *   npm run setup                  # ../strop
 *   npm run setup -- ../strop-v2   # any other checkout
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const here = join(import.meta.dirname, '..');
const repo = resolve(here, process.argv[2] ?? '../strop');
if (!existsSync(join(repo, 'package.json'))) throw new Error(`No strop checkout at ${repo}: pass its path, e.g. npm run setup -- ../strop`);
const vendor = join(here, 'vendor');
const sh = (cmd: string, args: string[], cwd: string) =>
  execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();

rmSync(vendor, { recursive: true, force: true });
mkdirSync(vendor);
sh('npm', ['run', 'build', '--silent'], repo);
const tarball = sh('npm', ['pack', '--silent', '--pack-destination', vendor], repo).split('\n').at(-1) as string;
sh('npm', ['install', '--no-audit', '--no-fund', '--save', `./vendor/${tarball}`], here);
console.log(`Installed ${tarball}`);
