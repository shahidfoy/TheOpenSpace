// Every PR bumps the version (CONTRIBUTING.md, "Versioning and releases").
//   node scripts/version.mjs bump <major|minor|patch|title>   raise package.json + lock, and move CHANGELOG's
//                                                             Unreleased notes under the new version
//   node scripts/version.mjs check <base version> <PR title>  CI: fail unless this tree bumps enough over base
// "title" works the level out from a Conventional Commits title in $PR_TITLE.
import { readFileSync, writeFileSync } from 'node:fs';

const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const parse = (v) => {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?$/.exec(v || '');
  if (!m) throw new Error(`not a semver version: ${v}`);
  return m.slice(1, 4).map(Number);
};
const cmp = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
const LEVELS = ['patch', 'minor', 'major'];

// the least bump a PR title asks for; before 1.0 a breaking change is a minor bump (semver's 0.x rule)
export function levelFor(title, base) {
  const m = /^(\w+)(\([^)]*\))?(!)?:/.exec(title || '');
  if (!m) throw new Error(`PR title is not Conventional Commits: ${title}`);
  if (m[3]) return base[0] === 0 ? 'minor' : 'major';
  return m[1] === 'feat' ? 'minor' : 'patch';
}

export function bumped(base, level) {
  const [M, m, p] = base;
  return level === 'major' ? [M + 1, 0, 0] : level === 'minor' ? [M, m + 1, 0] : [M, m, p + 1];
}

// how big a step a → b is: the highest part that changed
function step(a, b) {
  return a[0] !== b[0] ? 'major' : a[1] !== b[1] ? 'minor' : 'patch';
}

function bump(arg) {
  const pkg = read('package.json'), cur = parse(pkg.version);
  const level = arg === 'title' ? levelFor(process.env.PR_TITLE, cur) : arg;
  if (!LEVELS.includes(level)) throw new Error(`level must be major, minor, patch or title, not ${arg}`);
  const next = bumped(cur, level).join('.');
  pkg.version = next;
  writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n');
  const lock = read('package-lock.json');
  lock.version = next;
  if (lock.packages?.['']) lock.packages[''].version = next;
  writeFileSync('package-lock.json', JSON.stringify(lock, null, 2) + '\n');

  // CHANGELOG: the Unreleased notes become this version's, with a fresh empty Unreleased above them
  let log = readFileSync('CHANGELOG.md', 'utf8');
  const date = new Date().toISOString().slice(0, 10);
  log = log.replace(/^## \[Unreleased\][ \t]*$/m, `## [Unreleased]\n\n## [${next}] - ${date}`);
  const prev = cur.join('.');
  log = log.replace(
    /^\[Unreleased\]: (.*)\/compare\/v[^.\s]+\.[^.\s]+\.[^.\s]+\.\.\.HEAD$/m,
    `[Unreleased]: $1/compare/v${next}...HEAD\n[${next}]: $1/compare/v${prev}...v${next}`,
  );
  writeFileSync('CHANGELOG.md', log);
  console.log(`${cur.join('.')} → ${next} (${level})`);
}

function check(baseVersion, title) {
  const base = parse(baseVersion), pkg = read('package.json'), lock = read('package-lock.json');
  const errors = [];
  let head;
  try { head = parse(pkg.version); } catch (e) { errors.push(e.message); }
  if (lock.version !== pkg.version || (lock.packages?.[''] && lock.packages[''].version !== pkg.version))
    errors.push(`package-lock.json says ${lock.version}, package.json says ${pkg.version}: run npm install`);
  if (head) {
    const need = levelFor(title, base), want = bumped(base, need).join('.');
    if (cmp(head, base) <= 0) {
      errors.push(`version ${pkg.version} is not above main's ${baseVersion}. Bump it: npm run bump -- ${need} (→ ${want})`);
    } else if (LEVELS.indexOf(step(base, head)) < LEVELS.indexOf(need)) {
      errors.push(`"${title}" needs at least a ${need} bump (→ ${want}), but ${baseVersion} → ${pkg.version} is a ${step(base, head)} bump`);
    }
    const esc = pkg.version.replace(/\./g, '\\.');
    if (!new RegExp(`^## \\[${esc}\\]`, 'm').test(readFileSync('CHANGELOG.md', 'utf8')))
      errors.push(`CHANGELOG.md has no "## [${pkg.version}]" heading: move the Unreleased notes under it`);
  }
  for (const e of errors) console.log(`::error::${e}`);
  if (errors.length) process.exit(1);
  console.log(`version ${baseVersion} → ${pkg.version} ok for "${title}"`);
}

const [cmd, ...args] = process.argv.slice(2);
try {
  if (cmd === 'bump') bump(args[0] || 'title');
  else if (cmd === 'check') check(args[0], args.slice(1).join(' ') || process.env.PR_TITLE);
  else throw new Error('usage: version.mjs bump <major|minor|patch|title> | check <base version> <PR title>');
} catch (e) {
  console.error(`::error::${e.message}`);
  process.exit(1);
}
