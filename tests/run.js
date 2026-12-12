// Life of Loan checks. Run with:  npm test   (or: node tests/run.js)
// Every check opens the page as a PREVIEW (any address other than resources.mismo.org is one) with the made-up model
// in tests/fixture.json, so nothing real is read or saved. The run fails (exit code 1) if any check fails; GitHub then
// emails whoever uploaded the change and the site stays on the version before.
const fs = require('fs'), path = require('path'), http = require('http'), vm = require('vm');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const FIXTURE = fs.readFileSync(path.join(__dirname, 'fixture.json'), 'utf8');
const TEST_NOW = process.env.TEST_NOW ? Date.parse(process.env.TEST_NOW) : null;   /* TEST_NOW=<date> runs every check as if it were then */
const results = [];
async function check(name, fn) { try { await fn(); results.push(true); console.log('  PASS  ' + name); } catch (e) { results.push(false); console.log('  FAIL  ' + name + '\n        ' + String(e.message).split('\n').join('\n        ')); } }
function expect(c, m) { if (!c) throw new Error(m); }
const files = (d, out = []) => { for (const f of fs.readdirSync(d)) { if (f === '.git' || f === 'node_modules') continue; const p = path.join(d, f); fs.statSync(p).isDirectory() ? files(p, out) : out.push(p); } return out; };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0].split('#')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {});
  async function open(url, { width = 1440, theme = 'light' } = {}) {
    const ctx = await browser.newContext({ viewport: { width, height: 950 } });
    if (TEST_NOW !== null) await ctx.clock.install({ time: TEST_NOW });
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    page.on('console', m => { if (m.type() === 'error' && /Content Security Policy/i.test(m.text())) errs.push(m.text()); });
    await page.route(/fonts\.(googleapis|gstatic)\.com|resources\.mismo\.org/, r => r.abort());
    await page.route('**/assets/back.js', r => r.fulfill({ contentType: 'application/javascript', body: '' }));
    await page.addInitScript(([t, fx]) => { try { localStorage.setItem('mismo.portal.theme', t); } catch (e) {} window.__FIXTURE = JSON.parse(fx); }, [theme, FIXTURE]);
    await page.goto(BASE + url); await page.waitForTimeout(900);
    return { page, errs, close: () => ctx.close() };
  }
  await check('Every script parses', async () => {
    const bad = [];
    for (const f of ['lol.js', 'rail.js']) { try { new vm.Script(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f }); } catch (e) { bad.push(f + ': ' + e.message); } }
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g; let m, i = 0;
    while ((m = re.exec(html))) { i++; try { new vm.Script(m[1], { filename: 'index.html script ' + i }); } catch (e) { bad.push('index.html script ' + i + ': ' + e.message); } }
    expect(!bad.length, bad.join('\n'));
  });
  await check('No tokens, keys or passwords in the repository', async () => {
    const pats = [/ghp_[A-Za-z0-9]{36}/, /github_pat_[A-Za-z0-9_]{50,}/, /gho_[A-Za-z0-9]{36}/, /AKIA[0-9A-Z]{16}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /xox[bap]-[A-Za-z0-9-]{10,}/, /sk-ant-[A-Za-z0-9_-]{20,}/];
    const hits = []; for (const f of files(ROOT)) { const s = fs.readFileSync(f, 'utf8'); pats.forEach(p => { if (p.test(s)) hits.push(path.relative(ROOT, f) + ' matches ' + p); }); }
    expect(!hits.length, hits.join('\n'));
  });
  await check('Storage keys are namespaced and nothing clears shared storage', async () => {
    const src = ['lol.js', 'rail.js', 'index.html'].map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(!/localStorage\.clear\s*\(/.test(src), 'localStorage.clear() wipes every other tool’s storage');
    const keys = [...src.matchAll(/localStorage\.(?:getItem|setItem|removeItem)\(\s*'([^']+)'/g)].map(m => m[1]);
    const bad = keys.filter(k => !/^tools:life-of-loan:|^mismo\.portal\.theme$|^hq\.rail\.off$/.test(k));
    expect(!bad.length, 'storage keys outside tools:life-of-loan: ' + bad.join(', '));
  });
  await check('The built page matches its source', async () => {
    const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), src = fs.readFileSync(path.join(ROOT, 'index.src.html'), 'utf8');
    expect(!/__V__|__BUILD__|__CSP__/.test(idx), 'index.html still has build placeholders: run python3 build.py');
    expect(idx.replace(/script-src 'self'[^;]*;/, "script-src 'self' __CSP__;").replace(/\?v=[0-9a-f]{8}/g, '?v=__V__').replace(/window\.MP_BUILD = '[^']*'/, "window.MP_BUILD = '__BUILD__'") === src, 'index.html is out of date with index.src.html: run python3 build.py');
  });
  await check('No pill-shaped buttons or tags', async () => {
    const css = fs.readFileSync(path.join(ROOT, 'index.src.html'), 'utf8');
    const pills = [...css.matchAll(/border-radius:\s*(\d+)px/g)].map(m => +m[1]).filter(n => n > 12);
    expect(!pills.length, 'radius over 12px (reads as a pill): ' + pills.join(', '));
  });
  for (const theme of ['light', 'dark']) await check('Every page opens without errors (' + theme + ')', async () => {
    const s = await open('index.html', { theme }), broken = [];
    for (const pg of ['start', 'journey', 'explorer', 'workgroups', 'products', 'changes', 'health', 'help']) {
      const before = s.errs.length; await s.page.click(`nav button[data-hq="${pg}"]`); await s.page.waitForTimeout(350);
      const shown = await s.page.isVisible('#pg-' + pg); if (!shown) broken.push(pg + ': page did not show');
      if (s.errs.length > before) broken.push(pg + ': ' + s.errs.slice(before).join(' | '));
    }
    await s.close(); expect(!broken.length, broken.join('\n'));
  });
  await check('With nothing loaded yet, the page says so and offers Import', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } }), page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push(String(e))); await page.route(/fonts\.(googleapis|gstatic)\.com|resources\.mismo\.org/, r => r.abort());
    await page.route('**/assets/back.js', r => r.fulfill({ contentType: 'application/javascript', body: '' }));
    await page.goto(BASE + 'index.html'); await page.waitForTimeout(900);
    expect(await page.isVisible('#pg-changes'), 'the Changes page (with Import) did not show');
    expect(await page.isVisible('#imp-t'), 'Import is not offered'); expect(!errs.length, errs.join('\n')); await ctx.close();
  });
  await check('Start Here leads with the figures and the At a Glance line', async () => {
    const s = await open('index.html'); const n = await s.page.locator('#figs .fig').count(); const g = await s.page.textContent('#glance');
    expect(n === 6, 'expected 6 figure boxes, saw ' + n); expect(/process diagrams and \d+ steps/.test(g), 'At a Glance line is missing: ' + g);
    expect(!s.errs.length, s.errs.join('\n')); await s.close();
  });
  await check('A diagram opens, a step shows its write-up, and going inside works', async () => {
    const s = await open('index.html#p-origination'), p = s.page; await p.waitForTimeout(600);
    expect(await p.locator('#dsvg .nd').count() >= 6, 'the diagram did not draw');
    await p.click('#dsvg .nd[data-v="o2"]', { force: true }); await p.waitForTimeout(400);
    const t = await p.textContent('#rr-b'); expect(/made-up step/.test(t) && /Test Community of Practice/.test(t) && /Test Dataset/.test(t), 'the write-up did not show: ' + t.slice(0, 200));
    expect(/Where It Appears \(2\)/.test(t), 'Where It Appears should list both places');
    await p.keyboard.press('Escape'); await p.waitForTimeout(700);
    expect(!(await p.evaluate(() => document.querySelector('.rr').classList.contains('open'))), 'Escape did not close the side panel');
    await p.dblclick('#dsvg .nd[data-v="o4"]', { force: true }); await p.waitForTimeout(1300);
    expect((await p.textContent('#crumbs')).includes('Test Sub Diagram'), 'double-click did not go inside');
    expect(!s.errs.length, s.errs.join('\n')); await s.close();
  });
  await check('Editing: add a step, undo it, then save (preview keeps it in the page)', async () => {
    const s = await open('index.html#p-origination'), p = s.page; await p.waitForTimeout(500);
    const before = await p.locator('#dsvg .nd').count();
    await p.click('#pg-explorer [data-edit]'); await p.click('#b-add'); await p.waitForTimeout(300);
    expect(await p.locator('#dsvg .nd').count() === before + 1, 'Add Step did not add a step');
    await p.fill('#f-name', 'Checked Step'); await p.waitForTimeout(200);
    expect((await p.textContent('#sb-t')).includes('unsaved'), 'the Save bar did not show the change');
    await p.click('#sb-undo'); await p.click('#sb-undo'); await p.waitForTimeout(300);
    expect(await p.locator('#dsvg .nd').count() === before, 'Undo did not take the step away');
    await p.click('#b-add'); await p.click('#sb-save'); await p.waitForTimeout(300);
    expect((await p.textContent('#savestate')).includes('Preview'), 'Save in a preview should say nothing is saved');
    expect(!s.errs.length, s.errs.join('\n')); await s.close();
  });
  await check('Saving through the save relay (a stand-in relay, made-up data): loads, saves, keeps history, write-ups in their own file', async () => {
    // 1) a made-up model in the saved format, written by the page's own preview
    const pv = await open('index.html'); const model = JSON.parse(await pv.page.evaluate(() => window.__lolModel())); await pv.close();
    // 2) a stand-in relay: files in memory, sha checks like the real one (409 on a stale sha, 404 for a missing file)
    const files = { 'data/model.json': { data: model, sha: 's1' } }; let n = 1; const puts = [];
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } }), page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await page.route('https://resources.mismo.org/**', r => {
      const u = new URL(r.request().url());
      if (u.pathname === '/assets/session.js') return r.fulfill({ contentType: 'application/javascript', body: "document.documentElement.removeAttribute('data-rs-gate');window.ResourcesSession={current:()=>({email:'test.person@example.org',name:'Test Person'}),token:()=>'made-up',requireAccess:()=>Promise.resolve(),canEdit:()=>true,role:()=>'admin',signIn:()=>Promise.resolve(),mount(){}};" });
      if (u.pathname.startsWith('/assets/')) return r.fulfill({ contentType: 'application/javascript', body: '' });
      const f = path.join(ROOT, u.pathname.replace(/^\/life-of-loan\//, '/').replace(/\/$/, '/index.html'));
      return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: '' });
    });
    await page.route(/lambda-url\.us-east-1\.on\.aws/, r => {
      const req = r.request(), m = new URL(req.url()).pathname.match(/^\/life-of-loan\/(data\/[\w.-]+)$/);
      if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
      const H = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
      if (!m) return r.fulfill({ status: 404, headers: H, body: '{}' });
      const key = m[1] + '.json', cur = files[key];
      if (req.method() === 'GET') return cur ? r.fulfill({ headers: H, body: JSON.stringify(cur) }) : r.fulfill({ status: 404, headers: H, body: '{"error":"NOT_FOUND"}' });
      const b = JSON.parse(req.postData()); if ((cur ? cur.sha : null) !== (b.sha || null)) return r.fulfill({ status: 409, headers: H, body: '{"error":"CONFLICT"}' });
      files[key] = { data: b.content, sha: 's' + (++n) }; puts.push(key); return r.fulfill({ headers: H, body: JSON.stringify(files[key]) });
    });
    await page.goto('https://resources.mismo.org/life-of-loan/#p-origination'); await page.waitForTimeout(1500);
    expect(await page.locator('#dsvg .nd').count() >= 6, 'the saved model did not load');
    await page.click('#dsvg .nd[data-v="o2"]', { force: true }); await page.waitForTimeout(400);
    expect(/made-up step/.test(await page.textContent('#rr-b')), 'write-ups kept inside the old single file did not show');
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    await page.click('#pg-explorer [data-edit]'); await page.click('#b-add'); await page.waitForTimeout(300); await page.fill('#f-name', 'Checked Step');
    await page.click('#sb-save'); await page.waitForTimeout(1500);
    expect((await page.textContent('#savestate')) !== 'Saving…' && !/Not saved/.test(await page.textContent('#savestate')), 'save did not finish: ' + await page.textContent('#savestate'));
    expect(files['data/docs.json'] && files['data/docs.json'].data.docs['Test Step One'], 'write-ups were not moved into data/docs.json');
    expect(!files['data/model.json'].data.docs, 'data/model.json still holds the write-ups');
    expect(Object.values(files['data/model.json'].data.procs).some(p => p.nodes.some(x => x.n === 'Checked Step')), 'the new step was not saved');
    const hk = Object.keys(files).find(k => /^data\/history-\d{4}-\d{2}\.json$/.test(k));
    expect(hk && files[hk].data.items.some(x => x.by === 'Test Person' && /Origination/.test(x.what) && x.before), 'the save was not recorded in the history with what was there before');
    await page.reload(); await page.waitForTimeout(1500);
    expect(await page.locator('#dsvg .nd').count() >= 7, 'the saved step did not come back after reloading');
    await page.click('#dsvg .nd[data-v="o2"]', { force: true }); await page.waitForTimeout(400);
    expect(/made-up step/.test(await page.textContent('#rr-b')), 'write-ups did not load from data/docs.json');
    expect(!errs.length, errs.join('\n')); await ctx.close();
  });
  await check('The story, the standards web and the constellation draw', async () => {
    const s = await open('index.html'), p = s.page;
    expect(await p.locator('#chapters .chap').count() >= 3, 'the story chapters did not draw');
    expect(await p.locator('#smap .sg').count() > 5, 'the story map did not draw');
    expect(await p.locator('#web .rb').count() >= 1, 'the standards web did not draw');
    await p.click('nav button[data-hq="explorer"]'); await p.waitForTimeout(500); await p.click('#b-gal'); await p.waitForTimeout(600);
    expect(await p.locator('#gsvg .gnode').count() >= 5, 'the constellation did not draw');
    await p.dblclick('#gsvg .gnode[data-k="orig"] .gc', { force: true }); await p.waitForTimeout(900);
    expect(await p.isHidden('#galaxy') && (await p.textContent('#crumbs')).includes('Origination'), 'double-clicking a diagram in the constellation did not open it');
    expect(!s.errs.length, s.errs.join('\n')); await s.close();
  });
  await check('The transit map draws and Follow a Loan moves', async () => {
    const s = await open('index.html#journey'), p = s.page; await p.waitForTimeout(500);
    expect(await p.locator('#msvg .stn').count() > 30, 'the map stations did not draw');
    await p.click('#r-next'); await p.waitForTimeout(400);
    expect((await p.textContent('#ride small')).startsWith('Stop 2'), 'Next did not move to stop 2');
    expect(!s.errs.length, s.errs.join('\n')); await s.close();
  });
  await check('Copy as BPMN gives a standard BPMN file', async () => {
    const s = await open('index.html#p-origination'), p = s.page; await p.waitForTimeout(500);
    const x = await p.evaluate(() => window.__lolBPMN && window.__lolBPMN());
    expect(/<bpmn:definitions[\s\S]*<bpmn:process[\s\S]*<bpmndi:BPMNDiagram/.test(x || ''), 'no BPMN produced');
    const parsed = await p.evaluate(t => !new DOMParser().parseFromString(t, 'text/xml').querySelector('parsererror'), x);
    expect(parsed, 'the BPMN is not well-formed XML'); await s.close();
  });
  await check('The page fits a phone without sideways scrolling', async () => {
    const s = await open('index.html', { width: 390 }); const wide = await s.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(!wide, 'Start Here scrolls sideways on a phone'); await s.close();
  });
  await browser.close(); server.close();
  const failed = results.filter(r => !r).length;
  console.log(`\n${results.length - failed} of ${results.length} checks passed.`);
  process.exit(failed ? 1 : 0);
})();
