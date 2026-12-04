// test/scrape.test.js
// Draai met: node --test
//
// Regressietests tegen ECHTE, bevroren HTML-snapshots van de bronsites
// (test/fixtures/*.html, opgehaald op de datum hieronder) -- vangt het
// precieze faalpatroon dat dit project al meerdere keren stil heeft geraakt:
// een bron verandert zijn pagina-opbouw (of Carkijker's klik-URL-matching
// klopt niet meer), de scraper blijft "werken" (HTTP 200, geen crash) maar
// levert vrijwel niks meer op -- pas dagen/weken later ontdekt via een
// tellingsdaling in scripts/check-scrape-health.js, niet meteen in CI.
// Zie PR #182 (Gaspedaal) en PR #186 (AutoTrader) voor de twee keer dat dit
// al daadwerkelijk gebeurde.
//
// Bewust GEEN exacte aantallen (een site-pagina toont morgen andere
// advertenties) -- wel een ruime ondergrens (vangt "0 of bijna 0 resultaten"
// zonder te breken op gewone dagelijkse inhoudswisseling) en een check op de
// vorm van elk item (verplichte velden, sane ranges).
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const { parseerAutoTrack, parseerAutoTrader } = require('../scripts/scrape.js');

function laadFixture(naam) {
  return fs.readFileSync(path.join(__dirname, 'fixtures', naam), 'utf-8');
}

// Gedeelde vorm-check: wat voor elke listing van elke bron altijd moet
// kloppen, los van de bron-specifieke parse-logica.
function assertGeldigeListing(a, bron) {
  assert.equal(typeof a.id, 'string');
  assert.ok(a.id.length > 0, 'id mag niet leeg zijn');
  assert.equal(a.bron, bron);
  assert.equal(typeof a.titel, 'string');
  assert.ok(a.titel.length > 0, 'titel mag niet leeg zijn');
  assert.equal(typeof a.prijs, 'number');
  assert.ok(a.prijs > 0 && a.prijs < 500000, `prijs ${a.prijs} buiten sane range`);
  assert.equal(typeof a.jaar, 'number');
  assert.ok(a.jaar > 1980 && a.jaar <= new Date().getFullYear() + 1, `jaar ${a.jaar} buiten sane range`);
  assert.equal(typeof a.km, 'number');
  assert.ok(a.km >= 0 && a.km < 2000000, `km ${a.km} buiten sane range`);
  assert.equal(typeof a.url, 'string');
  assert.ok(/^https?:\/\//.test(a.url), `url "${a.url}" is geen absolute URL`);
}

test('parseerAutoTrack', async (t) => {
  const html = laadFixture('autotrack-aanbod.html');

  await t.test('vindt een redelijk aantal advertenties op een echte aanbodpagina', () => {
    const resultaten = parseerAutoTrack(html, new Set(), 'AT p1');
    // Een echte /aanbod-pagina toont 30 listings per pagina -- ruime
    // ondergrens die een "vrijwel niks gevonden"-regressie wel vangt, maar
    // niet breekt op normale dagelijkse aanbodwisseling.
    assert.ok(resultaten.length >= 10, `verwachtte >=10 resultaten, kreeg ${resultaten.length}`);
  });

  await t.test('elke listing heeft de verwachte vorm en sane waarden', () => {
    const resultaten = parseerAutoTrack(html, new Set(), 'AT p1');
    for (const a of resultaten) assertGeldigeListing(a, 'AutoTrack');
  });

  await t.test('geen dubbele ids binnen één pagina', () => {
    const resultaten = parseerAutoTrack(html, new Set(), 'AT p1');
    const ids = resultaten.map((a) => a.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  await t.test('gezien-set voorkomt dat eenzelfde pagina twee keer dezelfde ids oplevert', () => {
    const gezien = new Set();
    const eersteRonde = parseerAutoTrack(html, gezien, 'AT p1');
    const tweedeRonde = parseerAutoTrack(html, gezien, 'AT p1 opnieuw');
    assert.ok(eersteRonde.length > 0);
    assert.equal(tweedeRonde.length, 0, 'dezelfde html nogmaals parsen met hetzelfde gezien-object hoort niks nieuws op te leveren');
  });

  await t.test('lege/kapotte html geeft een lege array, geen crash', () => {
    assert.deepEqual(parseerAutoTrack('', new Set(), 'AT leeg'), []);
    assert.deepEqual(parseerAutoTrack('<html><body>geen json-ld hier</body></html>', new Set(), 'AT kapot'), []);
  });
});

test('parseerAutoTrader', async (t) => {
  const html = laadFixture('autotrader-auto.html');

  await t.test('vindt een redelijk aantal advertenties op een echte aanbodpagina', () => {
    const resultaten = parseerAutoTrader(html, new Set(), 'ATR p1');
    assert.ok(resultaten.length >= 10, `verwachtte >=10 resultaten, kreeg ${resultaten.length}`);
  });

  await t.test('elke listing heeft de verwachte vorm en sane waarden', () => {
    const resultaten = parseerAutoTrader(html, new Set(), 'ATR p1');
    for (const a of resultaten) assertGeldigeListing(a, 'AutoTrader');
  });

  await t.test('geen dubbele ids binnen één pagina', () => {
    const resultaten = parseerAutoTrader(html, new Set(), 'ATR p1');
    const ids = resultaten.map((a) => a.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  await t.test('gezien-set voorkomt dat eenzelfde pagina twee keer dezelfde ids oplevert', () => {
    const gezien = new Set();
    const eersteRonde = parseerAutoTrader(html, gezien, 'ATR p1');
    const tweedeRonde = parseerAutoTrader(html, gezien, 'ATR p1 opnieuw');
    assert.ok(eersteRonde.length > 0);
    assert.equal(tweedeRonde.length, 0, 'dezelfde html nogmaals parsen met hetzelfde gezien-object hoort niks nieuws op te leveren');
  });

  await t.test('lege/kapotte html (geen __NEXT_DATA__) geeft een lege array, geen crash', () => {
    assert.deepEqual(parseerAutoTrader('', new Set(), 'ATR leeg'), []);
    assert.deepEqual(parseerAutoTrader('<html><body>geen next-data hier</body></html>', new Set(), 'ATR kapot'), []);
  });
});
