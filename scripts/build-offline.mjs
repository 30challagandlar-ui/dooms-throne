// Builds a single offline HTML file with inline CSS and classic JS.
// It opens directly from file:// (for example on a Chromebook) with no server.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { rolldown } from 'rolldown';

const root = process.cwd();

const bundle = await rolldown({
  input: join(root, 'src/main.js'),
  plugins: [
    {
      name: 'ignore-css',
      resolveId(source) {
        if (source.endsWith('.css')) return '\0virtual-css';
        return null;
      },
      load(id) {
        if (id === '\0virtual-css') return 'export default {};';
        return null;
      },
    },
  ],
});

const { output } = await bundle.generate({
  format: 'iife',
  codeSplitting: false,
  minify: true,
});
const js = output[0].code.replace(/<\/script/gi, '<\\/script');
await bundle.close();

const assetsDir = join(root, 'dist/assets');
const cssFile = readdirSync(assetsDir).find((f) => f.endsWith('.css'));
const css = readFileSync(join(assetsDir, cssFile), 'utf8');

let html = readFileSync(join(root, 'dist/index.html'), 'utf8');
html = html.replace(/<script\b[^>]*type="module"[^>]*><\/script>\s*/i, '');
// Use function replacers so "$'" and "$`" inside CSS/JS are not treated as patterns.
html = html.replace(/<link\b[^>]*rel="stylesheet"[^>]*>/i, () => `<style>\n${css}\n</style>`);
html = html.replace('</body>', () => `<script>\n${js}\n</script>\n</body>`);

const outPath = join(root, 'dooms-throne-offline.html');
writeFileSync(outPath, html);
console.log(`Wrote ${outPath} (${(html.length / 1024).toFixed(0)} KB)`);
