// Build: bundle src/ into one self-contained index.html (fonts and code inlined).
import * as esbuild from 'esbuild';
import fs from 'fs';

const res = await esbuild.build({
  entryPoints: ['src/main.js'], bundle: true, minify: process.argv.includes('--dev') ? false : true,
  format: 'iife', write: false, target: 'es2020', legalComments: 'none', logLevel: 'warning',
});
const js = res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const b64 = f => fs.readFileSync(f).toString('base64');
const font = (family, weight, style, file) => `@font-face{font-family:'${family}';font-weight:${weight};font-style:${style};font-display:swap;src:url(data:font/woff2;base64,${b64(file)}) format('woff2')}`;
const fonts = [
  font('Cinzel', 700, 'normal', 'node_modules/@fontsource/cinzel/files/cinzel-latin-700-normal.woff2'),
  font('Cinzel', 900, 'normal', 'node_modules/@fontsource/cinzel/files/cinzel-latin-900-normal.woff2'),
  font('EB Garamond', 400, 'normal', 'node_modules/@fontsource/eb-garamond/files/eb-garamond-latin-400-normal.woff2'),
  font('EB Garamond', 400, 'italic', 'node_modules/@fontsource/eb-garamond/files/eb-garamond-latin-400-italic.woff2'),
  font('EB Garamond', 600, 'normal', 'node_modules/@fontsource/eb-garamond/files/eb-garamond-latin-600-normal.woff2'),
].join('\n');
let html = fs.readFileSync('src/index.html', 'utf8');
html = html.split('/*FONTS*/').join(fonts).split('<!--SCRIPT-->').join(`<script>${js}</script>`);
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/index.html', html);
console.log(`dist/index.html  ${(html.length / 1024).toFixed(0)} KB`);
