const { chromium } = require('playwright');
const fs = require('fs');
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const W = 412, H = 760, DSF = 2.5;
const sleep = ms => new Promise(r => setTimeout(r, ms));

const TAP_CSS = `#__tap{position:fixed;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;
 background:rgba(209,68,19,.28);border:2px solid rgba(209,68,19,.9);pointer-events:none;z-index:2147483647;
 opacity:0;transform:scale(.4);transition:transform .25s ease,opacity .35s ease}
 #__tap.on{opacity:1;transform:scale(1)}
 ::-webkit-scrollbar{display:none}`;

async function setup(p) {
  await p.addStyleTag({ content: TAP_CSS });
  await p.evaluate(() => { const d = document.createElement('div'); d.id = '__tap'; document.body.appendChild(d); });
}
async function tap(p, sel, { click = true } = {}) {
  const el = await p.$(sel); await el.scrollIntoViewIfNeeded();
  const b = await el.boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await p.evaluate(([x, y]) => { const t = document.getElementById('__tap'); t.style.left = x + 'px'; t.style.top = y + 'px'; t.classList.add('on'); }, [x, y]);
  await sleep(320);
  if (click) { await p.evaluate(() => { const t = document.getElementById('__tap'); t.style.transition = 'none'; t.classList.remove('on'); }); await p.mouse.click(x, y); await p.evaluate(() => { document.getElementById('__tap').style.transition = ''; }); }
  else { await sleep(180); await p.evaluate(() => document.getElementById('__tap').classList.remove('on')); }
}
async function smoothScroll(p, to, ms) {
  await p.evaluate(([to, ms]) => new Promise(res => {
    const from = scrollY, t0 = performance.now();
    const target = typeof to === 'number' ? to : to;
    const ease = t => t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t+2, 3)/2;
    (function step(now) { const k = Math.min(1, (now - t0) / ms); scrollTo(0, from + (target - from) * ease(k)); k < 1 ? requestAnimationFrame(step) : res(); })(t0);
  }), [to, ms]);
}

async function record(browser, name, url, actions) {
  const dir = `scenes/${name}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF, isMobile: true, hasTouch: true, userAgent: UA, locale: 'nl-NL' });
  const p = await ctx.newPage();
  await p.goto(url, { waitUntil: 'networkidle', timeout: 45000 }).catch(()=>{});
  // cookie/consent banners weg indien aanwezig
  await p.evaluate(() => document.querySelectorAll('[id*=cookie i],[class*=cookie i],[id*=consent i]').forEach(e => { if (getComputedStyle(e).position === 'fixed') e.remove(); }));
  await setup(p); await sleep(800);
  const cdp = await ctx.newCDPSession(p);
  const frames = []; let t0 = null;
  cdp.on('Page.screencastFrame', async f => {
    const ts = f.metadata.timestamp; if (t0 === null) t0 = ts;
    const file = `${String(frames.length).padStart(5, '0')}.jpg`;
    fs.writeFileSync(`${dir}/${file}`, Buffer.from(f.data, 'base64'));
    frames.push({ t: ts - t0, file });
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(()=>{});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W * DSF, maxHeight: H * DSF, everyNthFrame: 1 });
  const tStart = Date.now(); globalThis.__t0 = tStart;
  // forceer een eerste frame
  await p.evaluate(() => { document.body.style.outline = '0px solid transparent'; });
  await actions(p);
  const dur = (Date.now() - tStart) / 1000;
  await cdp.send('Page.stopScreencast');
  await sleep(300);
  fs.writeFileSync(`${dir}/index.json`, JSON.stringify({ duration: dur, frames }));
  console.log(name, frames.length, 'frames', dur.toFixed(1) + 's');
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  const only = process.argv[2];

  if (!only || only === 'home') await record(b, 'home', 'https://www.carkijker.nl/', async p => {
    await sleep(1400);
    await smoothScroll(p, 60, 1500);
    await sleep(1200);
  });

  if (!only || only === 'zoek') await record(b, 'zoek', 'https://www.carkijker.nl/', async p => {
    const T = () => ((Date.now() - globalThis.__t0) / 1000).toFixed(2);
    // zoekbalk laag in beeld zodat de standaardlijst (met eerste card) nog niet zichtbaar is
    const y = await p.$eval('#stickyZoekInput', e => e.getBoundingClientRect().top + scrollY - 470);
    await p.evaluate(y => scrollTo(0, y), y); await sleep(700);
    await tap(p, '#stickyZoekInput');
    console.log('type start', T());
    await p.type('#stickyZoekInput', 'golf', { delay: 150 });
    console.log('typed', T());
    await p.waitForFunction(() => { const el = [...document.querySelectorAll('*')].find(e => e.children.length === 0 && /advertenties gevonden/.test(e.textContent)); return el && parseInt(el.textContent.replace(/\D/g, '')) >= 100; }, { timeout: 20000 });
    console.log('final count', T());
    await sleep(700);
    const y2 = await p.evaluate(() => { const el = [...document.querySelectorAll('*')].find(e => e.children.length === 0 && /advertenties gevonden/.test(e.textContent)); return el.getBoundingClientRect().top + scrollY - 90; });
    await smoothScroll(p, y2, 1500); await sleep(900);
    await smoothScroll(p, y2 + 420, 1600); await sleep(900);
    await smoothScroll(p, y2 + 980, 1700); await sleep(800);
  });

  if (!only || only === 'inruil') await record(b, 'inruil', 'https://www.carkijker.nl/inruilwaarde/', async p => {
    await p.waitForFunction(() => !document.querySelector('#merkSelect').disabled, { timeout: 20000 });
    await smoothScroll(p, 250, 900); await sleep(300);
    await tap(p, '#merkSelect', { click: false });
    await p.selectOption('#merkSelect', { label: 'Volkswagen' }); await p.dispatchEvent('#merkSelect', 'change'); await sleep(450);
    await tap(p, '#modelSelect', { click: false });
    await p.selectOption('#modelSelect', { label: 'Golf' }); await sleep(450);
    await tap(p, '#kmInput'); await p.fill('#kmInput', ''); await p.type('#kmInput', '95000', { delay: 110 }); await sleep(300);
    await tap(p, '#jaarInput'); await p.fill('#jaarInput', ''); await p.type('#jaarInput', '2018', { delay: 110 }); await sleep(300);
    await p.evaluate(() => document.activeElement.blur());
    console.log('click at', ((Date.now()-globalThis.__t0)/1000).toFixed(2)); await tap(p, '#berekenBtn'); await sleep(3000);
  });

  if (!only || only === 'markt') await record(b, 'markt', 'https://www.carkijker.nl/occasions/volkswagen/', async p => {
    await sleep(1000);
    await smoothScroll(p, 70, 1200);
    await sleep(1600);
  });

  await b.close();
})();
