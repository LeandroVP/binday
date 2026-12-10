// Bundles the functions and the @binday/shared workspace package into lib/index.js.
// Cloud Functions installs only the dependencies in this package.json when deploying,
// so workspace packages must be bundled rather than installed.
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
