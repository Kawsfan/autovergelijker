#!/usr/bin/env node
// Controleert of elke bekende bron nog actieve advertenties oplevert.
// Faalt (exit 1) de workflow-run zichtbaar als een bron plotseling wegvalt
// of fors inzakt t.o.v. de vorige run — zodat een kapotte scraper niet
// weken onopgemerkt blijft (zoals met AutoTrack/AutoTrader gebeurde).

const fs = require('fs');
const path = require('path');

const VERWACHTE_BRONNEN = ['Marktplaats', 'Gaspedaal', 'AutoScout24', 'ViaBovag', 'AutoTrack', 'AutoTrader'];
const DROP_DREMPEL = 0.5; // faal als een bron >50% inzakt t.o.v. de vorige run
const MIN_VOOR_DROPCHECK = 20; // onder deze grootte is een procentuele daling te ruizig om op te reageren

const shPath = path.join(process.cwd(), 'data', 'scrape-health.json');
let history = [];
try {
  history = JSON.parse(fs.readFileSync(shPath, 'utf8'));
} catch (e) {
  console.log('Geen data/scrape-health.json gevonden — sla check over.');
  process.exit(0);
}

if (history.length < 2) {
  console.log('Nog geen historische data om mee te vergelijken — sla check over.');
  process.exit(0);
}

const vandaag = history[history.length - 1].tellingen || {};
const gisteren = history[history.length - 2].tellingen || {};
// dedupVerwijderd: hoeveel advertenties van een bron vandaag als "duplicaat
// van een andere bron" zijn weggegooid door de cross-source dedup in
// scrape.js (zie toelichting daar). Puur informatief hier -- geen eigen
// faaldrempel -- zodat een geleidelijke bron-daling die de 50%-drempel
// hieronder nooit haalt (zoals Gaspedaal, sep '26: enkele procenten per dag)
// toch een verklaring krijgt i.p.v. onopgemerkt te blijven.
const dedupVandaag = history[history.length - 1].dedupVerwijderd || {};

// Aantal opeenvolgende dagen (terugtellend vanaf vandaag) dat een bron op 0
// staat. Vangt het geval dat de dag-op-dag-vergelijking hieronder mist: een
// bron die al 2+ dagen stilligt vergelijkt 0 t.o.v. 0 (geen "drop"), dus die
// blijft anders onopgemerkt -- precies wat er gebeurde nadat dit bestand op
// 15 aug gereset werd terwijl ViaBovag/AutoTrack al stilstonden: de
// dag-op-dag-check zag nooit meer een echte daling en bleef groen melden.
const AANHOUDEND_DREMPEL = 2; // dagen op 0 voor het als "nog steeds kapot" telt
function opeenvolgendeNulDagen(bron) {
  let n = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    if ((history[i].tellingen || {})[bron] || 0) break;
    n++;
  }
  return n;
}

let fout = false;
for (const bron of VERWACHTE_BRONNEN) {
  const nu = vandaag[bron] || 0;
  const was = gisteren[bron] || 0;
  const nulDagen = opeenvolgendeNulDagen(bron);
  if (nu === 0 && was > 0) {
    console.error(`✗ ${bron}: 0 actieve advertenties (was ${was}) — bron lijkt volledig gestopt.`);
    fout = true;
  } else if (nu === 0 && nulDagen >= AANHOUDEND_DREMPEL) {
    console.error(`✗ ${bron}: al ${nulDagen} dagen op 0 actieve advertenties — nog steeds kapot.`);
    fout = true;
  } else if (was >= MIN_VOOR_DROPCHECK && nu < was * DROP_DREMPEL) {
    const pct = Math.round(100 * (1 - nu / was));
    console.error(`✗ ${bron}: gedaald van ${was} naar ${nu} (-${pct}%) — mogelijk kapot.`);
    fout = true;
  } else {
    const dedupSuffix = dedupVandaag[bron] ? ` (waarvan ${dedupVandaag[bron]} vandaag als duplicaat van een andere bron verwijderd)` : '';
    console.log(`✓ ${bron}: ${nu} actief${was ? ` (was ${was})` : ''}${dedupSuffix}`);
  }
}

// Paginagrootte-check Marktplaats. De tellingen hierboven zijn een 7-daagse
// unie, dus een bron die per run ineens een derde oplevert zakt maar langzaam
// en haalt de 50%-drempel nooit. Zo bleef het in nov 2026 onopgemerkt dat
// Marktplaats nog maar 30 i.p.v. 100 resultaten per verzoek gaf. scrape.js
// schrijft daarom per run het grootste aantal listings dat één verzoek
// opleverde naar scrape-report.json; ligt dat onder wat we vragen, dan heeft
// Marktplaats de paginagrootte verkleind en slaat de offset-stap pagina's over.
try {
  const rapport = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data', 'scrape-report.json'), 'utf8'));
  const mp = rapport.marktplaats;
  if (mp && mp.verzoeken > 0) {
    const gem = (mp.ruw / mp.verzoeken).toFixed(1);
    if (mp.maxPerPagina < mp.gevraagdPerPagina) {
      console.error(`✗ Marktplaats: max ${mp.maxPerPagina} listings per verzoek terwijl we er ${mp.gevraagdPerPagina} vragen — paginagrootte verkleind? Pas MP_PAGINA in scripts/scrape.js aan.`);
      fout = true;
    } else {
      console.log(`✓ Marktplaats-paginagrootte: max ${mp.maxPerPagina} per verzoek (gevraagd ${mp.gevraagdPerPagina}, gem. ${gem} over ${mp.verzoeken} verzoeken)`);
    }
  }
} catch (e) { /* geen rapport: niets te controleren */ }

if (fout) {
  console.error('\nScrape-health check gefaald — controleer de betreffende scraper(s) in scripts/scrape.js.');
  process.exit(1);
}
console.log('\nAlle bronnen gezond.');
