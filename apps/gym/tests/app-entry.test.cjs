const fs = require('node:fs');
const ts = require('typescript');
const assert = require('node:assert/strict');

require.extensions['.ts'] = (mod, filename) =>
  mod._compile(
    ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    filename,
  );

const { renderAppHtml } = require('../src/frontend/html.ts');
const { renderThemeStyles } = require('../src/frontend/theme.ts');
const { renderInstallHead } = require('../src/frontend/installUi.ts');
const { renderMobileBottomNav } = require('../src/frontend/components.ts');

const html = renderAppHtml();

// Step 0: marketing landing removed, direct app entry kept
assert.doesNotMatch(html, /id="landing-page"/);
assert.doesNotMatch(html, /landing-hero/);
assert.doesNotMatch(html, /<!--chth-nav:landing-->/);
assert.match(html, /id="dashboard-shell"/);
assert.doesNotMatch(html, /id="dashboard-shell" hidden/);
assert.match(html, /\/api\/auth\/login/);
assert.match(html, /\/programs/);

// Part A: kitEmpty used instead of hand-built empty-state paragraphs
assert.match(html, /icon:\s*'search-x'/);
assert.match(html, /icon:\s*'filter'/);

// Part A: logical CSS on chart labels, sync pill, and bottom-nav badges
const theme = renderThemeStyles();
const vcolBlock = theme.slice(theme.indexOf('.vcol-val {'), theme.indexOf('}', theme.indexOf('.vcol-val {')));
assert.doesNotMatch(vcolBlock, /\bleft\s*:/);
assert.match(vcolBlock, /inset-inline\s*:\s*0/);

const installHead = renderInstallHead();
const syncBlock = installHead.slice(installHead.indexOf('.sync-pill {'), installHead.indexOf('}', installHead.indexOf('.sync-pill {')));
assert.doesNotMatch(syncBlock, /\bleft\s*:/);
assert.match(syncBlock, /inset-inline\s*:\s*0/);
assert.match(installHead, /inset-block-end:\s*calc\(env\(safe-area-inset-bottom,\s*0px\)\s*\+\s*5\.25rem\)/);
assert.match(installHead, /@media \(max-width:\s*380px\)/);

const mobileNav = renderMobileBottomNav();
assert.doesNotMatch(mobileNav, /\bright-\[/);
assert.match(mobileNav, /\bend-\[/);

console.log('App entry (no landing) and kit-v2 logical/safe-area checks passed');
