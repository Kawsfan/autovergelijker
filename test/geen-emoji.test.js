// Bewaakt de visuele huisstijl: geen emoji als decoratie in de UI.
// Toegestaan zijn alleen functionele tekens (hartje, sluitkruis, vinkje, waarschuwing, menu).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BESTANDEN = [
  'index.html', '404.html', 'over-ons/index.html', 'voor-bronnen/index.html', 'voor-agents/index.html',
  'tco/index.html', 'kentekencheck/index.html', 'inruilwaarde/index.html', 'ai-zoeken/index.html',
  'inloggen/index.html', 'generate-occasions.js', 'generate-artikelen.js',
  ...fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f),
];
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}]|&#(?:1[2-3]\d{4}|9[7-9]\d\d|10[01]\d\d|8505);|\\uD83[CDE]/giu;
const TOEGESTAAN = new Set(['♥', '♡', '✕', '✖', '✓', '⚠', '☰', '&#9825;', '&#10005;', '&#9888;', '&#9776;']);

test('geen decoratieve emoji in UI-bestanden', () => {
  const treffers = [];
  for (const f of BESTANDEN) {
    const regels = fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n');
    regels.forEach((r, i) => {
      for (const m of r.matchAll(EMOJI)) {
        if (!TOEGESTAAN.has(m[0])) treffers.push(`${f}:${i + 1} ${m[0]}`);
      }
    });
  }
  assert.deepStrictEqual(treffers, [], 'Gebruik tekst of een lijn-icoon (svg.nav-ic) in plaats van emoji');
});
