// Exécute les mêmes tests sur le code réellement copié dans Bloxd.
const { spawnSync } = require('node:child_process');
const result = spawnSync(process.execPath, ['--test', 'tests/world-code.test.cjs'], {
  env: { ...process.env, NO_EXIT_TEST_CODE: 'world-code/worldCode.js' },
  stdio: 'inherit',
});
if (result.error) { console.error(result.error); process.exitCode = 1; }
else process.exitCode = result.status === null ? 1 : result.status;
