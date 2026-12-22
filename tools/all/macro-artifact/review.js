#!/usr/bin/env node
// Looks at the built page as a person would and measures it, for the skill critique-artifact.
// Usage: node review.js PAGE.html OUTPUT_FOLDER      screenshots and measures.json
//        node review.js --seal                       marks today's source as criticised
const fs = require('fs'), path = require('path'), crypto = require('crypto'), root = path.join(__dirname, '../../..'), SEAL = path.join(root, 'improvement/critique.seal');
// The source without the critique itself: writing the critique must not ask for another one.
const files = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(f => f.isDirectory() ? files(path.join(d, f.name)) : [path.join(d, f.name)]).filter(f => !f.endsWith('critique.json')).sort();
if (process.argv[2] === '--seal') { const h = crypto.createHash('sha256'); for (const f of files(path.join(__dirname, 'src'))) h.update(fs.readFileSync(f)); fs.writeFileSync(SEAL, h.digest('hex') + '\n'); console.log('sealed'); process.exit(); }
const [page, out] = process.argv.slice(2); if (!page || !out) { console.error('Usage: node review.js PAGE.html OUTPUT_FOLDER'); process.exit(2); }
const { chromium, devices } = require('playwright'); fs.mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch(), found = [], MODES = { desk: { viewport: { width: 1280, height: 900 } }, phone: { ...devices['iPhone 13'], deviceScaleFactor: 1 }, dark: { ...devices['iPhone 13'], deviceScaleFactor: 1, colorScheme: 'dark' } };
  await Promise.all(Object.entries(MODES).map(async ([mode, o]) => {
    const p = await (await b.newContext(o)).newPage(); p.on('pageerror', e => found.push({ mode, error: e.message })); await p.goto(/^http/.test(page) ? page : 'file://' + path.resolve(page)); await p.waitForTimeout(400);
    const stages = ['home', ...await p.evaluate(() => PROCESS.stages.map(t => t.id)), 'revit'];
    for (const s of stages) {
      await p.evaluate(s => { const x = document.createElement('button'); x.dataset.v = s; document.body.append(x); x.click(); x.remove(); scrollTo(0, 0); }, s); await p.waitForTimeout(350);
      if (s === 'massing' && mode === 'desk') { const d = p.locator('.editor button', { hasText: 'Add dormer' }); if (await d.count() && await d.isEnabled()) { await d.click(); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/massing-dormer-${mode}.png` }); await p.locator('.editor button', { hasText: 'Undo' }).click(); await p.waitForTimeout(400); } }
      await p.screenshot({ path: `${out}/${s}-${mode}.png` }); await p.addStyleTag({ content: '.dock{position:static!important}' }).then(async h => { await p.screenshot({ path: `${out}/${s}-${mode}-full.png`, fullPage: true }); await h.evaluate(x => x.remove()); });
      found.push(await p.evaluate(({ s, mode }) => {
        const see = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }, main = document.querySelector('main') || document.body, name = e => (e.getAttribute('aria-label') || e.textContent || e.name || e.tagName).trim().slice(0, 40);
        const small = [...main.querySelectorAll('button,select,summary,input:not([type=range])')].filter(see).filter(e => { const r = e.getBoundingClientRect(); return !/^Explain /.test(name(e)) && Math.min(r.height, r.width) < (mode === 'desk' ? 28 : 32); }).map(name);
        const tiny = [...main.querySelectorAll('p,span,td,th,small,label,text')].filter(see).filter(e => e.textContent.trim() && !e.children.length && parseFloat(getComputedStyle(e).fontSize) * (e.ownerSVGElement ? (e.getScreenCTM()?.a || 1) : 1) < 11).map(name);
        return { mode, stage: s, wider: Math.max(0, document.documentElement.scrollWidth - innerWidth), height: document.documentElement.scrollHeight, words: main.innerText.split(/\s+/).length, small: [...new Set(small)].slice(0, 12), tiny: [...new Set(tiny)].slice(0, 12), fails: main.innerText.match(/\b\d+ fails?\b/g) || [] };
      }, { s, mode }));
    }
  }));
  await b.close(); fs.writeFileSync(`${out}/measures.json`, JSON.stringify(found, null, 1));
  for (const f of found) if (f.error || f.wider || f.small.length || f.tiny.length || f.fails.length) console.log(f.mode, f.stage || '', f.error || '', f.wider ? `wider by ${f.wider}` : '', f.small.length ? 'small: ' + f.small.join(' | ') : '', f.tiny.length ? 'tiny: ' + f.tiny.join(' | ') : '', f.fails.length ? 'fails: ' + f.fails.join(' | ') : '');
})();
