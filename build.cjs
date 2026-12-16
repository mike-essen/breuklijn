const fs = require('fs'),
  esbuild = require('esbuild');
process.chdir(__dirname);
const read = (file) => fs.readFileSync(file, 'utf8');
let css = read('src/game.css');
for (const [token, file] of [
  ['barlow-semibold', 'barlow-latin-600-normal'],
  ['barlow-bold', 'barlow-latin-700-normal'],
  ['barlow-cond', 'barlow-condensed-latin-800-italic'],
]) {
  const family = file.split('-latin')[0];
  const url =
    'data:font/woff2;base64,' +
    fs.readFileSync('node_modules/@fontsource/' + family + '/files/' + file + '.woff2').toString('base64');
  css = css.replace("'" + token + "'", "'" + url + "'");
}
const js = esbuild.buildSync({
  entryPoints: ['src/main.js'],
  format: 'iife',
  bundle: true,
  write: false,
  minify: true,
  legalComments: 'none',
  target: 'es2020',
}).outputFiles[0].text;
let license = ['three', '@dimforge/rapier3d-compat', '@fontsource/barlow', '@fontsource/barlow-condensed']
  .map((x) => read('node_modules/' + x + '/LICENSE'))
  .join('\n');
let html = read('src/index.html')
  .replace('/*STYLE*/', () => css)
  .replace('/*GAME*/', () => js)
  .replace('</body>', () => '<!--\n' + license + '\n-->\n</body>');
const out = process.argv[2] || 'dist/Breuklijn.html';
fs.mkdirSync(require('path').dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log(out, html.length);
