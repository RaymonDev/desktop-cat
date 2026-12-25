// The version of the next release: package.json says major.minor (and the first patch), and every
// release after that counts up by itself. Reads the tags of this clone, prints e.g. 1.1.3.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function next(base, tags) {
  const [M, m, p] = base.split('.').map(Number), used = tags.map((t) => /^v(\d+)\.(\d+)\.(\d+)$/.exec(t.trim())).filter((r) => r && +r[1] === M && +r[2] === m).map((r) => +r[3]);
  return `${M}.${m}.${Math.max(p, ...used.map((u) => u + 1))}`;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(next(JSON.parse(readFileSync('package.json', 'utf8')).version, execFileSync('git', ['tag', '--list', 'v*'], { encoding: 'utf8' }).split('\n')));
