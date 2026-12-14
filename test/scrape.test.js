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

const { parseerMPItems, parseerAutoScout24, parseerViaBovag, parseerAutoTrack, parseerAutoTrader, parseerGaspedaal, dedupliceerCrossSource } = require('../scripts/scrape.js');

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
  // km-stand mag ontbreken (null) -- blijkt in de praktijk (Marktplaats-
  // fixture, dec '26) een legitiem optioneel veld te zijn dat niet elke
  // verkoper invult, geen parse-fout. prijs/jaar hierboven zijn wel altijd
  // verplicht op elk platform en blijven dus strikt.
  if (a.km !== null) {
    assert.equal(typeof a.km, 'number');
    // Bovengrens ruim gezet op 10 mln -- een echte Gaspedaal-fixture (dec '26)
    // bevatte een advertentie met 3.006.721 km (2003 BMW 520i, €1249), zo te
    // zien een invoerfout van de verkoper die Gaspedaal letterlijk doorgeeft.
    // Geen parse-fout: de scraper geeft gewoon door wat de bron aanlevert.
    assert.ok(a.km >= 0 && a.km < 10000000, `km ${a.km} buiten sane range`);
  }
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

test('parseerMPItems (Marktplaats)', async (t) => {
  const items = JSON.parse(laadFixture('marktplaats-search.json')).listings;

  await t.test('vindt een redelijk aantal advertenties op een echte zoekresultaat-pagina', () => {
    const resultaten = parseerMPItems(items, new Set());
    assert.ok(resultaten.length >= 10, `verwachtte >=10 resultaten, kreeg ${resultaten.length}`);
  });

  await t.test('elke listing heeft de verwachte vorm en sane waarden', () => {
    const resultaten = parseerMPItems(items, new Set());
    for (const a of resultaten) assertGeldigeListing(a, 'Marktplaats');
  });

  await t.test('geen dubbele ids binnen één pagina', () => {
    const resultaten = parseerMPItems(items, new Set());
    const ids = resultaten.map((a) => a.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  await t.test('gezien-set voorkomt dat dezelfde items twee keer dezelfde ids opleveren', () => {
    const gezien = new Set();
    const eersteRonde = parseerMPItems(items, gezien);
    const tweedeRonde = parseerMPItems(items, gezien);
    assert.ok(eersteRonde.length > 0);
    assert.equal(tweedeRonde.length, 0);
  });

  await t.test('lege/ontbrekende items geeft een lege array, geen crash', () => {
    assert.deepEqual(parseerMPItems([], new Set()), []);
  });
});

test('parseerAutoScout24', async (t) => {
  const html = laadFixture('autoscout24-lst.html');

  await t.test('vindt een redelijk aantal advertenties op een echte aanbodpagina', () => {
    const resultaten = parseerAutoScout24(html, new Set(), 'AS p1');
    assert.ok(resultaten.length >= 10, `verwachtte >=10 resultaten, kreeg ${resultaten.length}`);
  });

  await t.test('elke listing heeft de verwachte vorm en sane waarden', () => {
    const resultaten = parseerAutoScout24(html, new Set(), 'AS p1');
    for (const a of resultaten) assertGeldigeListing(a, 'AutoScout24');
  });

  await t.test('regressie: elke listing heeft een bouwjaar (tracking.firstRegistration, "MM-JJJJ")', () => {
    // Gevonden tijdens het schrijven van deze test (dec '26): AutoScout24
    // verplaatste het bouwjaar-veld naar item.tracking.firstRegistration
    // ("MM-JJJJ") -- alle oudere velden die parseerAutoScout24 eerst
    // probeerde (firstRegistrationYear/registrationYear/firstRegistration)
    // gaven voor GEEN ENKELE advertentie nog een waarde, waardoor elke
    // AutoScout24-advertentie stil zonder bouwjaar (en dus zonder
    // regressie-gebaseerde dealscore-component) terechtkwam. Gefixt in
    // dezelfde commit als deze test; deze test voorkomt dat het stil
    // terugkomt als AutoScout24 nogmaals van structuur wisselt.
    const resultaten = parseerAutoScout24(html, new Set(), 'AS p1');
    const zonderJaar = resultaten.filter((a) => a.jaar == null);
    assert.equal(zonderJaar.length, 0, `${zonderJaar.length} van ${resultaten.length} listings missen een bouwjaar`);
  });

  await t.test('geen dubbele ids binnen één pagina', () => {
    const resultaten = parseerAutoScout24(html, new Set(), 'AS p1');
    const ids = resultaten.map((a) => a.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  await t.test('gezien-set voorkomt dat eenzelfde pagina twee keer dezelfde ids oplevert', () => {
    const gezien = new Set();
    const eersteRonde = parseerAutoScout24(html, gezien, 'AS p1');
    const tweedeRonde = parseerAutoScout24(html, gezien, 'AS p1 opnieuw');
    assert.ok(eersteRonde.length > 0);
    assert.equal(tweedeRonde.length, 0);
  });

  await t.test('lege/kapotte html (geen __NEXT_DATA__) geeft een lege array, geen crash', () => {
    assert.deepEqual(parseerAutoScout24('', new Set(), 'AS leeg'), []);
    assert.deepEqual(parseerAutoScout24('<html><body>geen next-data hier</body></html>', new Set(), 'AS kapot'), []);
  });
});

test('parseerViaBovag', async (t) => {
  const html = laadFixture('viabovag-occasion.html');

  await t.test('vindt een redelijk aantal advertenties op een echte aanbodpagina', () => {
    const resultaten = parseerViaBovag(html, new Set(), 'VB p1');
    // ViaBovag toont van oudsher een kleinere pagina (ca. 24-26 resultaten,
    // zie de historische pagination-investigatie in parseerViaBovag zelf) --
    // lagere ondergrens dan de andere bronnen, maar >0 blijft de kern-check.
    assert.ok(resultaten.length >= 5, `verwachtte >=5 resultaten, kreeg ${resultaten.length}`);
  });

  await t.test('elke listing heeft de verwachte vorm en sane waarden', () => {
    const resultaten = parseerViaBovag(html, new Set(), 'VB p1');
    for (const a of resultaten) assertGeldigeListing(a, 'ViaBovag');
  });

  await t.test('geen dubbele ids binnen één pagina', () => {
    const resultaten = parseerViaBovag(html, new Set(), 'VB p1');
    const ids = resultaten.map((a) => a.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  await t.test('gezien-set voorkomt dat eenzelfde pagina twee keer dezelfde ids oplevert', () => {
    const gezien = new Set();
    const eersteRonde = parseerViaBovag(html, gezien, 'VB p1');
    const tweedeRonde = parseerViaBovag(html, gezien, 'VB p1 opnieuw');
    assert.ok(eersteRonde.length > 0);
    assert.equal(tweedeRonde.length, 0);
  });

  await t.test('lege/kapotte html geeft een lege array, geen crash', () => {
    assert.deepEqual(parseerViaBovag('', new Set(), 'VB leeg'), []);
    assert.deepEqual(parseerViaBovag('<html><body>geen RSC-flight data hier</body></html>', new Set(), 'VB kapot'), []);
  });
});

test('parseerGaspedaal', async (t) => {
  const html = laadFixture('gaspedaal-bmw.html');

  await t.test('vindt een redelijk aantal advertenties op een echte aanbodpagina', () => {
    const resultaten = parseerGaspedaal(html, new Set(), 'GP p1');
    assert.ok(resultaten.length >= 10, `verwachtte >=10 resultaten, kreeg ${resultaten.length}`);
  });

  await t.test('elke listing heeft de verwachte vorm en sane waarden', () => {
    const resultaten = parseerGaspedaal(html, new Set(), 'GP p1');
    for (const a of resultaten) assertGeldigeListing(a, 'Gaspedaal');
  });

  await t.test('geen dubbele ids binnen één pagina', () => {
    const resultaten = parseerGaspedaal(html, new Set(), 'GP p1');
    const ids = resultaten.map((a) => a.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  await t.test('gezien-set voorkomt dat eenzelfde pagina twee keer dezelfde ids oplevert', () => {
    const gezien = new Set();
    const eersteRonde = parseerGaspedaal(html, gezien, 'GP p1');
    const tweedeRonde = parseerGaspedaal(html, gezien, 'GP p1 opnieuw');
    assert.ok(eersteRonde.length > 0);
    assert.equal(tweedeRonde.length, 0, 'dezelfde html nogmaals parsen met hetzelfde gezien-object hoort niks nieuws op te leveren');
  });

  await t.test('lege/kapotte html geeft een lege array, geen crash', () => {
    assert.deepEqual(parseerGaspedaal('', new Set(), 'GP leeg'), []);
    assert.deepEqual(parseerGaspedaal('<html><body>geen json-ld hier</body></html>', new Set(), 'GP kapot'), []);
  });
});

test('dedupliceerCrossSource', async (t) => {
  await t.test('twee verschillende autos (zelfde merk/model/bouwjaar, duidelijk andere prijs/km) blijven allebei staan', () => {
    const r = dedupliceerCrossSource([
      { merk: 'Volkswagen', model: 'Golf', jaar: 2018, km: 50000, prijs: 15000, bron: 'Marktplaats' },
      { merk: 'Volkswagen', model: 'Golf', jaar: 2018, km: 120000, prijs: 8000, bron: 'AutoTrader' },
    ]);
    assert.equal(r.lijst.length, 2);
    assert.deepEqual(r.verwijderdPerBron, {});
  });

  await t.test('regressie: twee verschillende autos die onder de oude 5000km/EUR500-buckets zouden botsen, botsen niet meer onder de smallere buckets', () => {
    // Gevonden op 13 dec: AutoTrader verloor 159 van de 170 vers gescrapete
    // advertenties aan deze dedup, omdat Marktplaats' candidate-pool (40.000+)
    // de kans op een toevalstreffer in dezelfde brede bucket te groot maakte.
    // Dit paar (3000 km / 300 euro verschil) viel onder de oude buckets
    // (5000/500) in dezelfde bucket, onder de nieuwe (2000/200) niet meer.
    const r = dedupliceerCrossSource([
      { merk: 'Volkswagen', model: 'Golf', jaar: 2018, km: 40000, prijs: 12000, bron: 'Marktplaats' },
      { merk: 'Volkswagen', model: 'Golf', jaar: 2018, km: 43000, prijs: 12300, bron: 'AutoTrader' },
    ]);
    assert.equal(r.lijst.length, 2, 'allebei andere autos, horen niet gededupliceerd te worden');
    assert.deepEqual(r.verwijderdPerBron, {});
  });

  await t.test('een echte cross-source duplicaat (zelfde auto, zelfde prijs/km) wordt nog steeds herkend', () => {
    const r = dedupliceerCrossSource([
      { merk: 'Volkswagen', model: 'Golf', jaar: 2018, km: 50000, prijs: 15000, bron: 'Marktplaats', brandstof: 'Benzine', imgSrc: 'x', transmissie: 'Handgeschakeld' },
      { merk: 'Volkswagen', model: 'Golf', jaar: 2018, km: 50000, prijs: 15000, bron: 'AutoTrader' },
    ]);
    assert.equal(r.lijst.length, 1);
    assert.deepEqual(r.verwijderdPerBron, { AutoTrader: 1 });
  });

  await t.test('bij een botsing wint de listing met de meeste ingevulde velden (completeness-score)', () => {
    const minder = { merk: 'Audi', model: 'A4', jaar: 2020, km: 60000, prijs: 20000, bron: 'Gaspedaal' };
    const meer = { merk: 'Audi', model: 'A4', jaar: 2020, km: 60000, prijs: 20000, bron: 'Marktplaats', brandstof: 'Diesel', imgSrc: 'y', transmissie: 'Automaat' };
    const r = dedupliceerCrossSource([minder, meer]);
    assert.equal(r.lijst.length, 1);
    assert.equal(r.lijst[0].bron, 'Marktplaats');
    assert.deepEqual(r.verwijderdPerBron, { Gaspedaal: 1 });
  });

  await t.test('listings zonder merk of prijs worden ongemoeid doorgelaten (nooit gededupliceerd)', () => {
    const r = dedupliceerCrossSource([
      { model: 'Golf', jaar: 2018, km: 50000, prijs: 15000, bron: 'Marktplaats' },
      { merk: 'Volkswagen', model: 'Golf', jaar: 2018, km: 50000, bron: 'AutoTrader' },
    ]);
    assert.equal(r.lijst.length, 2);
    assert.deepEqual(r.verwijderdPerBron, {});
  });

  await t.test('lege input geeft een lege lijst, geen crash', () => {
    const r = dedupliceerCrossSource([]);
    assert.deepEqual(r.lijst, []);
    assert.deepEqual(r.verwijderdPerBron, {});
  });
});
