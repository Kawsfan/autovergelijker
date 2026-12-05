const test = require('node:test');
const assert = require('node:assert');
const { marktKerncijfers, dealScoreMeterHtml, icoon } = require('../lib/carkijker-core');

test('marktKerncijfers: mediaan en nieuw op peildatum', () => {
  const l = [
    { prijs: 10000, eersteGezien: '2026-12-04' },
    { prijs: 20000, eersteGezien: '2026-12-03' },
    { prijs: 30000, eersteGezien: '2026-12-04' },
    { prijs: 100 },               // onder 500: geen echte vraagprijs
    { prijs: 'op aanvraag' },
  ];
  assert.deepStrictEqual(marktKerncijfers(l, '2026-12-04'), { mediaanPrijs: 20000, nieuwVandaag: 2 });
  assert.deepStrictEqual(marktKerncijfers([{ prijs: 10000 }, { prijs: 20001 }], null), { mediaanPrijs: 15001, nieuwVandaag: 0 });
  assert.deepStrictEqual(marktKerncijfers([], '2026-12-04'), { mediaanPrijs: null, nieuwVandaag: 0 });
});

test('dealScoreMeterHtml: balkbreedte en kleur volgen de score', () => {
  const h = dealScoreMeterHtml(72.4);
  assert.match(h, /width:72%/);
  assert.match(h, />72</);
  assert.match(h, /#15803d/);
  assert.match(dealScoreMeterHtml(140), /width:100%/);
});

test('icoon: bekende naam geeft svg, onbekende niets', () => {
  assert.match(icoon('kalender'), /^<svg class="lijn-ic"/);
  assert.strictEqual(icoon('bestaat-niet'), '');
});
