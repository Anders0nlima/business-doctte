import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function collectFiles(dir, exts) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(fullPath, exts));
    } else if (exts.includes(path.extname(entry.name))) {
      results.push(fullPath);
    }
  }
  return results;
}

test('Design System Compliance: CSS sem blur, gradientes, preto puro ou bordas coloridas laterais', () => {
  const srcRoot = path.resolve('src');
  const cssFiles = collectFiles(srcRoot, ['.css']);
  assert.ok(cssFiles.length > 0, 'Deve encontrar arquivos CSS em src/');

  for (const file of cssFiles) {
    const rel = path.relative(process.cwd(), file);
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(/backdrop-filter/i.test(content), false, `${rel} não deve usar backdrop-filter`);
    assert.equal(/linear-gradient|radial-gradient/i.test(content), false, `${rel} não deve usar gradientes`);
    assert.equal(/#000000\b/i.test(content), false, `${rel} não deve usar preto puro #000000`);
    assert.equal(/border-left:\s*[34]px\s+solid/i.test(content), false, `${rel} não deve usar filete lateral colorido`);
  }

  const indexCss = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
  assert.ok(indexCss.includes('.animate-spin'), 'src/index.css deve definir .animate-spin');
  assert.ok(indexCss.includes('.badge-amber'), 'src/index.css deve definir .badge-amber');
  assert.ok(indexCss.includes('.badge-rose'), 'src/index.css deve definir .badge-rose');
  assert.ok(indexCss.includes('prefers-reduced-motion'), 'src/index.css deve respeitar prefers-reduced-motion');
});

test('Modularidade: páginas e componentes UI em src/pages e src/components respeitam <= 350 linhas', () => {
  const uiDirs = [path.resolve('src/pages'), path.resolve('src/components')];
  const jsxFiles = uiDirs.flatMap((d) => collectFiles(d, ['.jsx']));

  for (const file of jsxFiles) {
    const rel = path.relative(process.cwd(), file);
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).length;
    assert.ok(lines <= 350, `${rel} excede 350 linhas (${lines})`);
  }
});
