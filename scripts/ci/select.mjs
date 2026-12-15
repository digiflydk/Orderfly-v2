// Risk-based step selection for `npm run ci -- --base <sha>` (PO decision 2026-12-14).
// Every changed file is classified by the fail-closed matrix below:
//   FULL_RUN   shared runtime, release and test infrastructure, database rules/indexes/migrations: run every step;
//   RULES      path -> product domains (first match wins);
//   TEST_FILES the steps that run or load the file (its dependency graph decides);
//   no match   run every step.
// Only changes inside LOW_RISK_DOMAINS (and test-only changes) are selected; anything else runs every step.
// Selected = `always` steps (on any non-docs change) + steps whose domains were touched + steps whose
// test files, or any source those tests load, changed. Every other step is reported with its reason.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

// Allowlist (owner decision 2026-12-14): a change is risk-selected only when every changed product file maps
// to these low-risk areas (no login, access, payment, order or customer data) and no security rule fires.
// Everything else runs every step.
export const LOW_RISK_DOMAINS = ['docs', 'release', 'menu-card', 'games', 'website', 'landing'];

export const DOMAINS = ['core', 'build', 'docs', 'release', 'storefront', 'checkout', 'orders', 'payments', 'printing',
  'receipts', 'qr', 'menu-card', 'loyalty', 'games', 'website', 'landing', 'admin', 'access', 'customers', 'feedback',
  'mail', 'marketing', 'tracking', 'firestore', 'local-qa'];

export const FULL_RUN = [
  ['{package.json,package-lock.json}', 'dependency or script change in package.json/package-lock.json'],
  ['{next.config.*,tsconfig.json,tailwind.config.*,postcss.config.*,apphosting.yaml,.nvmrc,.firebaserc}', 'build or hosting configuration'],
  ['{middleware.ts,src/middleware.ts}', 'request middleware'],
  ['src/app/{layout.tsx,error.tsx,global-error.tsx,globals.css,fonts/**}', 'app shell or global styles'],
  ['{public/fonts/**,src/components/ui/**,src/components/{icons,logo}.tsx,src/hooks/{use-toast,use-mobile}.*}', 'shared UI primitive'],
  ['src/lib/{firebase*.ts,firestore-*.ts,local-qa-*.ts,server/firestore-compat.ts}', 'shared data runtime (Firebase, emulator guard)'],
  ['src/lib/{env,runtime,log,logger,utils,url,money,query-utils,server-action-error,public-read,public-native-records,optional-image-url,optional-storage,after-first-paint}.ts', 'shared runtime library'],
  ['src/{types.ts,types/**,lib/utils/**,lib/http/**,lib/next/**}', 'shared runtime library'],
  ['src/lib/{access/**,auth/**,terminal-auth/**,permissions.ts,integrations/platform-access.ts,loyalty/stamp-card/portal-http.ts,marketing/auth.ts,feedback/access.ts,printing/device-auth*.ts,printing/cloudprnt-http-auth.ts}', 'authentication, access or session'],
  ['{src/**/*{session,auth,login,logout,credential,password,token}*{,/**},src/lib/loyalty/stamp-card/{membership,http}.ts}', 'authentication, login or session entry point'],
  ['{src/app/api/loyalty/*/{verify,discount-invitation}/**,src/app/api/admin/**,src/app/api/integrations/mpanel/**,src/lib/integrations/esmeralda-customer-contract.ts,src/app/superadmin/{roles,users}/**,src/components/superadmin/{role-form-page,user-form}.tsx}', 'session issuing, machine secret or role and permission change'],
  ['{firestore.access.rules,firebase.json,firebase.access.json,docs/*-firestore-indexes.json,scripts/migrations/**,scripts/firestore-*.mjs,scripts/prepare-platform-firestore-rules.mjs,supabase/**}', 'database rules, indexes or migrations'],
  ['{scripts/ci/**,.github/**,tests/helpers/load-ts*.cjs}', 'release or test infrastructure'], // except a steps.mjs change that only adds steps or changes commands (stepsChangedOnly)
];

// Security by content, so a new file or a file in an unexpected place is caught too (changedSince):
// a changed src file that, before or after the change, issues or checks sessions, reads credentials from a
// request, compares secrets or signs requests runs everything; so does one that, before or after the change,
// imports from the authentication/access libraries (AUTH_LIBRARIES) or calls a fixed authorization gate (the
// allowlist admits only files with no security code, so a change beside an untouched gate runs everything too),
// and any changed line (added or removed) that names a permission, denies access or compares a brand/location boundary.
export const SECURITY_CONTENT = /timingSafeEqual|createHmac|randomBytes|cookies\(\)|[Ss]ecret\b|SECRET|Bearer |canAccess|verifyIdToken|createSessionCookie|setSession|isValidMachineSecret|redirect\(['"]\/(admin-)?login|headers\.get\(['"](authorization|x-[\w-]*(token|secret|signature|key))|_TOKEN\b|WWW-Authenticate/i;
export const AUTHORIZATION_GATE = /requireOrderflyAccess|orderflySession|verifiedOrderflyIdentity|authorizeTransaction|executeAuthority|AuthorityError|nativeCatalog/;
export const AUTHORIZATION_LINE = /[Pp]ermission|['"`](orderfly|opsfly)\.[\w-]+:[\w-]+|Unauthori[sz]ed|[Ff]orbidden|status:\s*40[13]\b|\b(brandId|locationId|tenantId)\s*[!=]==?|[!=]==?\s*[\w.?]*\b(brandId|locationId|tenantId)\b/;
const AUTH_LIBRARIES = /^(authentication, access or session|authentication, login or session entry point|session issuing, machine secret or role and permission change)$/;
// The first module a file imports from the authentication/access libraries, if any.
const authImport = (file, text) => [...text.matchAll(/(?:from|import\(|require\()\s*['"]([^'"]+)['"]/g)].map(m => m[1])
  .find(spec => /^(@\/|\.)/.test(spec) && ['', '.ts', '.tsx', '/index.ts'].some(ext => AUTH_LIBRARIES.test(classify(
    path.posix.normalize(spec.startsWith('@/') ? `src/${spec.slice(2)}` : path.posix.join(path.posix.dirname(file), spec)) + ext).full ?? '')));

// Files whose steps are those that run or load them.
export const TEST_FILES = '{tests/unit/**,tests/fixtures/**,tests/helpers/**}';

export const RULES = [
  // Documentation and process (a docs-only change runs only the steps with domain `docs`).
  ['docs/releases.md', ['docs', 'release']],
  ['{docs/**,developer/**,developer-specs/**,.claude/**,**/*.md}', ['docs']],
  // Tests and test tooling outside the dependency graph.
  ['tests/firestore/**', ['firestore']],
  ['{tests/local-qa/**,scripts/local-qa/**}', ['local-qa']],
  ['tests/visual-baselines/**', ['admin']],
  ['{tests/*.spec.ts,tests/{payments,payments-admin,integration}/**,playwright.config.ts}', []], // Playwright/integration suites: not run by `npm run ci`
  // Scripts and static content.
  ['{scripts/{preview,website}-*,scripts/package-*.py,scripts/test-mpanel-host.cjs,preview/**,mpanel/**,design/**,attached_assets/**}', ['website']],
  ['{scripts/{esmeralda-menu-thumbnails,lighthouse-*}.cjs,scripts/data/**,scripts/ashiqs-product-options.mjs,public/**}', ['storefront']],
  ['scripts/qr-retention-readiness.mjs', ['qr']],
  ['{scripts/delivery/**,scripts/commerce-metrics-report.cjs}', ['checkout']],
  ['scripts/ops/dully/**', ['customers', 'feedback']],
  ['scripts/backfill-global-cookie-index.cjs', ['tracking']],
  // Product areas in src (specific before catch-all).
  ['{src/app/superadmin/menu-cards/**,src/app/[[]brandSlug]/menukort/**,src/lib/menu-card/**,src/components/menu-card/**}', ['menu-card']],
  ['{src/app/superadmin/receipts/**,src/app/api/superadmin/receipts/**,src/lib/receipts/**,src/lib/server/guest-receipt.ts}', ['receipts']],
  ['src/components/receipts/**', ['receipts', 'printing']],
  ['{src/app/superadmin/{printers,print-log}/**,src/app/api/{cloudprnt,cloudprnt-pilot,epson-sdp,epson-sdp-pilot}/**,src/app/api/superadmin/{printers,print-log}/**,src/app/{api/,}merchant/printers/**,src/lib/printing/**,src/components/superadmin/automatic-print-settings.tsx}', ['printing']],
  ['{src/app/superadmin/qr-codes/**,src/app/api/qr/**,src/app/q/**,src/app/R/**,src/lib/qr/**}', ['qr']],
  ['{src/app/superadmin/loyalty/**,src/app/[[]brandSlug]/club/**,src/app/api/loyalty/**,src/app/{api/,}merchant/{loyalty,stamp-card,redeem}/**,src/components/superadmin/loyalty/**,src/lib/loyalty/**}', ['loyalty']],
  ['{src/app/superadmin/games/**,src/app/games/**,src/app/api/{public,integrations}/games/**,src/app/merchant/merchant-games.tsx,src/components/games/**,src/lib/games/**}', ['games']],
  ['{src/app/superadmin/feedback/**,src/app/{feedback,feedback-admin}/**,src/app/api/{feedback-admin,reviews}/**,src/app/api/internal/feedback/**,src/app/api/integrations/esmeralda/{feedback,notifications}/**,src/components/feedback/**,src/components/superadmin/{feedback-*,pending-feedback}.tsx,src/lib/feedback/**,src/lib/schemas/feedback.ts,src/lib/integrations/esmeralda-feedback-*.ts}', ['feedback']],
  ['{src/lib/notifications/**,src/lib/templates/**,src/lib/integrations/order-mail-diagnostics.ts}', ['mail']],
  ['{src/app/superadmin/marketing/**,src/app/api/{superadmin,internal}/marketing/**,src/lib/marketing/**}', ['marketing']],
  ['{src/app/superadmin/customers/**,src/app/api/superadmin/customers/**,src/app/api/integrations/esmeralda/customers/**,src/components/superadmin/customer-form.tsx,src/lib/customers/**,src/lib/customer-*.ts,src/lib/integrations/esmeralda-*customer*.ts}', ['customers']],
  ['{src/app/superadmin/website/**,src/app/{esmeralda,brand-site,internal-mpanel-host,internal-web-preview}/**,src/app/api/public/brand-website/**,src/app/api/developer/**,src/lib/{website-*,esmeralda-public-host,web-design-preview*,mpanel-host*}.ts}', ['website']],
  ['{src/app/(public)/**,src/app/page.tsx,src/components/orderfly-landing/**}', ['landing']],
  ['{src/app/superadmin/analytics/**,src/app/api/{analytics,consent}/**,src/app/api/public/cookie-texts/**,src/app/tracking/**,src/api/{analytics,consent}/**,src/lib/analytics/**,src/lib/Admin/analytics/**,src/lib/{analytics*,gtm,cookie-*,consent-sync,brand-tracking-frame}.ts,src/lib/server/{consent-identity,public-cookie-texts}.ts,src/components/{brand-tracking,cookie-consent,cookie-preferences-dialog,storefront-vitals}.tsx,src/components/providers/**,src/components/superadmin/analytics-dashboard-client.tsx,src/context/analytics-context.tsx,src/hooks/use-cookie-texts.ts}', ['tracking']],
  ['src/lib/server/settle-checkout.ts', ['payments', 'checkout']],
  ['{src/app/superadmin/payments/**,src/app/api/{payments,stripe}/**,src/app/merchant/payments/**,src/api/{payments,stripe}/**,src/lib/payments/**,src/lib/{merchant-payment-methods,payment-gateway-secrets,stripe-checkout-failure,paid-order}.ts,src/lib/server/{merchant-payment-settings,payment-settings}.ts,src/components/superadmin/{worldline-*,order-payment-actions}.tsx}', ['payments']],
  ['src/lib/server/{accept-pickup-checkout,pickup-orders}.ts', ['orders', 'checkout']],
  ['{src/app/{kasse,kds,terminal,merchant}/**,src/app/api/{kds,terminal,orders,merchant}/**,src/lib/orders/**,src/lib/{order-id,order-invoice}.ts}', ['orders']],
  ['{src/components/cart/**,src/app/cart-actions.ts,src/context/cart-context.tsx,src/styles/storefront-v2-checkout.css}', ['storefront', 'checkout']],
  ['{src/app/[[]brandSlug]/checkout/**,src/app/checkout/**,src/app/api/{checkout,delivery}/**,src/app/api/internal/delivery/**,src/app/superadmin/{delivery,discounts,standard-discounts,discount-validation,offers-combos-validation}/**,src/components/{checkout,delivery,modals}/**,src/components/superadmin/{discount-form-page,standard-discount-form-page}.tsx,src/context/delivery-price-context.tsx,src/hooks/{use-checkout-keyboard,use-menu-checkout}.ts,src/lib/delivery/**,src/lib/{checkout-*,cart-*,basket-totals,commerce-*,countries,delivery-*,discount-*,promotion-*,automatic-discounts,standard-discount-schema,legacy-promotion-form,optional-checkout,time-slots,fulfillment-time}.ts,src/lib/server/{checkout-discounts,discount-capacity,stale-discount-holds,promotion-timestamp,record-commerce-metric}.ts}', ['checkout']],
  ['{src/app/[[]brandSlug]/**,src/app/m3/**,src/app/storefront-actions.ts,src/app/{robots.txt,sitemap.xml}/**,src/app/icon.png}', ['storefront']],
  ['{src/app/api/{storefront,storefront-image,ops,public}/**,src/app/superadmin/{allergens,categories,combos,food-categories,products,toppings,upsells}/**}', ['storefront']],
  ['{src/components/{catalog,layout,product,storefront,superadmin/products,superadmin/upsells}/**,src/components/{location-card,sticky-cta}.tsx}', ['storefront']],
  ['src/components/superadmin/{product-*,category-form-page,combo-form-page,food-category-form,topping-*,upsell-*,storefront-overview,brand-appearance*}.tsx', ['storefront', 'admin']],
  ['{src/context/**,src/hooks/use-storefront-path.ts,src/styles/{commerce-ui,storefront-v2}.css,src/lib/server/**,src/lib/data/**,src/lib/superadmin/{product-*,topping-*,storefront-overview}.ts}', ['storefront']],
  ['src/lib/{storefront-*,menu-*,product-*,online-product,catalog-display,combo-*,topping-*,option-presentation,upsell-*,relevant-upsell-products,handled-upsells,images,esmeralda-menu-images,esmeralda-v2-host,synthetic-product,brand-*,brands.server,locations.server,location-header,resolve-active-location,m3pizza-order-flow}.ts', ['storefront']],
  ['src/ai/**', ['storefront', 'admin']],
  ['{src/app/api/health/**,src/components/common/release-version.tsx}', ['release', 'admin']],
  ['{src/app/mapp/**,src/components/superadmin/access-denied-page.tsx}', ['access', 'admin']],
  ['{src/app/superadmin/**,src/app/admin/**,src/app/{brand-safe,superadmin-safe,(diag),(smoke),env-debug,verify}/**,src/app/openapi.json/**,src/app/api/{superadmin,debug,diag,env,docs,redoc,ok,ping,home-probe}/**}', ['admin']],
  ['{src/components/{admin,superadmin,common,qa}/**,src/lib/{superadmin,Admin,cms-admin,debug,openapi}/**,src/lib/{kpis.server,code-review-mock-data,order-mock-data,mpanel-admin-cutover}.ts,src/lib/integrations/mpanel-platform-admin.ts,src/config/**,src/diag/**,src/hooks/use-sa-filters.ts,src/styles/admin-ui.css}', ['admin']],
];

// Globs: ** any path, * within a segment, {a,b} alternatives (nestable), [[] a literal bracket.
export function globToRegExp(glob) {
  let re = '', depth = 0;
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') { re += glob[i + 2] === '/' ? '(?:.*/)?' : '.*'; i += glob[i + 2] === '/' ? 2 : 1; }
    else if (c === '*') re += '[^/]*';
    else if (c === '{') { re += '(?:'; depth++; }
    else if (c === '}') { re += ')'; depth--; }
    else if (c === ',' && depth) re += '|';
    else if (c === '[') { const end = glob.indexOf(']', i); re += glob.slice(i, end + 1).replace(/[\\^]/g, '\\$&'); i = end; }
    else re += /[.+?^$()|\\]/.test(c) ? `\\${c}` : c;
  }
  return new RegExp(`^${re}$`);
}
const compile = table => table.map(([glob, value]) => [globToRegExp(glob), value, glob]);
const FULL_RE = compile(FULL_RUN), RULES_RE = compile(RULES), TEST_RE = globToRegExp(TEST_FILES);

// { full: reason } | { domains } | { test: true } | { unknown: true }
export function classify(file) {
  for (const [re, reason] of FULL_RE) if (re.test(file)) return { full: reason };
  if (TEST_RE.test(file)) return { test: true };
  for (const [re, domains] of RULES_RE) if (re.test(file)) return { domains };
  return { unknown: true };
}

// The files each step's command names (plus its `inputs`) and every repository file they load,
// transitively: imports/requires (with the @/ alias) and repository paths written as string literals.
export function stepDependencies(steps, tracked, root) {
  const files = new Set(tracked), cache = new Map(), folders = new Map();
  // Every tracked file under a src folder (two levels or deeper, so a bare alias like @/components/ is not one): a test that reads or imports from a folder named by a literal
  // (or the fixed part of a `${}` template) depends on all of it, so nothing behind a built path is missed.
  const folder = dir => {
    if (!folders.has(dir)) folders.set(dir, /^src\/[^/]+\/./.test(dir) ? tracked.filter(f => f.startsWith(`${dir}/`)) : []);
    return folders.get(dir);
  };
  const resolve = (from, spec) => {
    // A bare script name (path.join(__dirname, 'child.cjs')) is a sibling of the file that names it.
    const sibling = !spec.includes('/') && /\.(c|m)?[jt]sx?$/.test(spec);
    const base = spec.startsWith('@/') ? `src/${spec.slice(2)}` : spec.startsWith('.') || sibling ? path.posix.join(path.posix.dirname(from), spec) : spec;
    // Tests also build source paths from a src-relative string, e.g. src('app/[brandSlug]/club/portal-frame').
    const roots = (/^[.@]/.test(spec) ? [base] : [base, `src/${base}`]).map(r => path.posix.normalize(r).replace(/\/$/, ''));
    for (const r of roots)
      for (const ext of ['', '.ts', '.tsx', '.js', '.cjs', '.mjs', '.json', '/index.ts', '/index.tsx', '/index.js'])
        if (files.has(r + ext)) return [r + ext];
    for (const r of roots) if (folder(r).length) return folder(r);
    return [];
  };
  const direct = file => {
    if (cache.has(file)) return cache.get(file);
    const out = new Set(); cache.set(file, out);
    if (!/\.(c|m)?[jt]sx?$|\.(css|json|py|html)$/.test(file)) return out;
    let source; try { source = readFileSync(path.join(root, file), 'utf8'); } catch { return out; }
    const specs = [...source.matchAll(/['"`]([^'"`\s${}]+)['"`]/g)].map(m => m[1])
      .concat([...source.matchAll(/`([^`\s$]*\/)[^`\s/]*\$\{/g)].map(m => m[1]));
    for (const spec of specs) {
      if (!/^(@\/|\.\.?\/|[\w-]+\/)|^[\w.-]+\.(c|m)?[jt]sx?$/.test(spec)) continue;
      for (const hit of resolve(file, spec)) out.add(hit);
    }
    return out;
  };
  return steps.map(step => {
    const roots = [...(step.run.match(/(?:tests|scripts)\/[\w./*-]+/g) || []), ...(step.inputs || [])]
      .flatMap(glob => { if (files.has(glob)) return [glob]; const re = globToRegExp(glob); return tracked.filter(f => re.test(f)); });
    const seen = new Set(), queue = [...roots];
    while (queue.length) { const f = queue.pop(); if (!seen.has(f)) { seen.add(f); queue.push(...direct(f)); } }
    return seen;
  });
}

// changed: [{ file, versionOnly?, stepsChanged? }]. Returns the plan run.mjs executes and reports.
export function plan(steps, changed, deps) {
  const full = [], unknown = [], outside = [], domains = new Set(), unrun = [], edited = new Set();
  let stepsEdited = false;
  const loaders = file => steps.map((s, i) => deps[i].has(file) ? i : -1).filter(i => i >= 0);
  for (const { file, versionOnly, stepsChanged, security } of changed) {
    if (security) { full.push(`${file}: ${security}`); continue; }
    if (versionOnly) { domains.add('release'); continue; }
    if (stepsChanged) { stepsEdited = true; stepsChanged.forEach(name => edited.add(name)); continue; }
    const c = classify(file);
    if (c.full) full.push(`${file}: ${c.full}`);
    else if (c.unknown) unknown.push(file);
    else if (c.domains) {
      c.domains.forEach(d => domains.add(d));
      const risky = c.domains.filter(d => !LOW_RISK_DOMAINS.includes(d));
      if (risky.length) outside.push(`${file} (${risky.join(', ')})`);
    }
    else {
      const owners = loaders(file);
      if (!owners.length) unrun.push(file);
      for (const i of owners) if (!steps[i].always) steps[i].domains.forEach(d => domains.add(d));
    }
  }
  for (const file of unknown) full.push(`${file}: matches no rule in scripts/ci/select.mjs (fail closed)`);
  for (const file of outside) full.push(`${file}: outside the low-risk allowlist`);
  if (!changed.length) full.push('no changed files against the base');
  const codeChanged = [...domains].some(d => d !== 'docs') || stepsEdited || changed.some(c => classify(c.file).test);
  const result = steps.map((step, i) => {
    if (full.length) return { selected: true, why: 'full run' };
    if (step.always && codeChanged) return { selected: true, why: 'always' };
    if (edited.has(step.name)) return { selected: true, why: 'step added or its command changed in steps.mjs' };
    const hit = step.domains.filter(d => domains.has(d));
    if (hit.length) return { selected: true, why: `domains ${hit.join(', ')} changed` };
    const loaded = changed.map(c => c.file).filter(f => deps[i].has(f));
    if (loaded.length) return { selected: true, why: `runs or loads changed ${loaded.slice(0, 2).join(', ')}${loaded.length > 2 ? ` (+${loaded.length - 2})` : ''}` };
    return { selected: false, why: step.always ? 'always step, but only documentation changed' : `domains ${step.domains.join(', ')} not touched; none of its tests or the files they load changed` };
  });
  return { full: full.length > 0, reasons: full, domains: [...domains].sort(), unrun, steps: result };
}

export const STEPS_FILE = 'scripts/ci/steps.mjs';
const parseSteps = text => { try { return new Function(text.replace(/export const STEPS\s*=/, 'return '))(); } catch { return null; } };

/**
 * The names of the steps a steps.mjs change adds or whose command (`run`, `inputs`) it changes, when that is
 * all it does; null (a full run) when a step is removed or renamed, or its domains, `always`, `needs` or
 * source change, because that alters the gates themselves.
 */
export function stepsChangedOnly(beforeText, afterText) {
  const before = parseSteps(beforeText ?? ''), after = parseSteps(afterText ?? '');
  if (!Array.isArray(before) || !Array.isArray(after)) return null;
  const old = new Map(before.map(step => [step.name, step])), names = [];
  if (before.some(step => !after.some(next => next.name === step.name))) return null;
  for (const step of after) {
    const prior = old.get(step.name);
    if (!prior) { names.push(step.name); continue; }
    const gate = ({ run, inputs, ...rest }) => JSON.stringify(rest);
    if (gate(prior) !== gate(step)) return null;
    if (prior.run !== step.run || JSON.stringify(prior.inputs ?? []) !== JSON.stringify(step.inputs ?? [])) names.push(step.name);
  }
  return names;
}

// Changed files between the merge base of <base> and HEAD, plus uncommitted tracked changes. Renames are
// listed as a deletion and an addition, so the old path is classified too; deleted paths stay in `tracked`
// so the steps that still name or load them are found.
// package.json/package-lock.json count as a release-number change when only `version` differs.
export function changedSince(base, root) {
  const git = (...a) => execFileSync('git', ['-c', 'core.quotePath=false', ...a], { cwd: root, encoding: 'utf8' });
  const mergeBase = git('merge-base', base, 'HEAD').trim();
  const diff = (...a) => git('diff', '--name-only', '--no-renames', ...a).split('\n');
  const files = [...new Set([...diff(`${mergeBase}...HEAD`), ...diff('HEAD')])].filter(Boolean);
  const deleted = [...diff('--diff-filter=D', `${mergeBase}...HEAD`), ...diff('--diff-filter=D', 'HEAD')].filter(Boolean);
  const withoutVersion = text => {
    try {
      const json = JSON.parse(text); delete json.version;
      if (json.packages?.['']) delete json.packages[''].version;
      return JSON.stringify(json);
    } catch { return null; }
  };
  const show = (rev, file) => { try { return execFileSync('git', ['show', `${rev}:${file}`], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; } };
  const readNow = file => { try { return readFileSync(path.join(root, file), 'utf8'); } catch { return null; } };
  const tracked = [...new Set([...git('ls-files', '--cached', '--others', '--exclude-standard').split('\n'), ...deleted])].filter(Boolean);
  const security = file => {
    if (!/^src\/.*\.(c|m)?[jt]sx?$/.test(file)) return null;
    const texts = [show(mergeBase, file), readNow(file) ?? ''];
    const hit = texts.map(text => text.match(SECURITY_CONTENT)?.[0]).find(Boolean);
    if (hit) return `security-sensitive code (${hit.trim()})`;
    const gate = texts.map(text => text.match(AUTHORIZATION_GATE)?.[0] ?? authImport(file, text)).find(Boolean);
    if (gate) return `contains an authorization check (${gate})`;
    const line = git('diff', mergeBase, '--', file).split('\n').find(l => /^[+-](?![+-])/.test(l) && AUTHORIZATION_LINE.test(l));
    return line ? `authorization check changed (${line.match(AUTHORIZATION_LINE)[0]})` : null;
  };
  return {
    mergeBase, tracked,
    changed: files.map(file => {
      const sensitive = security(file);
      if (sensitive) return { file, security: sensitive };
      if (file === STEPS_FILE) { const names = stepsChangedOnly(show(mergeBase, file), readNow(file)); return names ? { file, stepsChanged: names } : { file }; }
      if (!['package.json', 'package-lock.json'].includes(file)) return { file };
      let now; try { now = readFileSync(path.join(root, file), 'utf8'); } catch { return { file }; }
      const before = withoutVersion(show(mergeBase, file));
      return { file, versionOnly: before !== null && before === withoutVersion(now) };
    }),
  };
}
