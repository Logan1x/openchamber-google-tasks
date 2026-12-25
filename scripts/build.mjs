import { build } from 'esbuild';

await build({
  entryPoints: ['src/main.ts'],
  outfile: 'panel/main.js',
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  legalComments: 'none',
  logLevel: 'warning',
});

console.log('built panel/main.js');
