// Bundles the functions and the @binday/shared workspace package into lib/index.js.
// Cloud Functions installs only the dependencies in this package.json when deploying,
// so workspace packages must be bundled rather than installed.
import { cpSync, existsSync, rmSync, statSync } from 'node:fs';
import { build } from 'esbuild';

await build({
  entryPoints: ['src/index.ts'],
  outfile: 'lib/index.js',
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  sourcemap: true,
  // Provided by Cloud Functions' npm install from package.json "dependencies".
  external: ['firebase-admin', 'firebase-admin/*', 'firebase-functions', 'firebase-functions/*'],
  logLevel: 'info',
});

// Supplement data (data/<provider>/<year>.json) is read at runtime by the daily job.
rmSync('lib/data', { recursive: true, force: true });
if (existsSync('../data')) {
  cpSync('../data', 'lib/data', {
    recursive: true,
    filter: (source) => statSync(source).isDirectory() || source.endsWith('.json'),
  });
}
