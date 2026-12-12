const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const FPS = 30, DUR = 26.4;
  const only = process.argv[2]; // optional: comma times for stills
  const scenes = {};
  for (const s of ['home','zoek','inruil','markt']) scenes[s] = JSON.parse(fs.readFileSync(`scenes/${s}/index.json`));
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await p.addInitScript(s => { window.SCENES = s; }, scenes);
  await p.goto('file://' + path.resolve('stage.html'));
  await p.evaluate(() => document.fonts.ready);
  if (only) {
    for (const t of only.split(',').map(Number)) { await p.evaluate(t => render(t), t); await p.screenshot({ path: `still_${t}.png` }); }
  } else {
    fs.rmSync('frames', { recursive: true, force: true }); fs.mkdirSync('frames');
    const N = Math.round(FPS * DUR);
    for (let i = 0; i < N; i++) {
      await p.evaluate(t => render(t), i / FPS);
      await p.screenshot({ path: `frames/${String(i).padStart(5,'0')}.jpg`, type: 'jpeg', quality: 95 });
      if (i % 120 === 0) console.log(i, '/', N);
    }
  }
  await b.close();
})();
