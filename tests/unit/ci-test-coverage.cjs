// Every test file in tests/unit must be run by a step in scripts/ci/steps.mjs (by name or glob),
// or be listed in NOT_RUN with the documented reason (docs/testing.md). New tests cannot go unrun silently.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
// file -> reason it is deliberately not run by local CI. Keep in step with docs/testing.md.
const NOT_RUN = {};

const pattern = glob => new RegExp(`^${glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*')}$`);

test('every tests/unit test file is run by a local CI step or documented as not run', async () => {
  const { STEPS } = await import(path.join(root, 'scripts/ci/steps.mjs'));
  const patterns = STEPS.flatMap(step => [
    ...[...step.run.matchAll(/tests\/unit\/\S+/g)].map(([token]) => pattern(token.replace(/['"]/g, ''))),
    ...[...step.run.matchAll(/discover -s tests\/unit -p '([^']+)'/g)].map(([, glob]) => pattern(`tests/unit/${glob}`)),
  ]);
  const files = fs.readdirSync(path.join(root, 'tests/unit')).filter(name => /\.(c?js|mjs|py)$/.test(name)).map(name => `tests/unit/${name}`);
  const unrun = files.filter(file => !NOT_RUN[file] && !patterns.some(re => re.test(file)));
  assert.deepEqual(unrun, [], 'Add these files to a step in scripts/ci/steps.mjs, or document why they are not run in docs/testing.md and NOT_RUN');
  for (const file of Object.keys(NOT_RUN)) assert.ok(files.includes(file), `${file} is listed in NOT_RUN but does not exist`);
});
