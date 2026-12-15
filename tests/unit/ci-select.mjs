// Risk-based local CI selection (scripts/ci/select.mjs): fail-closed matrix, closed domain vocabulary
// and the plans for typical releases.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { STEPS } from '../../scripts/ci/steps.mjs';
import { DOMAINS, RULES, classify, plan, stepDependencies, changedSince, stepsChangedOnly } from '../../scripts/ci/select.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const tracked = execFileSync('git', ['-c', 'core.quotePath=false', 'ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
const deps = stepDependencies(STEPS, tracked, root);
const run = files => plan(STEPS, files.map(file => typeof file === 'string' ? { file } : file), deps);
const names = p => STEPS.filter((_, i) => p.steps[i].selected).map(s => s.name);
const always = STEPS.filter(s => s.always).map(s => s.name);

test('every step has known domains and every rule uses the closed vocabulary', () => {
  assert.equal(new Set(DOMAINS).size, DOMAINS.length);
  for (const step of STEPS) {
    assert.ok(Array.isArray(step.domains) && step.domains.length, `${step.name} has domains`);
    for (const d of step.domains) assert.ok(DOMAINS.includes(d), `${step.name}: unknown domain ${d}`);
  }
  for (const [glob, domains] of RULES) for (const d of domains) assert.ok(DOMAINS.includes(d), `${glob}: unknown domain ${d}`);
  for (const name of ['Typecheck', 'Core browser regression', 'Build']) assert.ok(always.includes(name), `${name} is always run`);
});

test('every step is always run or reachable from at least one path rule', () => {
  const reachable = new Set(RULES.flatMap(([, domains]) => domains));
  for (const step of STEPS) assert.ok(step.always || step.domains.some(d => reachable.has(d)), `${step.name} is unreachable`);
});

test('every step that names test files finds them in the repository', () => {
  STEPS.forEach((step, i) => {
    if (/(tests|scripts)\//.test(step.run)) assert.ok(deps[i].size > 0, `${step.name}: no files found for its command`);
  });
});

test('a docs-only change runs only the cheap documentation steps', () => {
  const p = run(['docs/printing.md', 'docs/qr-menukort/admin.md', 'AGENTS.md']);
  assert.equal(p.full, false);
  assert.deepEqual(p.domains, ['docs']);
  assert.deepEqual(names(p), STEPS.filter(s => s.domains.includes('docs')).map(s => s.name));
  assert.ok(names(p).includes('Typecheck') && !names(p).includes('Build') && !names(p).includes('Core browser regression'));
  p.steps.forEach((s, i) => assert.ok(s.why, `${STEPS[i].name} has a reason`));
});

test('a menu-card-only change runs the menu-card steps and the always steps, not printing or website', () => {
  const p = run(['src/lib/menu-card/pages.ts', 'src/components/menu-card/menu-card-reader.tsx',
    'src/app/superadmin/menu-cards/page.tsx', 'tests/unit/menu-card-browser.cjs', 'docs/qr-menukort/offentlig-side.md']);
  assert.equal(p.full, false);
  assert.ok(p.domains.includes('menu-card'));
  for (const name of [...always, 'QR menu card admin and public page browser regression']) assert.ok(names(p).includes(name), name);
  for (const step of STEPS.filter(s => !s.always && (s.domains.includes('printing') || s.domains.includes('website'))))
    assert.ok(!names(p).includes(step.name), `${step.name} is not selected`);
  const skipped = p.steps.find((s, i) => STEPS[i].name === 'Printer routing preview regression');
  assert.match(skipped.why, /domains printing not touched/);
});

test('a changed test file runs the steps that run it', () => {
  const p = run(['tests/unit/printing-routing.cjs']);
  assert.equal(p.full, false);
  assert.ok(names(p).includes('Printer routing preview regression'));
  assert.ok(names(p).includes('Build'), 'a test change is a code change: always steps run');
});

test('a source file selects every step whose tests load it, whatever its domain', () => {
  const file = 'src/components/games/ScratchCard.tsx', p = run([file]);
  assert.equal(p.full, false);
  const loaders = STEPS.filter((_, i) => deps[i].has(file)).map(s => s.name);
  assert.ok(loaders.includes('Esmeralda V2 image generation, routing and exact-source checks'), 'a storefront step loads the games component');
  for (const name of loaders) assert.ok(names(p).includes(name), name);
});

test('paths a test builds from a src-relative string, a folder, a template prefix or a sibling script name are dependencies too', () => {
  // tests/unit/loyalty-benefits-browser.cjs loads src('app/[brandSlug]/club/portal-frame'), which imports brand-styles.
  assert.ok(names(run(['src/lib/feedback/brand-styles.ts'])).includes('Club campaign service and browser regressions'));
  const repo = mkdtempSync(path.join(os.tmpdir(), 'ci-deps-'));
  try {
    const files = { 'tests/unit/a.cjs': "const dir = 'src/app/x'; const route = k => `src/lib/routes/${k}/route.ts`; spawn(path.join(__dirname, 'child.cjs'));", 'tests/unit/child.cjs': "require('../../src/lib/settle.ts');", 'src/lib/settle.ts': '', 'src/app/x/page.tsx': '', 'src/lib/routes/kds/route.ts': '', 'src/lib/other.ts': '' };
    for (const [file, text] of Object.entries(files)) { execFileSync('mkdir', ['-p', path.dirname(path.join(repo, file))]); writeFileSync(path.join(repo, file), text); }
    const [seen] = stepDependencies([{ name: 'A', run: 'node tests/unit/a.cjs', domains: ['admin'] }], Object.keys(files), repo);
    assert.deepEqual([...seen].sort(), ['src/app/x/page.tsx', 'src/lib/routes/kds/route.ts', 'src/lib/settle.ts', 'tests/unit/a.cjs', 'tests/unit/child.cjs']);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

test('authentication, login and session entry points anywhere in src force a full run', () => {
  for (const file of ['src/app/api/admin/session/route.ts', 'src/lib/loyalty/stamp-card/membership.ts', 'src/app/[brandSlug]/club/login/page.tsx', 'src/lib/printing/device-credentials-service.ts'])
    assert.match(run([file]).reasons.join(), /authentication, login or session entry point/, file);
  for (const file of ['src/app/api/loyalty/[brandSlug]/verify/route.ts', 'src/app/api/loyalty/[brandSlug]/discount-invitation/accept/route.ts', 'src/app/api/admin/mpanel/route.ts', 'src/app/api/integrations/mpanel/launch/route.ts', 'src/lib/integrations/esmeralda-customer-contract.ts', 'src/app/superadmin/roles/actions.ts'])
    assert.match(run([file]).reasons.join(), /session issuing, machine secret or role and permission change/, file);
});

test('unknown paths, shared runtime and release infrastructure force a full run', () => {
  for (const file of ['src/lib/new-area.ts', 'new-root-file.txt', 'scripts/ci/run.mjs', 'scripts/ci/steps.mjs',
    '.github/workflows/firestore-rules.yml', 'next.config.js', 'src/middleware.ts', 'src/app/layout.tsx', 'src/lib/firebase-admin.ts',
    'src/lib/access/policy.ts', 'src/components/ui/button.tsx', 'firestore.access.rules', 'docs/qr-firestore-indexes.json',
    'scripts/migrations/x.mjs', 'tests/helpers/load-ts.cjs', 'package.json']) {
    const p = run([file]);
    assert.equal(p.full, true, file);
    assert.ok(p.steps.every(s => s.selected), file);
    assert.match(p.reasons[0], new RegExp(file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.equal(classify('src/lib/new-area.ts').unknown, true);
  assert.equal(run([]).full, true, 'an empty diff cannot be selected from');
});

function tempRepo() {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'ci-select-'));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=ci', '-c', 'user.email=ci@example.invalid', ...a], { cwd: dir, encoding: 'utf8' }).trim();
  const pkg = (version, deps = { next: '15.0.0' }) => {
    writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'x', version, dependencies: deps }, null, 2));
    writeFileSync(path.join(dir, 'package-lock.json'), JSON.stringify({ name: 'x', version, packages: { '': { name: 'x', version, dependencies: deps } } }, null, 2));
  };
  git('init', '-q'); pkg('1.0.0'); git('add', '.'); git('commit', '-qm', 'base');
  return { dir, git, pkg, base: git('rev-parse', 'HEAD') };
}

test('only changes inside the low-risk allowlist are selected; any other product area runs everything', () => {
  assert.equal(run(['src/lib/menu-card/pages.ts', 'src/components/games/CreateCampaignButton.tsx']).full, false);
  for (const file of ['src/lib/printing/routing-preview.ts', 'src/lib/orders/kds-settings.ts', 'src/app/superadmin/feedback/actions.ts', 'src/lib/marketing/config.ts', 'src/app/[brandSlug]/page.tsx', 'src/lib/online-product.ts', 'src/lib/combo-eligibility.ts', 'src/app/superadmin/combos/actions.ts', 'src/lib/cart-restore.ts']) {
    const p = run(['src/lib/menu-card/pages.ts', file]);
    assert.equal(p.full, true, file);
    assert.match(p.reasons.join(), /outside the low-risk allowlist/, file);
  }
  assert.match(run(['src/lib/menu-card/pages.ts', 'scripts/migrations/esmeralda-menu-card-nempos-2026-12-14.mjs']).reasons.join(), /database rules, indexes or migrations/);
  assert.equal(run(['tests/unit/menu-card.cjs']).full, false, 'a test-only change is selected');
  assert.equal(run(['tests/checkout.spec.ts', 'docs/x.md']).full, false, 'Playwright suites npm run ci does not run select nothing');
});

test('package.json with only the version changed is a release-number change, not a full run', () => {
  const repo = tempRepo();
  try {
    repo.pkg('1.1.0'); repo.git('commit', '-qam', 'release');
    const { changed } = changedSince(repo.base, repo.dir);
    assert.deepEqual(changed, [{ file: 'package-lock.json', versionOnly: true }, { file: 'package.json', versionOnly: true }]);
    const p = run([...changed, 'docs/releases.md']);
    assert.equal(p.full, false);
    assert.deepEqual(p.domains, ['docs', 'release']);
  } finally { rmSync(repo.dir, { recursive: true, force: true }); }
});

test('security by content: secret, session or signature code and any file with an authorization gate run everything, wherever the file is', () => {
  const repo = tempRepo();
  try {
    execFileSync('mkdir', ['-p', 'src/lib/menu-card', 'src/app/api/internal/x'], { cwd: repo.dir });
    const write = (file, text) => writeFileSync(path.join(repo.dir, file), text);
    write('src/app/api/internal/x/route.ts', "if (!timingSafeEqual(a, b)) return deny();\n");
    write('src/lib/menu-card/admin.ts', "export async function save() {\n  await requireOrderflyAccess(b, [l], 'edit');\n  return 1;\n}\n");
    write('src/lib/menu-card/pages.ts', 'export const a = 1;\nexport const own = (p, c) => p.brandId === c.brandId;\n');
    repo.git('add', '.'); repo.git('commit', '-qm', 'add');
    const base = repo.git('rev-parse', 'HEAD');
    write('src/app/api/internal/x/route.ts', "if (!timingSafeEqual(a, b)) return deny();\nlog();\n");
    write('src/lib/menu-card/pages.ts', 'export const a = 2;\nexport const own = (p, c) => p.brandId === c.brandId;\n');
    write('src/lib/menu-card/admin.ts', "export async function save() {\n  await requireOrderflyAccess(b, [l], 'edit');\n  return 2;\n}\n");
    repo.git('commit', '-qam', 'edit');
    const byFile = Object.fromEntries(changedSince(base, repo.dir).changed.map(c => [c.file, c.security]));
    assert.match(byFile['src/app/api/internal/x/route.ts'], /security-sensitive code \(timingSafeEqual\)/);
    assert.match(byFile['src/lib/menu-card/admin.ts'], /contains an authorization check \(requireOrderflyAccess\)/, 'a change beside an untouched check runs everything');
    assert.equal(byFile['src/lib/menu-card/pages.ts'], undefined, 'a change beside an untouched tenant comparison is selected; changing the comparison line is not');
    write('src/lib/menu-card/admin.ts', "export async function save() {\n  return 2;\n}\n");
    repo.git('commit', '-qam', 'drop check');
    const removed = changedSince(base, repo.dir).changed.find(c => c.file === 'src/lib/menu-card/admin.ts');
    assert.match(removed.security, /contains an authorization check \(requireOrderflyAccess\)/, 'removing the check runs everything');
    assert.equal(run([removed]).full, true);
  } finally { rmSync(repo.dir, { recursive: true, force: true }); }
});

test('imports from the access libraries, permission names, denials, tenant comparisons and request credentials count as security', () => {
  const repo = tempRepo();
  try {
    execFileSync('mkdir', ['-p', 'src/lib/access', 'src/app/x', 'src/lib/print'], { cwd: repo.dir });
    const write = (file, text) => writeFileSync(path.join(repo.dir, file), text);
    write('src/lib/access/gate.ts', 'export async function requireShopOwner() {}\nexport const FEATURES = [];\n');
    write('src/app/x/landing.ts', "import { FEATURES } from './content';\nexport const a = 1;\n");
    const lines = { gate: "import { requireShopOwner } from '@/lib/access/gate';\nawait requireShopOwner();", relative: "import { requireShopOwner } from '../../lib/access/gate';", permission: "await mutate('d', id, 'orderfly.discounts:delete');", denial: "return json({ error: 'Unauthorized' }, { status: 401 });", tenant: 'if (doc.brandId !== order.brandId) return;' };
    for (const [name, line] of Object.entries(lines)) write(`src/app/x/${name}.ts`, `export async function run() {\n  ${line}\n  return 1;\n}\n`);
    write('src/lib/print/device.ts', "const a = 1;\n");
    repo.git('add', '.'); repo.git('commit', '-qm', 'add');
    const base = repo.git('rev-parse', 'HEAD');
    for (const name of Object.keys(lines)) write(`src/app/x/${name}.ts`, 'export async function run() {\n  return 1;\n}\n');
    write('src/lib/print/device.ts', "const auth = request.headers.get('authorization');\n");
    write('src/app/x/landing.ts', "import { FEATURES } from './content';\nexport const a = 2;\n");
    repo.git('commit', '-qam', 'edit');
    const byFile = Object.fromEntries(changedSince(base, repo.dir).changed.map(c => [c.file, c.security]));
    for (const name of Object.keys(lines)) assert.match(byFile[`src/app/x/${name}.ts`] ?? '', /contains an authorization check|authorization check changed/, name);
    assert.match(byFile['src/lib/print/device.ts'], /security-sensitive code/);
    assert.equal(byFile['src/app/x/landing.ts'], undefined, 'a name that only matches an access-library export is not security');
  } finally { rmSync(repo.dir, { recursive: true, force: true }); }
});

test('a dependency change in package.json forces a full run', () => {
  const repo = tempRepo();
  try {
    repo.pkg('1.1.0', { next: '15.1.0' }); repo.git('commit', '-qam', 'bump next');
    const { changed } = changedSince(repo.base, repo.dir);
    assert.ok(changed.every(c => c.versionOnly === false));
    const p = run(changed);
    assert.equal(p.full, true);
    assert.match(p.reasons.join(), /dependency or script change/);
  } finally { rmSync(repo.dir, { recursive: true, force: true }); }
});

test('a steps.mjs change that only adds steps or changes a command selects those steps; changing the gates runs everything', () => {
  const file = steps => `// steps\nexport const STEPS = ${JSON.stringify(steps)};\n`;
  const a = { name: 'A', source: 's', run: 'node --test tests/unit/a.cjs', needs: [], domains: ['qr'] };
  const b = { name: 'B', source: 's', run: 'node --test tests/unit/b.cjs', needs: [], domains: ['printing'] };
  assert.deepEqual(stepsChangedOnly(file([a]), file([a, b])), ['B'], 'an added step');
  assert.deepEqual(stepsChangedOnly(file([a, b]), file([a, { ...b, run: b.run + ' tests/unit/c.cjs' }])), ['B'], 'a changed command');
  assert.deepEqual(stepsChangedOnly(file([a, b]), file([a, b])), []);
  assert.equal(stepsChangedOnly(file([a, b]), file([a])), null, 'a removed step');
  assert.equal(stepsChangedOnly(file([a, b]), file([a, { ...b, name: 'B2' }])), null, 'a renamed step');
  assert.equal(stepsChangedOnly(file([a, b]), file([a, { ...b, domains: ['qr'] }])), null, 'changed domains');
  assert.equal(stepsChangedOnly(file([a, b]), file([a, { ...b, always: true }])), null, 'changed always');
  assert.equal(stepsChangedOnly('broken', file([a])), null, 'unreadable file');
  const p = run([{ file: 'scripts/ci/steps.mjs', stepsChanged: ['Games editor browser regression'] }]);
  assert.equal(p.full, false);
  assert.deepEqual(names(p).sort(), [...new Set([...always, 'Games editor browser regression'])].sort());
  assert.equal(run(['scripts/ci/select.mjs']).full, true, 'the selector itself still forces a full run');
});

test('a rename is classified by its old path too, so moving a file out of a full-run path still runs everything', () => {
  const repo = tempRepo();
  try {
    execFileSync('mkdir', ['-p', 'src/lib/access', 'src/lib/menu-card'], { cwd: repo.dir });
    writeFileSync(path.join(repo.dir, 'src/lib/access/x.ts'), 'export const guard = 1;\n');
    repo.git('add', '.'); repo.git('commit', '-qm', 'add');
    const base = repo.git('rev-parse', 'HEAD');
    repo.git('mv', 'src/lib/access/x.ts', 'src/lib/menu-card/x.ts'); repo.git('commit', '-qm', 'move');
    const { changed } = changedSince(base, repo.dir);
    assert.deepEqual(changed.map(c => c.file).sort(), ['src/lib/access/x.ts', 'src/lib/menu-card/x.ts']);
    assert.equal(run(changed).full, true);
  } finally { rmSync(repo.dir, { recursive: true, force: true }); }
});

test('a deleted file selects the steps that still name or load it', () => {
  const repo = tempRepo();
  try {
    execFileSync('mkdir', ['-p', 'src/lib/games', 'tests/unit'], { cwd: repo.dir });
    writeFileSync(path.join(repo.dir, 'src/lib/games/reviews.ts'), 'export const reviews = [];\n');
    writeFileSync(path.join(repo.dir, 'tests/unit/site.cjs'), "require('fs').readFileSync('src/lib/games/reviews.ts');\n");
    writeFileSync(path.join(repo.dir, 'tests/unit/gone.cjs'), '');
    repo.git('add', '.'); repo.git('commit', '-qm', 'add');
    const base = repo.git('rev-parse', 'HEAD');
    repo.git('rm', '-q', 'src/lib/games/reviews.ts', 'tests/unit/gone.cjs'); repo.git('commit', '-qm', 'delete');
    const steps = [
      { name: 'Website', run: 'node tests/unit/site.cjs', domains: ['website'] },
      { name: 'Gone', run: 'node --test tests/unit/gone.cjs', domains: ['landing'] },
      { name: 'Other', run: 'true', domains: ['menu-card'] },
    ];
    const { changed, tracked: files } = changedSince(base, repo.dir);
    const p = plan(steps, changed, stepDependencies(steps, files, repo.dir));
    assert.deepEqual(p.steps.map(s => s.selected), [true, true, false]);
  } finally { rmSync(repo.dir, { recursive: true, force: true }); }
});
