// scripts/scrape.js - AutoVergelijker dagelijkse scraper


// Bronnen: Marktplaats + Gaspedaal + viaBOVAG + AutoTrack + AutoScout24 + AutoTrader

const fs = require('fs');
const path = require('path');
const { berekenDealScores } = require('../lib/dealscore');

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function fetchWithRetry(url, options = {}, maxPogingen = 3) {
  for (let poging = 1; poging <= maxPogingen; poging++) {
    try {
      const resp = await fetch(url, options);
      if (resp.ok) return resp;
      if (poging < maxPogingen) {
        const wacht = poging * 2000;
        console.log(`    ÃÂ¢ÃÂÃÂ» HTTP ${resp.status} ÃÂ¢ÃÂÃÂ retry ${poging}/${maxPogingen - 1} (wacht ${wacht/1000}s)...`);
        await sleep(wacht);
      } else {
        console.log(`    ÃÂ¢ÃÂÃÂ HTTP ${resp.status} na ${maxPogingen} pogingen: ${url.slice(0,80)}`);
        return resp;
      }
    } catch (err) {
      if (poging < maxPogingen) {
        const wacht = poging * 2000;
        console.log(`    ÃÂ¢ÃÂÃÂ» Fout (${err.message}) ÃÂ¢ÃÂÃÂ retry ${poging}/${maxPogingen - 1} (wacht ${wacht/1000}s)...`);
        await sleep(wacht);
      } else {
        console.log(`    ÃÂ¢ÃÂÃÂ Opgegeven na ${maxPogingen} pogingen: ${err.message}`);
        throw err;
      }
    }
  }
}

// ÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂ HEADERS ÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂ

const HEADERS_MP = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'application/json',
  'Accept-Language': 'nl-NL,nl;q=0.9',
  'Referer': 'https://www.marktplaats.nl/l/auto-s/',
};

const HEADERS_GP = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'nl-NL,nl;q=0.9,en;q=0.8',
  'Cache-Control': 'no-cache',
  'Pragma': 'no-cache',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Sec-Fetch-User': '?1',
  'Upgrade-Insecure-Requests': '1',
};

const HEADERS_VB = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'nl-NL,nl;q=0.9',
  'Cache-Control': 'no-cache',
  'Upgrade-Insecure-Requests': '1',
};

const HEADERS_AT = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'nl-NL,nl;q=0.9,en;q=0.8',
  'Cache-Control': 'no-cache',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Sec-Fetch-User': '?1',
  'Upgrade-Insecure-Requests': '1',
};

const HEADERS_AS24 = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'nl-NL,nl;q=0.9,en;q=0.8',
  'Cache-Control': 'no-cache',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Sec-Fetch-User': '?1',
  'Upgrade-Insecure-Requests': '1',
};

const HEADERS_ATR = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'nl-NL,nl;q=0.9,en;q=0.8',
  'Cache-Control': 'no-cache',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Sec-Fetch-User': '?1',
  'Upgrade-Insecure-Requests': '1',
};

// ÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂ MARKTPLAATS ÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂ

// Paginagrootte: Marktplaats' lrp-API levert sinds eind november 2026 maximaal
// 30 resultaten per verzoek, ook als je om 100 vraagt. De scraper vroeg 100 en
// schoof offset dan 100 op, waardoor 70 van elke 100 posities ongezien bleven
// (MP per run zakte van ~29k naar ~10k, zonder één HTTP-fout). Daarom vragen
// we nu expliciet om MP_PAGINA en stappen we ook met MP_PAGINA door.
const MP_PAGINA = 30;
const mpOffsets = n => Array.from({ length: n }, (_, i) => i * MP_PAGINA);
const MP_SEARCH = 'https://www.marktplaats.nl/lrp/api/search?l1CategoryId=91&numberOfResultsPerPage=' + MP_PAGINA + '&limit=' + MP_PAGINA;
const MP_API_BASE = MP_SEARCH;
const MP_OFFSETS = mpOffsets(34); // ~1.000 posities, het oude budget van de algemene query
const MP_EV_BASE = MP_SEARCH + '&query=elektrisch';
const MP_EV_OFFSETS = mpOffsets(10);

const MP_TESLA_BASE = MP_SEARCH + '&query=tesla';
const MP_TESLA_OFFSETS = mpOffsets(17);
const MP_FORD_BASE = MP_SEARCH + '&query=ford+mach-e';
const MP_FORD_OFFSETS = mpOffsets(10);
const MP_FORD_EXPLORER_BASE = MP_SEARCH + '&query=ford+explorer+elektrisch';
const MP_FORD_EXPLORER_OFFSETS = mpOffsets(7);
// Merk-specifieke Marktplaats-queries: elke entry een eigen, onafhankelijke
// zoekopdracht (dus met een eigen ~1.000-resultaten-budget bij Marktplaats'
// zoek-API -- zie MP_OFFSETS hierboven, die budget zit voor de algemene
// query al vol). offsets bepaalt hoe diep we die eigen 1.000 in gaan.
//
// Startte op MP_MIDDEN_DIEPTE (5 offsets = 500 resultaten) i.p.v. meteen de
// volle MP_VOLLE_DIEPTE (10 offsets = 1.000) -- bewuste tussenstap om te
// meten of dit extra volume Marktplaats' rate-limiting zou triggeren (zie
// de sleep-uitleg hieronder, #113). scrape-report.json van 5-6 sep bevestigt
// inmiddels twee dingen tegelijk: (1) de 8s-throttle-fix hield stand -- 0
// HTTP 403's over alle 35 merken in de daaropvolgende runs -- en (2) op
// pagina 5 (positie 500) leverden ALLE 35 merken nog 70-100 nieuwe
// resultaten op, geen enkel teken van uitputting. Beide samen rechtvaardigen
// de escalatie naar MP_VOLLE_DIEPTE hieronder.
//
// Twee groepen, samengevoegd 2 sep n.a.v. sessie-analyse ("waarom stokt het
// totaal aanbod rond 22-24k"):
// - De eerste 13 (Jeep t/m DS) bestonden al, maar stonden aanvankelijk op
//   maar 200 van hun beschikbare 1.000 (offsets [0,100]) -- gratis winst op
//   bewezen werkende queries.
// - De overige 22 (Volkswagen t/m Ford) zijn nieuw: de grootste merken in
//   Nederland, die tot nu toe GEEN eigen query hadden en dus volledig
//   afhankelijk waren van de algemene query -- die al aan de eigen
//   1.000-resultatenlimiet van Marktplaats vastzit. Dit was de belangrijkste
//   hefboom om het totale aanbod voorbij het toenmalige plafond te krijgen.
// Dec 2026: 20 pagina's van MP_PAGINA = 600 posities per merk. Kleine merken
// stoppen eerder zodra een pagina leeg terugkomt (zie mpPagina's).
const MP_VOLLE_DIEPTE = mpOffsets(20);
const MP_MERK_QUERIES = [
  { naam: 'Jeep', query: 'jeep' },
  { naam: 'Alfa Romeo', query: 'alfa+romeo' },
  { naam: 'Suzuki', query: 'suzuki' },
  { naam: 'Mitsubishi', query: 'mitsubishi' },
  { naam: 'Cupra', query: 'cupra' },
  { naam: 'MG', query: 'mg' },
  { naam: 'Polestar', query: 'polestar' },
  { naam: 'Jaguar', query: 'jaguar' },
  { naam: 'Subaru', query: 'subaru' },
  { naam: 'Lexus', query: 'lexus' },
  { naam: 'BYD', query: 'byd' },
  { naam: 'Smart', query: 'smart' },
  { naam: 'DS', query: 'ds' },
  { naam: 'Volkswagen', query: 'volkswagen' },
  { naam: 'BMW', query: 'bmw' },
  { naam: 'Toyota', query: 'toyota' },
  { naam: 'Audi', query: 'audi' },
  { naam: 'Peugeot', query: 'peugeot' },
  { naam: 'Renault', query: 'renault' },
  { naam: 'Hyundai', query: 'hyundai' },
  { naam: 'Kia', query: 'kia' },
  { naam: 'Volvo', query: 'volvo' },
  { naam: 'Skoda', query: 'skoda' },
  { naam: 'Mercedes-Benz', query: 'mercedes-benz' },
  { naam: 'Seat', query: 'seat' },
  { naam: 'Opel', query: 'opel' },
  { naam: 'Fiat', query: 'fiat' },
  { naam: 'Honda', query: 'honda' },
  { naam: 'Mazda', query: 'mazda' },
  { naam: 'Nissan', query: 'nissan' },
  { naam: 'Dacia', query: 'dacia' },
  { naam: 'Mini', query: 'mini' },
  { naam: 'Land Rover', query: 'land+rover' },
  { naam: 'Porsche', query: 'porsche' },
  // Algemeen Ford (Focus/Fiesta/Puma/Kuga e.d.) -- MP_FORD_BASE hierboven is
  // specifiek de Mach-E-EV-query, dekt de rest van het merk niet.
  { naam: 'Ford', query: 'ford' },
  // Dec 2026: merken die tot nu toe nergens een eigen query hadden en dus
  // alleen toevallig via de algemene query binnenkwamen (Xpeng: 0 op carkijker,
  // terwijl Marktplaats er 9 en AutoScout24 er 46 had). Citroën stond er
  // ook niet in; de meeste titels schrijven het zonder trema.
  { naam: 'Citroën', query: 'citroen' },
  { naam: 'Xpeng', query: 'xpeng' },
  { naam: 'Zeekr', query: 'zeekr' },
  { naam: 'Lynk & Co', query: 'lynk+co' },
  { naam: 'Leapmotor', query: 'leapmotor' },
  { naam: 'NIO', query: 'nio' },
  { naam: 'Omoda', query: 'omoda' },
  { naam: 'Jaecoo', query: 'jaecoo' },
  { naam: 'Genesis', query: 'genesis' },
];

// Telt per run hoeveel listings Marktplaats maximaal in één verzoek teruggaf.
// check-scrape-health.js slaat alarm als dat onder MP_PAGINA zakt: dan heeft
// Marktplaats de paginagrootte opnieuw verkleind en slaan we stilletjes
// resultaten over (precies wat in nov 2026 gebeurde).
const mpStats = { gevraagdPerPagina: MP_PAGINA, maxPerPagina: 0, verzoeken: 0, ruw: 0 };

// Haalt de pagina's van één Marktplaats-zoekopdracht op. Stopt vroeg zodra een
// pagina minder dan een halve pagina oplevert: dan is de zoekopdracht op.
async function mpPaginas(base, offsets, label, pauze, gezien, all) {
  for (let i = 0; i < offsets.length; i++) {
    const naam = label + ' p' + (i + 1);
    let ruw = MP_PAGINA;
    try {
      const res = await fetchWithRetry(base + '&offset=' + offsets[i], { headers: HEADERS_MP });
      if (!res.ok) { console.log(naam + ': HTTP ' + res.status); await sleep(pauze); continue; }
      const json = await res.json();
      const items = json.listings || [];
      ruw = items.length;
      mpStats.verzoeken++;
      mpStats.ruw += ruw;
      if (ruw > mpStats.maxPerPagina) mpStats.maxPerPagina = ruw;
      const found = parseerMPItems(items, gezien);
      all.push(...found);
      console.log(naam + ': ' + found.length + ' nieuw van ' + ruw + ' (totaal MP ' + all.length + ')');
    } catch (e) { console.log(naam + ': fout - ' + e.message); }
    await sleep(pauze);
    if (ruw < MP_PAGINA / 2) break;
  }
}

async function scrapeMarktplaats() {
  const all = [];
  const gezien = new Set();

  await mpPaginas(MP_API_BASE, MP_OFFSETS, 'MP', 3000, gezien, all);
  await mpPaginas(MP_EV_BASE, MP_EV_OFFSETS, 'MP EV', 4000, gezien, all);
  await mpPaginas(MP_TESLA_BASE, MP_TESLA_OFFSETS, 'MP Tesla', 4000, gezien, all);
  await mpPaginas(MP_FORD_BASE, MP_FORD_OFFSETS, 'MP Ford Mach-E', 4000, gezien, all);
  await mpPaginas(MP_FORD_EXPLORER_BASE, MP_FORD_EXPLORER_OFFSETS, 'MP Ford Explorer', 4000, gezien, all);

  // Merk-specifieke queries (zie MP_MERK_QUERIES hierboven).
  //
  // Pauze bewust 8s i.p.v. 4s, ook tussen twee merken: de run van 5 sep liet
  // zien dat Marktplaats op een 4s-cadans na ~155 verzoeken in ~10,5 minuut
  // consequent HTTP 403 gaf. Op 8s bleven de daaropvolgende runs (#113) vrij
  // van 403's.
  for (const merk of MP_MERK_QUERIES) {
    await mpPaginas(MP_SEARCH + '&query=' + merk.query, MP_VOLLE_DIEPTE, 'MP ' + merk.naam, 8000, gezien, all);
  }

  console.log(`MP: ${mpStats.verzoeken} verzoeken, gem. ${(mpStats.ruw / Math.max(1, mpStats.verzoeken)).toFixed(1)} per pagina, max ${mpStats.maxPerPagina} (gevraagd ${MP_PAGINA})`);
  return all;
}

function parseerMPItems(items, gezien) {
  const results = [];
  for (const item of items) {
    const relUrl = item.vipUrl || '';
    if (!relUrl) continue;
    const fullUrl = 'https://www.marktplaats.nl' + relUrl;
    if (gezien.has(fullUrl)) continue;
    gezien.add(fullUrl);

    const prijs = Math.round((item.priceInfo?.priceCents || 0) / 100);
    if (!prijs || prijs < 500 || prijs > 300000) continue;

    const attrs = {};
    for (const a of (item.attributes || [])) attrs[a.key] = a.value;

    results.push({
      id: 'mp-' + item.itemId,
      bron: 'Marktplaats',
      titel: (item.title || '').substring(0, 80),
      prijs,
      jaar: attrs.constructionYear ? parseInt(attrs.constructionYear) : null,
      km: attrs.mileage ? parseInt(attrs.mileage) : null,
      brandstof: attrs.fuel || '',
      carrosserie: attrs.body || '',
      transmissie: attrs.transmission || '',
      kleur: attrs.color || '',
      locatie: item.location?.cityName || 'Nederland',
      url: fullUrl,
      imgSrc: (item.pictures?.[0] ? (typeof item.pictures[0]==='string' ? item.pictures[0] : (item.pictures[0].extraExtraLargeUrl || item.pictures[0].largeUrl || item.pictures[0].mediumUrl || item.pictures[0].url || '')) : item.imageUrls?.[0]) || '',
      imgs: [...new Set([...(item.imageUrls||[]),...(item.pictures||[]).map(function(p){return typeof p==='string'?p:(p.extraExtraLargeUrl||p.largeUrl||p.mediumUrl||p.url||'')})])].filter(Boolean).slice(0,20),
      bijgewerkt: new Date().toISOString().split('T')[0]
    });
  }
  return results;
}

// ÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂ GASPEDAAL ÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂ

const GP_URLS = [
  'https://www.gaspedaal.nl/zoeken?srt=df-a',
  'https://www.gaspedaal.nl/zoeken?srt=df-a&p=2',
  'https://www.gaspedaal.nl/elektrisch',
  'https://www.gaspedaal.nl/elektrisch?p=2',
  'https://www.gaspedaal.nl/tesla',
  'https://www.gaspedaal.nl/tesla?p=2',
  'https://www.gaspedaal.nl/tesla?p=3',
  // Ford Elektrisch
  'https://www.gaspedaal.nl/ford/elektrisch',
  'https://www.gaspedaal.nl/ford/elektrisch?p=2',
  'https://www.gaspedaal.nl/ford/mach-e',
  'https://www.gaspedaal.nl/ford/mach-e?p=2',

  // Jeep
  'https://www.gaspedaal.nl/jeep',
  'https://www.gaspedaal.nl/jeep?p=2',
  // Alfa Romeo
  'https://www.gaspedaal.nl/alfa-romeo',
  'https://www.gaspedaal.nl/alfa-romeo?p=2',
  // Suzuki
  'https://www.gaspedaal.nl/suzuki',
  'https://www.gaspedaal.nl/suzuki?p=2',
  // Mitsubishi
  'https://www.gaspedaal.nl/mitsubishi',
  'https://www.gaspedaal.nl/mitsubishi?p=2',
  // Cupra
  'https://www.gaspedaal.nl/cupra',
  'https://www.gaspedaal.nl/cupra?p=2',
  // MG
  'https://www.gaspedaal.nl/mg',
  'https://www.gaspedaal.nl/mg?p=2',
  // Polestar
  'https://www.gaspedaal.nl/polestar',
  // Jaguar
  'https://www.gaspedaal.nl/jaguar',
  'https://www.gaspedaal.nl/jaguar?p=2',
  // Subaru
  'https://www.gaspedaal.nl/subaru',
  'https://www.gaspedaal.nl/subaru?p=2',
  // Lexus
  'https://www.gaspedaal.nl/lexus',
  'https://www.gaspedaal.nl/lexus?p=2',
  // BYD
  'https://www.gaspedaal.nl/byd',
  // Smart
  'https://www.gaspedaal.nl/smart',
  'https://www.gaspedaal.nl/smart?p=2',
  // DS
  'https://www.gaspedaal.nl/ds',
  'https://www.gaspedaal.nl/ds?p=2',

  // Nieuw (2 sep, sessie-analyse "waarom stokt het totaal aanbod"): de
  // grootste merken in Nederland hadden hier tot nu toe geen eigen pad,
  // dus leunden volledig op de algemene /zoeken-query hierboven (die maar
  // 2 pagina's diep gaat). Zelfde bescheiden diepte (2 pagina's) als de
  // bestaande merk-paden hierboven -- bewuste startdiepte, later gericht
  // dieper op basis van scrape-report.json-yield per merk.
  'https://www.gaspedaal.nl/volkswagen',
  'https://www.gaspedaal.nl/volkswagen?p=2',
  'https://www.gaspedaal.nl/bmw',
  'https://www.gaspedaal.nl/bmw?p=2',
  'https://www.gaspedaal.nl/toyota',
  'https://www.gaspedaal.nl/toyota?p=2',
  'https://www.gaspedaal.nl/audi',
  'https://www.gaspedaal.nl/audi?p=2',
  'https://www.gaspedaal.nl/peugeot',
  'https://www.gaspedaal.nl/peugeot?p=2',
  'https://www.gaspedaal.nl/renault',
  'https://www.gaspedaal.nl/renault?p=2',
  'https://www.gaspedaal.nl/hyundai',
  'https://www.gaspedaal.nl/hyundai?p=2',
  'https://www.gaspedaal.nl/kia',
  'https://www.gaspedaal.nl/kia?p=2',
  'https://www.gaspedaal.nl/volvo',
  'https://www.gaspedaal.nl/volvo?p=2',
  'https://www.gaspedaal.nl/skoda',
  'https://www.gaspedaal.nl/skoda?p=2',
  'https://www.gaspedaal.nl/mercedes-benz',
  'https://www.gaspedaal.nl/mercedes-benz?p=2',
  'https://www.gaspedaal.nl/seat',
  'https://www.gaspedaal.nl/seat?p=2',
  'https://www.gaspedaal.nl/opel',
  'https://www.gaspedaal.nl/opel?p=2',
  'https://www.gaspedaal.nl/fiat',
  'https://www.gaspedaal.nl/fiat?p=2',
  'https://www.gaspedaal.nl/honda',
  'https://www.gaspedaal.nl/honda?p=2',
  'https://www.gaspedaal.nl/mazda',
  'https://www.gaspedaal.nl/mazda?p=2',
  'https://www.gaspedaal.nl/nissan',
  'https://www.gaspedaal.nl/nissan?p=2',
  'https://www.gaspedaal.nl/dacia',
  'https://www.gaspedaal.nl/dacia?p=2',
  'https://www.gaspedaal.nl/mini',
  'https://www.gaspedaal.nl/mini?p=2',
  'https://www.gaspedaal.nl/land-rover',
  'https://www.gaspedaal.nl/land-rover?p=2',
  'https://www.gaspedaal.nl/porsche',
  'https://www.gaspedaal.nl/porsche?p=2',
  // Algemeen Ford (Focus/Fiesta/Puma/Kuga e.d.) -- /ford/elektrisch en
  // /ford/mach-e hierboven dekken alleen de EV-varianten.
  'https://www.gaspedaal.nl/ford',
  'https://www.gaspedaal.nl/ford?p=2',
  // Dec 2026: merken zonder eigen pad (zie MP_MERK_QUERIES).
  'https://www.gaspedaal.nl/citroen',
  'https://www.gaspedaal.nl/citroen?p=2',
  'https://www.gaspedaal.nl/xpeng',
  'https://www.gaspedaal.nl/zeekr',
  'https://www.gaspedaal.nl/leapmotor',
  'https://www.gaspedaal.nl/omoda',
  'https://www.gaspedaal.nl/jaecoo',
];

async function scrapeGaspedaal() {
  const all = [];
  const gezien = new Set();

  for (let i = 0; i < GP_URLS.length; i++) {
    const url = GP_URLS[i];
    const label = `GP p${i + 1}`;
    try {
      const resp = await fetchWithRetry(url, { headers: HEADERS_GP });
      console.log(` ${label}: HTTP ${resp.status}`);
      if (!resp.ok) continue;
      const html = await resp.text();
      const found = parseerGaspedaal(html, gezien, label);
      all.push(...found);
      console.log(` ${label}: ${found.length} nieuw ÃÂÃÂ¢ÃÂÃÂÃÂÃÂ totaal GP ${all.length}`);
    } catch (e) {
      console.log(` ${label}: fout - ${e.message}`);
    }
    if (i < GP_URLS.length - 1) await sleep(6000);
  }
  return all;
}

function parseerGaspedaal(html, gezien, label) {
  const ldBlocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  let items = [];
  for (const block of ldBlocks) {
    try {
      const d = JSON.parse(block[1]);
      if (d['@type'] === 'ItemList' && Array.isArray(d.itemListElement)) {
        items = d.itemListElement.map(e => e.item);
        console.log(` ${label}: ${items.length} JSON-LD items`);
        break;
      }
    } catch (e) { /* doorgaan */ }
  }

  if (items.length === 0) {
    console.log(` ${label}: geen JSON-LD items gevonden`);
    return [];
  }

  // Was 1: zoek eerst naar \"portalen\":[ en kijk dan in de 800 tekens erna
  // naar een redirect-url -- brak stil op 8/9 nov toen Gaspedaal de
  // pagina-structuur rond die sleutel wijzigde (JSON-LD bleef intact, dus
  // ${items.length} items hierboven klopte nog, maar klikUrls viel naar 0).
  // Was 2 (PR #176): redirect-url-patroon over de hele pagina zoeken en
  // positioneel aan items[i] koppelen (ervan uitgaand dat elk voertuig
  // precies 1 klikUrl had, in dezelfde volgorde) -- bleek zelf ook kapot:
  // Gaspedaal is intussen naar www.gaspedaal.nl/api/proxy/redirect/vehicle/
  // overgestapt (was api.gaspedaal.nl/redirect/vehicle/), dus matchte nog
  // steeds 0x. Bovendien klopte de positionele aanname niet meer: op 12 nov
  // stonden er 119 klikUrls tegenover 100 JSON-LD items (sommige advertenties
  // hebben >1 "portalen"-entry), dus items[i] zou met het oude patroon vaak
  // de verkeerde klikUrl krijgen.
  // Robuuster: elke advertentie in de pagina-payload heeft zijn eigen
  // \"advertentieId\":<id>,...,\"portalen\":[{\"klikUrl\":\"...\"}] -- en
  // item['@id'] (https://www.gaspedaal.nl/zoeken#<id>) is exact die
  // advertentieId. Koppel dus op id in plaats van op positie: pak per
  // advertentieId de eerste klikUrl die volgt vóór de volgende advertentieId.
  const klikUrlPerId = new Map();
  for (const m of html.matchAll(/\\"advertentieId\\":(\d+),(?:(?!\\"advertentieId\\":)[\s\S])*?\\"klikUrl\\":\\"([^\\"]+)\\"/g)) {
    if (!klikUrlPerId.has(m[1])) klikUrlPerId.set(m[1], m[2]);
  }

  console.log(` ${label}: ${klikUrlPerId.size} klikUrls gevonden`);

  const results = [];

  for (const item of items) {
    const rawId = item['@id']?.split('#')[1];
    if (!rawId) continue;
    const url = klikUrlPerId.get(rawId);
    if (!url) continue;
    const id = 'gp-' + rawId;
    if (gezien.has(id)) continue;
    gezien.add(id);

    const prijs = item.offers?.price || 0;
    if (!prijs || prijs < 500 || prijs > 500000) continue;

    results.push({
      id,
      bron: 'Gaspedaal',
      titel: (item.name || '').substring(0, 80),
      prijs,
      jaar: item.productionDate || null,
      km: item.mileageFromOdometer?.value ?? null,
      brandstof: item.fuelType || '',
      carrosserie: item.bodyType || '',
      transmissie: item.vehicleTransmission || '',
      kleur: item.color || '',
      locatie: item.offers?.seller?.address?.addressLocality || 'Nederland',
      url,
      imgSrc: item.image || '',
      imgs: item.image ? [item.image] : [],
      bijgewerkt: new Date().toISOString().split('T')[0]
    });
  }
  return results;
}

// ÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂ VIABOVAG ÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂ


function vbUrl(p){ return p===1?'https://www.viabovag.nl/auto/occasion':'https://www.viabovag.nl/auto/occasion'+(p>1?'?pagina='+p:''); }
const VB_URLS = Array.from({length:30},(_,i)=>vbUrl(i+1));

async function scrapeViaBovag() {
  const all = [];
  const gezien = new Set();

  for (let i = 0; i < VB_URLS.length; i++) {
    const url = VB_URLS[i];
    const label = `VB p${i + 1}`;
    try {
      const resp = await fetchWithRetry(url, { headers: HEADERS_VB });
      console.log(` ${label}: HTTP ${resp.status}`);
      if (!resp.ok) continue;
      const html = await resp.text();
      const found = parseerViaBovag(html, gezien, label, i === 0);
      all.push(...found);
      console.log(` ${label}: ${found.length} nieuw ÃÂÃÂ¢ÃÂÃÂÃÂÃÂ totaal VB ${all.length}`);
    } catch (e) {
      console.log(` ${label}: fout - ${e.message}`);
    }
    if (i < VB_URLS.length - 1) await sleep(7000);
  }
  return all;
}

// Next.js App Router/RSC serialiseert server-data als self.__next_f.push
// ([chunkId, "regel1\nregel2\n..."])-aanroepen; elke regel is doorgaans
// "<id>:<payload>" waarbij <payload> ofwel direct geldige JSON is, ofwel
// geldige JSON na een enkel type-letterteken (I=import, H=hint, T=text,
// etc. -- React's eigen Flight-notatie). We reïmplementeren die notatie niet
// volledig; in plaats daarvan zoeken we alle JSON-parseerbare regel-payloads
// af op objecten die op een auto-listing lijken (bevat zowel een prijs- als
// een titel/merk-achtig veld), ongeacht waar ze in de boomstructuur zitten.
function extraheerViaBovagFlightItems(html) {
  const chunks = [...html.matchAll(/self\.__next_f\.push\(\[\d+,\s*"((?:\\.|[^"\\])*)"\]\)/g)]
    .map(function(m) {
      try { return JSON.parse('"' + m[1] + '"'); } catch (e) { return ''; }
    });

  const gevonden = [];
  const gezienObj = new Set();
  function lijktOpListing(v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
    const laag = Object.keys(v).map(function(k){ return k.toLowerCase(); });
    const heeftPrijs = laag.some(function(k){ return k.includes('price') || k === 'prijs' || k === 'vraagprijs'; });
    const heeftTitel = laag.some(function(k){ return k.includes('title') || k === 'titel' || k.includes('brand') || k === 'merk' || k === 'name' || k === 'naam'; });
    return heeftPrijs && heeftTitel;
  }
  function doorzoek(v, diepte) {
    if (v == null || diepte > 8) return;
    if (typeof v !== 'object') return;
    if (lijktOpListing(v)) {
      const key = JSON.stringify(v).slice(0, 200);
      if (!gezienObj.has(key)) { gezienObj.add(key); gevonden.push(v); }
      return; // niet verder afdalen binnen een gevonden listing-object
    }
    if (Array.isArray(v)) { v.forEach(function(x){ doorzoek(x, diepte + 1); }); return; }
    Object.keys(v).forEach(function(k){ doorzoek(v[k], diepte + 1); });
  }

  chunks.forEach(function(chunkTekst) {
    if (!chunkTekst) return;
    chunkTekst.split('\n').forEach(function(regel) {
      const m = regel.match(/^[0-9a-f]+:(.*)$/i);
      const payload = m ? m[1] : regel;
      // Payload begint met JSON ([ of { of "), evt. na één type-letterteken.
      for (var offset = 0; offset <= 1; offset++) {
        const kandidaat = payload.slice(offset);
        if (!kandidaat || !/^[[{]/.test(kandidaat)) continue;
        try { doorzoek(JSON.parse(kandidaat), 0); break; } catch (e) { /* volgende offset of regel */ }
      }
    });
  });
  return gevonden;
}

// Diagnose voor het paginerings-mysterie uit #97: alle 30 "pagina's"
// (?pagina=2, ?pagina=3, ...) leverden identiek dezelfde 24 resultaten op --
// de nieuwe (RSC-)site lijkt die query-param niet meer server-side te
// respecteren. Zoekt in dezelfde Flight-chunks naar sleutels die op
// paginerings-metadata lijken (totalCount/totalPages/pageSize/currentPage/
// hasNextPage e.d.), zodat uit de eerstvolgende workflow-run-logs blijkt of
// de site dat soort info überhaupt meestuurt (en zo ja, onder welke naam)
// i.p.v. daar blind naar te gissen.
function vindViaBovagPaginaHints(html) {
  const hints = [];
  const patroon = /totalcount|totalpages|totalresults|totalitems|pagesize|currentpage|pagenumber|hasnextpage|resultcount/i;
  const chunks = [...html.matchAll(/self\.__next_f\.push\(\[\d+,\s*"((?:\\.|[^"\\])*)"\]\)/g)]
    .map(function(m) { try { return JSON.parse('"' + m[1] + '"'); } catch (e) { return ''; } });
  function doorzoek(v, pad, diepte) {
    if (v == null || diepte > 8 || hints.length >= 20) return;
    if (typeof v !== 'object') return;
    if (Array.isArray(v)) { v.forEach(function(x, i){ doorzoek(x, pad + '[' + i + ']', diepte + 1); }); return; }
    Object.keys(v).forEach(function(k) {
      if (patroon.test(k) && (typeof v[k] === 'number' || typeof v[k] === 'string')) {
        hints.push(pad + '.' + k + '=' + JSON.stringify(v[k]));
      }
      doorzoek(v[k], pad + '.' + k, diepte + 1);
    });
  }
  chunks.forEach(function(chunkTekst) {
    if (!chunkTekst) return;
    chunkTekst.split('\n').forEach(function(regel) {
      const m = regel.match(/^([0-9a-f]+):(.*)$/i);
      const idPrefix = m ? m[1] : '?';
      const payload = m ? m[2] : regel;
      for (var offset = 0; offset <= 1; offset++) {
        const kandidaat = payload.slice(offset);
        if (!kandidaat || !/^[[{]/.test(kandidaat)) continue;
        try { doorzoek(JSON.parse(kandidaat), 'chunk' + idPrefix, 0); break; } catch (e) { /* volgende offset/regel */ }
      }
    });
  });
  return hints;
}

// Paginerings-mysterie (#97/#98) afgesloten: vindViaBovagPaginaHints() vond
// geen paginerings-metadata in de HTML, en ?pagina=N levert altijd dezelfde
// 24 resultaten op. Als laatste poging is ook Next.js' eigen RSC-
// navigatiemechanisme geprobeerd (header "RSC: 1"/"Next-Url", die de kale
// Flight-payload teruggeeft i.p.v. de gecachete HTML) -- de server reageerde
// daar wel op (content-type text/x-component), maar een harde
// overlap-vergelijking in productie (run 33363417581, 31 aug) bevestigde dat
// dit exact dezelfde 24 advertenties zijn: "24/24 identiek aan pagina 1, 0
// ECHT NIEUW" voor beide headervarianten. ViaBovag negeert de paginering dus
// structureel, ook via deze route -- geen verder te proberen spoor zonder
// hun officiële API of live browser-inspectie.
//
// De 24-per-run-limiet blijkt in de praktijk minder erg dan de naam doet
// vermoeden: pagina 1 toont kennelijk een wisselende/roterende selectie (elke
// run een andere 24), die zich over de vele runs binnen het 7-dagen
// cutoff-venster opstapelt tot een totaal dat ruim boven de 24 uitkomt (in de
// praktijk 150-300+, zie data/scrape-health.json) -- geen garantie op het
// volledige ~500-560-aanbod, maar wel een aanzienlijk deel ervan.

// viaBOVAG leverde tot ~15 aug 2026 betrouwbaar __NEXT_DATA__; sindsdien
// levert dat blok niets meer op (site-herbouw, framework-wissel?). Tot we
// weten wat de nieuwe paginastructuur is, proberen we hier ook de twee
// andere gangbare SSR-hydratiepatronen (Nuxt, en JSON-LD zoals AutoTrack al
// succesvol gebruikt) voor we het opgeven -- en loggen we op de eerste
// pagina van elke run genoeg over de ruwe HTML om de echte nieuwe structuur
// te kunnen achterhalen uit de workflow-logs, zonder de site zelf te hoeven
// bezoeken.
function parseerViaBovag(html, gezien, label, uitgebreideDiagnose) {
  const results = [];

  let items = null;
  let bron = null;

  const ndMatch = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]+?)<\/script>/);
  if (ndMatch) {
    try {
      const nd = JSON.parse(ndMatch[1]);
      const sr = nd.props?.pageProps?.serverSearchResults;
      items = sr?.results || [];
      bron = '__NEXT_DATA__';
    } catch (e) { /* val door naar volgende strategie */ }
  }

  if (!items) {
    const nuxtMatch = html.match(/<script id="__NUXT_DATA__"[^>]*>([\s\S]+?)<\/script>/)
      || html.match(/window\.__NUXT__\s*=\s*(\{[\s\S]+?\});?\s*<\/script>/);
    if (nuxtMatch) {
      try {
        const nd = JSON.parse(nuxtMatch[1]);
        // Nuxt-payloads verschillen sterk per site-opzet; dit is een gok naar
        // de meest gangbare vindplaats. Faalt dit, dan valt de diagnose
        // hieronder terug op de ruwe structuur-dump.
        const guess = nd.data?.results || nd.state?.results || nd.props?.pageProps?.results;
        if (Array.isArray(guess)) { items = guess; bron = '__NUXT__'; }
      } catch (e) { /* val door */ }
    }
  }

  if (!items) {
    const ldBlocks = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
    for (const block of ldBlocks) {
      try {
        const d = JSON.parse(block[1]);
        if (d['@type'] === 'ItemList' && Array.isArray(d.itemListElement)) {
          items = d.itemListElement.map(e => e.item || e).filter(Boolean);
          bron = 'JSON-LD ItemList';
          break;
        }
      } catch (e) { /* volgend blok */ }
    }
  }

  // RSC Flight-protocol (Next.js App Router): viaBOVAG's SSR-hydratatiedata
  // zit sinds de framework-wissel in self.__next_f.push([id,"..."])-chunks
  // i.p.v. één __NEXT_DATA__-blob. De vorige diagnose (#92) bevestigde dit
  // (id="_R_"-webpack-chunk, geen bruikbare ld+json). Geen officieel
  // geparste boomstructuur -- we scannen de losgekoppelde chunk-teksten op
  // JSON-eilanden die op een auto-listing lijken (prijs + titel/merk-achtig
  // veld). Fragieler dan de andere strategieën (breekt mogelijk weer bij een
  // volgende ViaBovag-release), maar de enige route zonder hun officiële
  // Flight-boomstructuur te reïmplementeren.
  if (!items) {
    const flightItems = extraheerViaBovagFlightItems(html);
    if (flightItems.length) { items = flightItems; bron = 'RSC-Flight'; }
  }

  if (!items) {
    console.log(` ${label}: geen enkel bekend data-patroon gevonden (__NEXT_DATA__/__NUXT__/JSON-LD/RSC-Flight), skip`);
    if (uitgebreideDiagnose) {
      const scriptTags = [...html.matchAll(/<script\b([^>]*)>/g)]
        .map(m => m[1].trim()).filter(a => /id=|type="application/.test(a)).slice(0, 25);
      console.log(`   diagnose ${label}: HTML ${html.length} chars, title="${(html.match(/<title>([^<]*)<\/title>/)||[])[1] || '?'}"`);
      console.log(`   diagnose ${label}: relevante <script>-tags gevonden (max 25): ${JSON.stringify(scriptTags)}`);
      // Vervolgvraag na de vorige diagnose (zie #92): er staan wel 2
      // application/ld+json-blokken in de pagina, alleen niet van het
      // @type ItemList dat we herkennen. Log hier wat ze wél bevatten
      // (@type + eerste 300 tekens) -- misschien staan de listings er per
      // stuk in (bv. individuele Product/Car-items) i.p.v. als ItemList,
      // wat een veel simpelere fix zou zijn dan het RSC-Flight-protocol
      // (self.__next_f.push(...)) proberen te parsen, dat de duidelijkste
      // aanwijzing is (samen met id="_R_" op de webpack-chunk hierboven)
      // dat viaBOVAG inmiddels Next.js App Router + React Server
      // Components gebruikt i.p.v. de oude Pages Router met __NEXT_DATA__.
      const ldBlocksVoorDiagnose = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
      ldBlocksVoorDiagnose.forEach((block, i) => {
        try {
          const d = JSON.parse(block[1]);
          const typ = Array.isArray(d) ? `array[${d.length}], eerste @type=${d[0]?.['@type']}` : d['@type'];
          console.log(`   diagnose ${label}: ld+json-blok ${i + 1}/${ldBlocksVoorDiagnose.length}: @type=${typ}, snippet=${block[1].slice(0, 300).replace(/\s+/g, ' ')}`);
        } catch (e) {
          console.log(`   diagnose ${label}: ld+json-blok ${i + 1}/${ldBlocksVoorDiagnose.length}: parse-fout (${e.message}), snippet=${block[1].slice(0, 300).replace(/\s+/g, ' ')}`);
        }
      });
      const flightChunks = (html.match(/self\.__next_f\.push\(/g) || []).length;
      console.log(`   diagnose ${label}: self.__next_f.push(...)-chunks gevonden: ${flightChunks} (>0 bevestigt RSC/App Router i.p.v. Pages Router)`);
    }
    return results;
  }
  console.log(` ${label}: ${items.length} resultaten via ${bron}`);

  // RSC-Flight-items zijn heuristisch gevonden JSON-objecten met onbekende,
  // niet-gedocumenteerde veldnamen -- flexibele mapping die meerdere
  // gangbare varianten probeert i.p.v. één vaste vorm aan te nemen.
  if (bron === 'RSC-Flight') {
    // Eerste run (#97) onthulde de echte top-level sleutels: id, mobilityType,
    // url, friendlyUriPart, externalAdvertisementUrl, imageUrl, title, price,
    // priceExcludesVat, isFinanceable, vehicle, company, useAdbooster. title/
    // price/imageUrl mapten meteen goed; km/jaar/brandstof/locatie bleven
    // null omdat ze -- net als in de oude __NEXT_DATA__-vorm hierboven --
    // genest zitten in vehicle/company. Zelfde backend/domeinmodel, alleen
    // een andere renderlaag, dus hergebruikt hier bewust exact dezelfde
    // veldnamen (v.mileage/v.year/v.fuelTypes/company.city) die daar al
    // bewezen werken, met de generieke veld()-fallbacks als vangnet mocht
    // die aanname toch niet (meer) kloppen.
    for (const item of items) {
      const veld = function(){ for (var i=0;i<arguments.length;i++){ var v=arguments[i]; if (v!=null && v!=='') return v; } return null; };
      const rawUrl = veld(item.url, item.href, item.detailUrl, item.link, item.slug);
      if (!rawUrl) continue;
      const url = String(rawUrl).startsWith('http') ? String(rawUrl) : 'https://www.viabovag.nl' + (String(rawUrl).startsWith('/') ? '' : '/') + rawUrl;
      if (gezien.has(url)) continue;
      gezien.add(url);

      const idM = url.match(/(\d{4,})\/?$/);
      const id = 'vb_' + (idM ? idM[1] : url.replace(/[^a-z0-9]/gi, '').slice(-24));

      const v = item.vehicle || {};
      const co = item.company || {};
      const fuelArr = Array.isArray(v.fuelTypes) ? v.fuelTypes : (v.fuelTypes ? [v.fuelTypes] : []);

      const prijsRaw = veld(item.price, item.prijs, item.vraagprijs);
      const prijs = prijsRaw != null ? parseInt(String(prijsRaw).replace(/[^\d]/g, '')) || null : null;
      const kmRaw = veld(v.mileage, item.mileage, item.km, item.kilometerstand, item.mileageKm);
      const km = kmRaw != null ? parseInt(String(kmRaw).replace(/[^\d]/g, '')) || null : null;
      const jaarRaw = veld(v.year, item.year, item.jaar, item.bouwjaar, item.modelYear, item.constructionYear);
      const jaarM = String(jaarRaw||'').match(/\b(19|20)\d{2}\b/);
      const titel = veld(item.title, item.titel, item.name, item.naam);
      const imgSrc = veld(item.image, item.imageUrl, item.imgSrc, item.thumbnail, Array.isArray(item.images)?item.images[0]:null);

      results.push({
        id,
        bron: 'ViaBovag',
        titel: titel ? String(titel).substring(0, 80) : null,
        prijs,
        km,
        jaar: jaarM ? parseInt(jaarM[0]) : null,
        brandstof: veld(fuelArr[0], item.fuelType, item.brandstof) || '',
        locatie: veld(co.city, item.city, item.plaats, item.location) || null,
        url,
        imgSrc: typeof imgSrc === 'string' ? imgSrc : '',
        imgs: typeof imgSrc === 'string' ? [imgSrc] : [],
        bijgewerkt: new Date().toISOString().slice(0, 10),
      });
    }
    if (uitgebreideDiagnose && results.length) {
      console.log(`   diagnose ${label}: RSC-Flight voorbeeldobject (ruwe sleutels): ${JSON.stringify(Object.keys(items[0]))}`);
      console.log(`   diagnose ${label}: RSC-Flight vehicle-subobject: ${JSON.stringify(items[0].vehicle)}`);
      console.log(`   diagnose ${label}: RSC-Flight company-subobject: ${JSON.stringify(items[0].company)}`);
      console.log(`   diagnose ${label}: RSC-Flight eerste gemapte listing: ${JSON.stringify(results[0])}`);
      // Alle 30 "pagina's" (?pagina=N) leverden in #97 identiek dezelfde 24
      // resultaten op -- de site lijkt die query-param niet meer server-side
      // te respecteren. Check of er ergens paginerings-metadata meegestuurd
      // wordt, als aanwijzing voor hoe de échte paginering nu werkt.
      const paginaHints = vindViaBovagPaginaHints(html);
      console.log(`   diagnose ${label}: paginerings-achtige velden gevonden (max 20): ${paginaHints.length ? JSON.stringify(paginaHints) : '(geen)'}`);
    }
    return results;
  }

  // __NEXT_DATA__/__NUXT__ leveren viaBOVAG's eigen vehicle/company-vormige
  // items; JSON-LD is schema.org-gestructureerd (Car/Offer) zoals AutoTrack
  // ook gebruikt -- andere velden, dus niet door dezelfde mapping heen.
  if (bron === 'JSON-LD ItemList') {
    for (const item of items) {
      const rawUrl = item.url || item['@id'] || '';
      if (!rawUrl) continue;
      const url = rawUrl.startsWith('http') ? rawUrl : 'https://www.viabovag.nl' + rawUrl;
      if (gezien.has(url)) continue;
      gezien.add(url);

      const idM = url.match(/(\d{4,})\/?$/);
      const id = 'vb_' + (idM ? idM[1] : url.replace(/[^a-z0-9]/gi, '').slice(-24));

      const prijs = item.offers?.price || item.price || 0;
      const kmRaw = item.mileageFromOdometer?.value ?? item.mileage ?? null;
      const km = kmRaw ? parseInt(String(kmRaw).replace(/[^\d]/g, '')) : null;
      const yearM = String(item.productionDate || item.modelDate || '').match(/\b(19|20)\d{2}\b/);
      const imgSrc = (Array.isArray(item.image) ? item.image[0] : item.image) || '';

      results.push({
        id,
        bron: 'ViaBovag',
        titel: (item.name || '').substring(0, 80),
        prijs: typeof prijs === 'string' ? parseInt(prijs.replace(/[^\d]/g, '')) : (prijs || null),
        km,
        jaar: yearM ? parseInt(yearM[0]) : null,
        brandstof: item.fuelType || '',
        locatie: item.offers?.seller?.address?.addressLocality || null,
        url,
        imgSrc: typeof imgSrc === 'string' ? imgSrc : '',
        imgs: (Array.isArray(item.image) ? item.image : (item.image ? [item.image] : [])).filter(u => typeof u === 'string'),
        bijgewerkt: new Date().toISOString().slice(0, 10),
      });
    }
    return results;
  }

  for (const item of items) {
    if (!item.url || !item.id) continue;
    const id = 'vb_' + item.id;
    if (gezien.has(id)) continue;
    gezien.add(id);

    const v = item.vehicle || {};
    const fuelArr = Array.isArray(v.fuelTypes) ? v.fuelTypes : (v.fuelTypes ? [v.fuelTypes] : []);
    const brandstof = fuelArr[0] || null;

    results.push({
      id,
      bron: 'ViaBovag',
      titel: item.title || (`${v.brand || ''} ${v.model || ''}`).trim(),
      prijs: item.price != null ? parseInt(item.price) : null,
      km: v.mileage != null ? parseInt(v.mileage) : null,
      jaar: v.year || null,
      brandstof,
      locatie: item.company?.city || null,
      url: 'https://www.viabovag.nl' + item.url,
      imgSrc: item.imageUrl || '',
      imgs: item.imageUrl ? [item.imageUrl] : [],
      bijgewerkt: new Date().toISOString().slice(0, 10),
    });
  }

  return results;
}

const AT_URLS = [
  // Algemeen aanbod
  'https://www.autotrack.nl/aanbod',
  'https://www.autotrack.nl/aanbod?pageNumber=2&pageSize=30',
  'https://www.autotrack.nl/aanbod?pageNumber=3&pageSize=30',
  // Hybride
  'https://www.autotrack.nl/aanbod/brandstofsoort/hybride-benzine',
  'https://www.autotrack.nl/aanbod/brandstofsoort/hybride-benzine?pageNumber=2&pageSize=30',
  // Elektrisch
  'https://www.autotrack.nl/aanbod/brandstofsoort/elektriciteit',
  'https://www.autotrack.nl/aanbod/brandstofsoort/elektriciteit?pageNumber=2&pageSize=30',
  'https://www.autotrack.nl/aanbod/brandstofsoort/elektriciteit?pageNumber=3&pageSize=30',
  'https://www.autotrack.nl/aanbod/merk/tesla',
  'https://www.autotrack.nl/aanbod/merk/tesla?pageNumber=2&pageSize=30',
  'https://www.autotrack.nl/aanbod/merk/tesla?pageNumber=3&pageSize=30',
  // Ford Mach-E
  'https://www.autotrack.nl/aanbod/merk/ford/model/mustang-mach-e',
  'https://www.autotrack.nl/aanbod/merk/ford/model/mustang-mach-e?pageNumber=2&pageSize=30',
  'https://www.autotrack.nl/aanbod/merk/ford/model/mustang-mach-e?pageNumber=3&pageSize=30',
  // Ford Explorer Elektrisch
  'https://www.autotrack.nl/aanbod/merk/ford/model/explorer',
  'https://www.autotrack.nl/aanbod/merk/ford/model/explorer?pageNumber=2&pageSize=30',

  // Nieuw (sessie-analyse "waarom stokt het totaal aanbod"): dezelfde 22
  // grootste NL-merken als bij Marktplaats/Gaspedaal/AutoScout24 (#112),
  // hier toegevoegd via het al bewezen werkende /aanbod/merk/<merk>-pad
  // (zie tesla/ford hierboven). Bescheiden startdiepte (2 pagina's), later
  // gericht dieper op basis van per-merk yield.
  'https://www.autotrack.nl/aanbod/merk/volkswagen',
  'https://www.autotrack.nl/aanbod/merk/volkswagen?pageNumber=2&pageSize=30',
  'https://www.autotrack.nl/aanbod/merk/bmw',
  'https://www.autotrack.nl/aanbod/merk/bmw?pageNumber=2&pageSize=30',
  'https://www.autotrack.nl/aanbod/merk/toyota',
  'https://www.autotrack.nl/aanbod/merk/toyota?pageNumber=2&pageSize=30',
  'https://www.autotrack.nl/aanbod/merk/audi',
  'https://www.autotrack.nl/aanbod/merk/audi?pageNumber=2&pageSize=30',
  'https://www.autotrack.nl/aanbod/merk/peugeot',
  'https://www.autotrack.nl/aanbod/merk/peugeot?pageNumber=2&pageSize=30',
  'https://www.autotrack.nl/aanbod/merk/renault',
  'https://www.autotrack.nl/aanbod/merk/renault?pageNumber=2&pageSize=30',
  'https://www.autotrack.nl/aanbod/merk/hyundai',
  'https://www.autotrack.nl/aanbod/merk/hyundai?pageNumber=2&pageSize=30',
  'https://www.autotrack.nl/aanbod/merk/kia',
  'https://www.autotrack.nl/aanbod/merk/kia?pageNumber=2&pageSize=30',
  'https://www.autotrack.nl/aanbod/merk/volvo',
  'https://www.autotrack.nl/aanbod/merk/volvo?pageNumber=2&pageSize=30',
  'https://www.autotrack.nl/aanbod/merk/skoda',
  'https://www.autotrack.nl/aanbod/merk/skoda?pageNumber=2&pageSize=30',
  'https://www.autotrack.nl/aanbod/merk/mercedes-benz',
  'https://www.autotrack.nl/aanbod/merk/mercedes-benz?pageNumber=2&pageSize=30',
  'https://www.autotrack.nl/aanbod/merk/seat',
  'https://www.autotrack.nl/aanbod/merk/seat?pageNumber=2&pageSize=30',
  'https://www.autotrack.nl/aanbod/merk/opel',
  'https://www.autotrack.nl/aanbod/merk/opel?pageNumber=2&pageSize=30',
  'https://www.autotrack.nl/aanbod/merk/fiat',
  'https://www.autotrack.nl/aanbod/merk/fiat?pageNumber=2&pageSize=30',
  'https://www.autotrack.nl/aanbod/merk/honda',
  'https://www.autotrack.nl/aanbod/merk/honda?pageNumber=2&pageSize=30',
  'https://www.autotrack.nl/aanbod/merk/mazda',
  'https://www.autotrack.nl/aanbod/merk/mazda?pageNumber=2&pageSize=30',
  'https://www.autotrack.nl/aanbod/merk/nissan',
  'https://www.autotrack.nl/aanbod/merk/nissan?pageNumber=2&pageSize=30',
  'https://www.autotrack.nl/aanbod/merk/dacia',
  'https://www.autotrack.nl/aanbod/merk/dacia?pageNumber=2&pageSize=30',
  'https://www.autotrack.nl/aanbod/merk/mini',
  'https://www.autotrack.nl/aanbod/merk/mini?pageNumber=2&pageSize=30',
  'https://www.autotrack.nl/aanbod/merk/land-rover',
  'https://www.autotrack.nl/aanbod/merk/land-rover?pageNumber=2&pageSize=30',
  'https://www.autotrack.nl/aanbod/merk/porsche',
  'https://www.autotrack.nl/aanbod/merk/porsche?pageNumber=2&pageSize=30',
  // Algemeen Ford -- merk/ford/model/mustang-mach-e en /explorer hierboven
  // dekken alleen die 2 EV-modellen, niet de rest van het merk.
  'https://www.autotrack.nl/aanbod/merk/ford',
  'https://www.autotrack.nl/aanbod/merk/ford?pageNumber=2&pageSize=30',
];

async function scrapeAutoTrack() {
  const all = [];
  const gezien = new Set();

  for (let i = 0; i < AT_URLS.length; i++) {
    const url = AT_URLS[i];
    const label = `AT p${i + 1}`;
    try {
      const resp = await fetchWithRetry(url, { headers: HEADERS_AT });
      console.log(` ${label}: HTTP ${resp.status}`);
      if (!resp.ok) continue;
      const html = await resp.text();
      const found = parseerAutoTrack(html, gezien, label);
      all.push(...found);
      console.log(` ${label}: ${found.length} nieuw ÃÂÃÂ¢ÃÂÃÂÃÂÃÂ totaal AT ${all.length}`);
    } catch (e) {
      console.log(` ${label}: fout - ${e.message}`);
    }
    if (i < AT_URLS.length - 1) await sleep(6000);
  }
  return all;
}

function parseerAutoTrack(html, gezien, label) {
  const ldBlocks = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
  let items = [];

  for (const block of ldBlocks) {
    try {
      const d = JSON.parse(block[1]);
      if (d['@type'] === 'ItemList' && Array.isArray(d.itemListElement)) {
        items = d.itemListElement.map(e => e.item || e).filter(Boolean);
        console.log(` ${label}: ${items.length} JSON-LD items`);
        break;
      }
    } catch (e) { /* doorgaan */ }
  }

  if (items.length === 0) {
    for (const block of ldBlocks) {
      try {
        const d = JSON.parse(block[1]);
        if (Array.isArray(d) && d[0]?.['@type'] === 'Car') {
          items = d;
          console.log(` ${label}: ${items.length} Car items (array)`);
          break;
        }
      } catch (e) { /* doorgaan */ }
    }
  }

  if (items.length === 0) {
    console.log(` ${label}: geen JSON-LD items gevonden`);
    return [];
  }

  const results = [];
  for (const item of items) {
    const rawUrl = item.url || item['@id'] || '';
    if (!rawUrl) continue;

    const url = rawUrl.startsWith('http') ? rawUrl : 'https://www.autotrack.nl' + rawUrl;
    if (gezien.has(url)) continue;
    gezien.add(url);

    const idM = url.match(/(\d{6,})\/?$/);
    if (!idM) continue;
    const id = 'at-' + idM[1];

    const prijs = item.offers?.price || item.price || 0;
    if (!prijs || prijs < 500 || prijs > 500000) continue;

    const kmRaw = item.mileageFromOdometer?.value ?? item.mileage ?? null;
    const km = kmRaw ? parseInt(String(kmRaw).replace(/[^\d]/g, '')) : null;

    const yearRaw = item.productionDate || item.modelDate || '';
    const yearM2 = String(yearRaw).match(/\b(19|20)\d{2}\b/);
    const jaar = yearM2 ? parseInt(yearM2[0]) : null;

    const imgSrc = (Array.isArray(item.image) ? item.image[0] : item.image) || '';

    // vehicleConfiguration: "Benzine, Handgeschakeld, SUV / Terreinwagen, 113 kW (154 PK)"
    const configParts = String(item.vehicleConfiguration || '').split(',').map(s => s.trim());

    results.push({
      id,
      bron: 'AutoTrack',
      titel: (item.name || '').substring(0, 80),
      prijs: typeof prijs === 'string' ? parseInt(prijs.replace(/[^\d]/g, '')) : prijs,
      jaar,
      km,
      brandstof: item.fuelType || configParts[0] || '',
      carrosserie: item.bodyType || configParts[2] || '',
      transmissie: item.vehicleTransmission || configParts[1] || '',
      kleur: item.color || '',
      locatie: item.offers?.seller?.address?.addressLocality || 'Nederland',
      url,
      imgSrc: typeof imgSrc === 'string' ? imgSrc : '',
      imgs: (Array.isArray(item.image) ? item.image : (item.image ? [item.image] : [])).slice(0, 10).map(u => typeof u === 'string' ? u : '').filter(Boolean),
      bijgewerkt: new Date().toISOString().split('T')[0]
    });
  }
  return results;
}

// ÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂ AUTOSCOUT24 ÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂ
// Gebruikt __NEXT_DATA__ JSON embedded in de pagina

const AS24_URLS = [
  // Algemeen aanbod (gesorteerd op nieuwste)
  'https://www.autoscout24.nl/lst/?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  'https://www.autoscout24.nl/lst/?sort=standard&desc=0&ustate=N%2CU&size=20&page=3',
  // Elektrisch (fuel=E)
  'https://www.autoscout24.nl/lst/?sort=standard&desc=0&ustate=N%2CU&size=20&page=1&fuel=E',
  'https://www.autoscout24.nl/lst/?sort=standard&desc=0&ustate=N%2CU&size=20&page=2&fuel=E',
  'https://www.autoscout24.nl/lst/?sort=standard&desc=0&ustate=N%2CU&size=20&page=3&fuel=E',
  // Hybride (fuel=M = mild hybrid, H = volledig hybride)
  'https://www.autoscout24.nl/lst/?sort=standard&desc=0&ustate=N%2CU&size=20&page=1&fuel=M%2CH',
  'https://www.autoscout24.nl/lst/?sort=standard&desc=0&ustate=N%2CU&size=20&page=2&fuel=M%2CH',

  // Tesla
  'https://www.autoscout24.nl/lst/tesla?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/tesla?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  'https://www.autoscout24.nl/lst/tesla?sort=standard&desc=0&ustate=N%2CU&size=20&page=3',
  'https://www.autoscout24.nl/lst/tesla?sort=standard&desc=0&ustate=N%2CU&size=20&page=4',
  'https://www.autoscout24.nl/lst/tesla?sort=standard&desc=0&ustate=N%2CU&size=20&page=5',
  // Ford Elektrisch
  'https://www.autoscout24.nl/lst/ford?sort=standard&desc=0&ustate=N%2CU&size=20&page=1&fuel=E',
  'https://www.autoscout24.nl/lst/ford?sort=standard&desc=0&ustate=N%2CU&size=20&page=2&fuel=E',
  'https://www.autoscout24.nl/lst/ford?sort=standard&desc=0&ustate=N%2CU&size=20&page=3&fuel=E',

  // Jeep
  'https://www.autoscout24.nl/lst/jeep?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/jeep?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  // Alfa Romeo
  'https://www.autoscout24.nl/lst/alfa-romeo?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/alfa-romeo?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  // Suzuki
  'https://www.autoscout24.nl/lst/suzuki?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/suzuki?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  // Mitsubishi
  'https://www.autoscout24.nl/lst/mitsubishi?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/mitsubishi?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  // Cupra
  'https://www.autoscout24.nl/lst/cupra?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/cupra?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  // MG
  'https://www.autoscout24.nl/lst/mg?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/mg?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  // Polestar
  'https://www.autoscout24.nl/lst/polestar?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/polestar?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  // Jaguar
  'https://www.autoscout24.nl/lst/jaguar?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/jaguar?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  // Subaru
  'https://www.autoscout24.nl/lst/subaru?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/subaru?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  // Lexus
  'https://www.autoscout24.nl/lst/lexus?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/lexus?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  // BYD
  'https://www.autoscout24.nl/lst/byd?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/byd?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  // Smart
  'https://www.autoscout24.nl/lst/smart?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/smart?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  // DS
  'https://www.autoscout24.nl/lst/ds?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/ds?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',

  // Nieuw (2 sep, sessie-analyse "waarom stokt het totaal aanbod"): de
  // grootste merken in Nederland hadden hier tot nu toe geen eigen pad,
  // dus leunden volledig op de 3 algemene pagina's hierboven (60 items).
  // Zelfde bescheiden diepte (2 pagina's) als de bestaande merk-paden --
  // bewuste startdiepte, later gericht dieper op basis van scrape-
  // report.json-yield per merk.
  'https://www.autoscout24.nl/lst/volkswagen?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/volkswagen?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  'https://www.autoscout24.nl/lst/bmw?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/bmw?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  'https://www.autoscout24.nl/lst/toyota?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/toyota?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  'https://www.autoscout24.nl/lst/audi?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/audi?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  'https://www.autoscout24.nl/lst/peugeot?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/peugeot?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  'https://www.autoscout24.nl/lst/renault?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/renault?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  'https://www.autoscout24.nl/lst/hyundai?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/hyundai?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  'https://www.autoscout24.nl/lst/kia?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/kia?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  'https://www.autoscout24.nl/lst/volvo?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/volvo?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  'https://www.autoscout24.nl/lst/skoda?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/skoda?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  'https://www.autoscout24.nl/lst/mercedes-benz?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/mercedes-benz?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  'https://www.autoscout24.nl/lst/seat?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/seat?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  'https://www.autoscout24.nl/lst/opel?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/opel?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  'https://www.autoscout24.nl/lst/fiat?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/fiat?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  'https://www.autoscout24.nl/lst/honda?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/honda?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  'https://www.autoscout24.nl/lst/mazda?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/mazda?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  'https://www.autoscout24.nl/lst/nissan?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/nissan?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  'https://www.autoscout24.nl/lst/dacia?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/dacia?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  'https://www.autoscout24.nl/lst/mini?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/mini?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  'https://www.autoscout24.nl/lst/land-rover?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/land-rover?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  'https://www.autoscout24.nl/lst/porsche?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/porsche?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  // Algemeen Ford -- de bestaande /lst/ford-regel hierboven filtert al op
  // fuel=E (alleen elektrisch), dekt de rest van het merk niet.
  'https://www.autoscout24.nl/lst/ford?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/ford?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  // Dec 2026: merken zonder eigen pad (aantallen AS24 NL op 6 dec tussen haakjes).
  // citroen (7.139)
  'https://www.autoscout24.nl/lst/citroen?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/citroen?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  // xpeng (46)
  'https://www.autoscout24.nl/lst/xpeng?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/xpeng?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  // zeekr (131)
  'https://www.autoscout24.nl/lst/zeekr?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/zeekr?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  // lynk-and-co (?)
  'https://www.autoscout24.nl/lst/lynk-and-co?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/lynk-and-co?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  // leapmotor (627)
  'https://www.autoscout24.nl/lst/leapmotor?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/leapmotor?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  // nio (15)
  'https://www.autoscout24.nl/lst/nio?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  // omoda (180)
  'https://www.autoscout24.nl/lst/omoda?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/omoda?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  // jaecoo (245)
  'https://www.autoscout24.nl/lst/jaecoo?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
  'https://www.autoscout24.nl/lst/jaecoo?sort=standard&desc=0&ustate=N%2CU&size=20&page=2',
  // genesis (28)
  'https://www.autoscout24.nl/lst/genesis?sort=standard&desc=0&ustate=N%2CU&size=20&page=1',
];

async function scrapeAutoScout24() {
  const all = [];
  const gezien = new Set();

  for (let i = 0; i < AS24_URLS.length; i++) {
    const url = AS24_URLS[i];
    const label = `AS24 p${i + 1}`;
    try {
      const resp = await fetchWithRetry(url, { headers: HEADERS_AS24 });
      console.log(` ${label}: HTTP ${resp.status}`);
      if (!resp.ok) continue;
      const html = await resp.text();
      const found = parseerAutoScout24(html, gezien, label);
      all.push(...found);
      console.log(` ${label}: ${found.length} nieuw ÃÂÃÂ¢ÃÂÃÂÃÂÃÂ totaal AS24 ${all.length}`);
    } catch (e) {
      console.log(` ${label}: fout - ${e.message}`);
    }
    if (i < AS24_URLS.length - 1) await sleep(7000);
  }
  return all;
}

function parseerAutoScout24(html, gezien, label) {
  // Probeer __NEXT_DATA__ (Next.js app)
  const nextMatch = html.match(/<script id="__NEXT_DATA__" type="application\/json">([^<]+)<\/script>/);
  if (!nextMatch) {
    // Fallback: probeer window.__INITIAL_STATE__
    console.log(` ${label}: geen __NEXT_DATA__ gevonden`);
    return [];
  }

  let data;
  try {
    data = JSON.parse(nextMatch[1]);
  } catch (e) {
    console.log(` ${label}: JSON parse fout - ${e.message}`);
    return [];
  }

  // Navigeer naar listings ÃÂÃÂ¢ÃÂÃÂÃÂÃÂ AutoScout24 wisselt soms van structuur
  const pp = data?.props?.pageProps;
  const listings =
    pp?.listings ||
    pp?.searchResult?.listings ||
    pp?.initialState?.list?.items ||
    pp?.listingSearchResult?.listings ||
    [];

  if (!listings.length) {
    console.log(` ${label}: geen listings in __NEXT_DATA__ (keys: ${Object.keys(pp || {}).join(', ')})`);
    return [];
  }

  console.log(` ${label}: ${listings.length} listings in __NEXT_DATA__`);

  const BRANDSTOF_MAP = {
    'E': 'Elektrisch', 'B': 'Benzine', 'D': 'Diesel',
    'M': 'Hybride', 'H': 'Hybride', 'L': 'LPG', 'C': 'CNG',
  };

  const results = [];  for (const item of listings) {
    const id = 'as24-' + (item.id || item.guid || '');
    if (!id || id === 'as24-' || gezien.has(id)) continue;
    gezien.add(id);

    // Prijs kan op meerdere plekken staan
    const prijs = Math.round(item.price?.priceRaw || 0);
    if (!prijs || prijs < 500 || prijs > 500000) continue;

    const relUrl = item.url || item.detailPageUrl || '';
    const url = relUrl.startsWith('http') ? relUrl : 'https://www.autoscout24.nl' + relUrl;

    const fuelKey = item.vehicle?.fuel?.key || item.vehicle?.fuel || item.fuelCategory?.key || item.fuel?.key || '';
    const brandstof = BRANDSTOF_MAP[fuelKey] || (typeof fuelKey === 'string' ? fuelKey : '') || '';

    // Afbeelding
    const imgs = item.images || item.pictures || [];
    const imgRaw = imgs[0]?.url || imgs[0]?.src || imgs[0] || '';
    const imgSrc = typeof imgRaw === 'string' ? imgRaw : '';

    results.push({
      id,
      bron: 'AutoScout24',
      titel: (() => {
        const sv = v => typeof v === 'string' ? v : (v?.label || v?.value || v?.key || v?.name || '');
        const mk = sv(item.vehicle?.make) || sv(item.make) || '';
        const mo = sv(item.vehicle?.model) || sv(item.model) || '';
        const va = sv(item.vehicle?.variant) || sv(item.vehicle?.version) || sv(item.version) || '';
        if (mk) return `${mk} ${mo} ${va}`.trim().substring(0, 80);
        // Fallback: from URL slug
        const slug = (item.url || '').replace(/.*\/aanbod\//, '').split('cat_')[0].replace(/-+$/, '');
        return slug.split('-').slice(0, 3).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ').trim().substring(0, 80);
      })(),
      prijs: typeof prijs === 'string' ? parseInt(prijs.replace(/[^\d]/g, '')) : Math.round(prijs),
      // tracking.firstRegistration ("MM-JJJJ", bijv. "06-2006") is sinds een
      // site-wijziging de enige plek waar dit nog staat -- de oudere
      // kandidaten hierboven (firstRegistrationYear/registrationYear/
      // firstRegistration) leverden bij een live check (dec '26) voor GEEN
      // enkele advertentie nog een waarde op, waardoor elke AutoScout24-
      // advertentie stil zonder bouwjaar (en dus zonder regressie-gebaseerde
      // dealscore-component die bouwjaar nodig heeft) terechtkwam. Oudere
      // kandidaten laten staan als AutoScout24 ooit weer wisselt van structuur.
      jaar: item.firstRegistrationYear || item.vehicle?.firstRegistrationYear || item.registrationYear || (item.firstRegistration ? parseInt(String(item.firstRegistration).slice(0,4)) : null) || (item.tracking?.firstRegistration ? parseInt(String(item.tracking.firstRegistration).slice(-4)) : null) || null,
      km: (() => { const v = item.vehicle?.mileageInKm ?? item.mileageInKm ?? item.mileage; if (v == null) return null; return typeof v === 'number' ? Math.round(v) : parseInt(String(v).replace(/[^0-9]/g,'')); })(),
      brandstof,
      carrosserie: item.vehicle?.bodyType?.key || item.vehicle?.bodyType || item.bodyType?.key || item.bodyType || '',
      transmissie: item.vehicle?.transmission?.key || item.vehicle?.transmission || item.gear?.key || item.transmission?.key || '',
      kleur: item.color?.key || item.color || '',
      locatie: (() => { const c = item.location?.city || item.seller?.address?.city || ''; return c ? c.split(' ').map(w=>w.charAt(0).toUpperCase()+w.slice(1).toLowerCase()).join(' ') : 'Nederland'; })(),
      url,
      imgSrc,
      imgs: (item.images || item.pictures || []).slice(0, 10).map(img => { const r = img?.url || img?.src || img || ''; return typeof r === 'string' ? r : ''; }).filter(Boolean),
      bijgewerkt: new Date().toISOString().split('T')[0]
    });
  }
  return results;
}

// ÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂ AUTOTRADER ÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂ
// autotrader.nl ÃÂÃÂ¢ÃÂÃÂÃÂÃÂ JSON-LD schema.org + __NEXT_DATA__ fallback

const ATR_URLS = [
  // Algemeen aanbod
  'https://www.autotrader.nl/auto',
  'https://www.autotrader.nl/auto?page=2',
  'https://www.autotrader.nl/auto?page=3',
  // Elektrisch
  'https://www.autotrader.nl/auto?fuel=E',
  'https://www.autotrader.nl/auto?fuel=E&page=2',
  // Hybride (fuel 2 = Elektro/Benzine, 3 = Elektro/Diesel)
  'https://www.autotrader.nl/auto?fuel=2%2C3',
  'https://www.autotrader.nl/auto?fuel=2%2C3&page=2',

  // Was: 3x een merk-filter-probe (?make=/?brand=/?merk=volkswagen) om te
  // ontdekken of AutoTrader een leesbare merk-query ondersteunt (anders dan
  // Marktplaats/Gaspedaal/AutoScout24/AutoTrack, die dat wel hebben).
  // Afgesloten (wekelijkse healthcheck, 16 nov): de merkverdeling-diagnose
  // in parseerAutoTrader() bevestigde over meerdere runs dat alle drie
  // gewoon de ongefilterde algemene lijst teruggeven (mix van merken i.p.v.
  // uitsluitend Volkswagen) -- AutoTrader negeert deze parameternamen
  // stilzwijgend. Geen leesbare merk-query gevonden; die 3 sloten leverden
  // dus vrijwel alleen duplicaten van p1-3 op (gemiddeld 0-1 nieuw) i.p.v.
  // echte extra dekking, en droegen zo bij aan de aanhoudende daling van het
  // AutoTrader-totaal. Vervangen door 3 verdere algemene pagina's: p1-3
  // leverden elk nog 19-20 NIEUWE advertenties op (geen tekenen van
  // uitputting), dus p4-6 breiden de effectieve dekking echt uit i.p.v. de
  // bestaande p1-3 te herhalen zoals bij de probe-URL's.
  'https://www.autotrader.nl/auto?page=4',
  'https://www.autotrader.nl/auto?page=5',
  'https://www.autotrader.nl/auto?page=6',
];

async function scrapeAutoTrader() {
  const all = [];
  const gezien = new Set();

  for (let i = 0; i < ATR_URLS.length; i++) {
    const url = ATR_URLS[i];
    const label = `ATR p${i + 1}`;
    try {
      const resp = await fetchWithRetry(url, { headers: HEADERS_ATR });
      console.log(` ${label}: HTTP ${resp.status}`);
      if (!resp.ok) continue;
      const html = await resp.text();
      const found = parseerAutoTrader(html, gezien, label);
      all.push(...found);
      console.log(` ${label}: ${found.length} nieuw ÃÂÃÂ¢ÃÂÃÂÃÂÃÂ totaal ATR ${all.length}`);
    } catch (e) {
      console.log(` ${label}: fout - ${e.message}`);
    }
    if (i < ATR_URLS.length - 1) await sleep(6000);
  }

  return all;
}

function titleCaseLocatie(s) {
  if (!s) return '';
  return String(s).toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (m, sep, c) => sep + c.toUpperCase());
}

function parseerAutoTrader(html, gezien, label) {
  const results = [];

  // AutoTrader.nl draait tegenwoordig op het AutoScout24-platform; de listings
  // zitten in __NEXT_DATA__.props.pageProps.listings
  const nextMatch = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  if (!nextMatch) {
    console.log(` ${label}: geen __NEXT_DATA__ gevonden (${html.length} chars HTML)`);
    return results;
  }

  let listings = [];
  try {
    const data = JSON.parse(nextMatch[1]);
    listings = data?.props?.pageProps?.listings || [];
    console.log(` ${label}: ${listings.length} items via __NEXT_DATA__`);
  } catch (e) {
    console.log(` ${label}: __NEXT_DATA__ parse fout - ${e.message}`);
    return results;
  }

  for (const item of listings) {
    const crossRefId = item.crossReferenceId || item.identifier?.crossReferenceId || item.id;
    if (!crossRefId) continue;
    const id = 'atr-' + crossRefId;
    if (gezien.has(id)) continue;
    gezien.add(id);

    const prijs = item.price?.priceRaw || 0;
    if (!prijs || prijs < 500 || prijs > 500000) continue;

    const relUrl = item.url || '';
    if (!relUrl) continue;
    const url = relUrl.startsWith('http') ? relUrl : 'https://www.autotrader.nl' + relUrl;

    const vehicle = item.vehicle || {};
    const kmRaw = item.tracking?.mileage ?? vehicle.mileageInKm ?? null;
    const km = kmRaw ? parseInt(String(kmRaw).replace(/[^\d]/g, '')) : null;

    const yearM = String(item.tracking?.firstRegistration || '').match(/\b(19|20)\d{2}\b/);
    const jaar = yearM ? parseInt(yearM[0]) : null;

    const imgs = Array.isArray(item.images) ? item.images.filter(u => typeof u === 'string') : [];

    results.push({
      id,
      bron: 'AutoTrader',
      titel: `${vehicle.make || ''} ${vehicle.model || ''} ${vehicle.variant || ''}`.trim().substring(0, 80),
      prijs,
      jaar,
      km,
      brandstof: vehicle.fuel || '',
      carrosserie: vehicle.variant || '',
      transmissie: vehicle.transmission || '',
      kleur: '',
      locatie: titleCaseLocatie(item.location?.city) || 'Nederland',
      url,
      imgSrc: imgs[0] || '',
      imgs: imgs.slice(0, 10),
      bijgewerkt: new Date().toISOString().split('T')[0]
    });
  }

  if (results.length === 0) {
    console.log(` ${label}: geen data gevonden (${html.length} chars HTML)`);
  }

  return results;
}

// ÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂ MAIN ÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂ


// ââ GASPEDAAL IMAGE DOWNLOADER âââââââââââââââââââââââââââââââââââââââââââââ
async function downloadGaspedaalImages(listings) {
  const path = require('path');
  const imgDir = path.join(process.cwd(), 'data', 'images');
  if (!fs.existsSync(imgDir)) fs.mkdirSync(imgDir, { recursive: true });
  const IMG_HEADERS = {
    'Referer': 'https://www.gaspedaal.nl/',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Accept': 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
    'Accept-Language': 'nl-NL,nl;q=0.9'
  };
  const currentIds = new Set(listings.map(l => l.id));
  try {
    for (const f of fs.readdirSync(imgDir)) {
      if (!currentIds.has(f.replace('.jpg',''))) try { fs.unlinkSync(path.join(imgDir,f)); } catch(e) {}
    }
  } catch(e) {}
  let downloaded=0, skipped=0, failed=0;
  const MAX_NEW = 300;
  for (const listing of listings) {
    const rawSrc = listing.imgSrc || '';
    if (!rawSrc.includes('cdn.gaspedaal.nl')) continue;
    const localFile = path.join(imgDir, listing.id + '.jpg');
    if (fs.existsSync(localFile)) { listing.imgSrc = '/data/images/' + listing.id + '.jpg'; skipped++; continue; }
    if (downloaded >= MAX_NEW) continue;
    try {
      const cleanSrc = rawSrc.startsWith('//') ? 'https:' + rawSrc.split('?')[0] : rawSrc.split('?')[0];
      const resp = await fetch(cleanSrc, { headers: IMG_HEADERS });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const buf = await resp.arrayBuffer();
      if (buf.byteLength < 1000) throw new Error('too small');
      fs.writeFileSync(localFile, Buffer.from(buf));
      listing.imgSrc = '/data/images/' + listing.id + '.jpg';
      downloaded++;
      await sleep(400);
    } catch(e) { failed++; }
  }
  console.log('  Afbeeldingen: ' + downloaded + ' nieuw, ' + skipped + ' al aanwezig, ' + failed + ' mislukt');
}

async function main() {
  console.log('ÃÂÃÂ°ÃÂÃÂÃÂÃÂÃÂÃÂ Scraper gestart:', new Date().toISOString());

  console.log('\nÃÂÃÂ°ÃÂÃÂÃÂÃÂÃÂÃÂ¦ Marktplaats (algemeen + EV)...');
  const mpListings = await scrapeMarktplaats();
  console.log(`ÃÂÃÂ¢ÃÂÃÂÃÂÃÂ Marktplaats: ${mpListings.length} listings`);

  console.log('\nÃÂÃÂ¢ÃÂÃÂÃÂÃÂ½ Gaspedaal (algemeen + elektrisch)...');
  const gpListings = await scrapeGaspedaal();
  console.log(`ÃÂÃÂ¢ÃÂÃÂÃÂÃÂ Gaspedaal: ${gpListings.length} listings`);


  console.log('\nÃÂÃÂ°ÃÂÃÂÃÂÃÂÃÂÃÂ·ÃÂÃÂ¯ÃÂÃÂ¸ÃÂÃÂ viaBOVAG (algemeen + elektrisch)...');
  const vbListings = await scrapeViaBovag();
  console.log(`ÃÂÃÂ¢ÃÂÃÂÃÂÃÂ viaBOVAG: ${vbListings.length} listings`);

  console.log('\nÃÂÃÂ¢ÃÂÃÂÃÂÃÂ¡ AutoTrack (algemeen + hybride + elektrisch)...');
  const atListings = await scrapeAutoTrack();
  console.log(`ÃÂÃÂ¢ÃÂÃÂÃÂÃÂ AutoTrack: ${atListings.length} listings`);

  console.log('\nÃÂÃÂ°ÃÂÃÂÃÂÃÂÃÂÃÂ AutoScout24 (algemeen + EV + hybride)...');
  const as24Listings = await scrapeAutoScout24();
  console.log(`ÃÂÃÂ¢ÃÂÃÂÃÂÃÂ AutoScout24: ${as24Listings.length} listings`);

  console.log('\nÃÂÃÂ°ÃÂÃÂÃÂÃÂÃÂÃÂ AutoTrader (algemeen + EV + hybride)...');
  const atrListings = await scrapeAutoTrader();
  console.log(`ÃÂÃÂ¢ÃÂÃÂÃÂÃÂ AutoTrader: ${atrListings.length} listings`);

  const nieuw = [...mpListings, ...gpListings, ...vbListings, ...atListings, ...as24Listings, ...atrListings];
  console.log(`\nÃÂÃÂ°ÃÂÃÂÃÂÃÂÃÂÃÂ Vandaag gescrapt: ${nieuw.length} listings`);

  // ÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂ Bestaande listings inladen en samenvoegen ÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂÃÂÃÂ¢ÃÂÃÂÃÂÃÂ
  const outPath = path.join(process.cwd(), 'data', 'listings.json');
  const byId = {};

  try {
    const bestaand = JSON.parse(fs.readFileSync(outPath, 'utf8'));
    for (const l of (bestaand.listings || [])) byId[l.id] = l;
    console.log(`ÃÂÃÂ°ÃÂÃÂÃÂÃÂÃÂÃÂ Bestaand: ${Object.keys(byId).length} listings geladen`);
  } catch (e) {
    console.log(`ÃÂÃÂ°ÃÂÃÂÃÂÃÂÃÂÃÂ Geen bestaand bestand, begin vers`);
  }

  for (const l of nieuw) {
      const prev = byId[l.id];
      if (prev && prev.prijs != null && l.prijs != null && prev.prijs !== l.prijs) {
        const hist = prev.prijsHistorie ? [...prev.prijsHistorie] : [];
        hist.push({ datum: prev.bijgewerkt || new Date().toISOString().slice(0,10), prijs: prev.prijs });
        l.prijsHistorie = hist.slice(-5);
        console.log(` ÃÂ°ÃÂÃÂÃÂ° Prijswijziging ${l.id}: ÃÂ¢ÃÂÃÂ¬${prev.prijs} ÃÂ¢ÃÂÃÂ ÃÂ¢ÃÂÃÂ¬${l.prijs}`);
      } else if (prev && prev.prijsHistorie) {
        l.prijsHistorie = prev.prijsHistorie;
      }
      // "Dagen online"-badge (index.html, sinds #84) leest a.eersteGezien --
      // maar die datum werd nergens gezet, dus de badge rendert nooit (altijd
      // undefined). Zelfde carry-over-patroon als prijsHistorie hierboven:
      // eenmaal gezet blijft de datum staan zolang de advertentie in de
      // dataset blijft; pas bij een écht nieuwe advertentie (of de eerste run
      // na deze fix, wanneer bestaande listings deze datum nog niet hebben)
      // telt vandaag als eerste keer gezien.
      l.eersteGezien = (prev && prev.eersteGezien) ? prev.eersteGezien : new Date().toISOString().slice(0,10);
      byId[l.id] = l;
    }

  // Advertenties die niet meer teruggevonden worden (verkocht/verwijderd op
  // de bron) blijven nog een paar dagen staan i.p.v. meteen te verdwijnen --
  // dat geeft speling voor een incidentele hapering van 1 bron zonder dat
  // die auto's meteen uit de dataset vallen. Was voorheen 30 dagen: met 3
  // scrapes/dag bleef een verkochte auto dan een hele maand aanklikbaar op
  // Carkijker terwijl de advertentie op de bron allang weg was. check-
  // scrape-health.js vangt een échte bron-storing al apart af (faalt de run
  // bij een drop van >50% t.o.v. de vorige run), dus deze cutoff hoeft dat
  // niet ook nog te doen.
  //
  // 2 dagen (eerste versie van deze fix) bleek te krap: MP_API_BASE +
  // de ~15 merk-specifieke MP_*_OFFSETS-zoekopdrachten (verderop in dit
  // bestand) leveren samen maar ~1.500-2.500 unieke Marktplaats-advertenties
  // per run, want Marktplaats' eigen zoek-API staakt na ~1.000 resultaten
  // per query. Met een lang venster (30 dagen = 90 runs) krijgt vrijwel elke
  // nog-actieve advertentie op een gegeven moment de kans om in die
  // gelimiteerde resultatenset voor te komen -- met een kort venster (2
  // dagen = 6 runs) veel minder, waardoor nog gewoon te koop staande auto's
  // die toevallig niet in de laatste paar runs bovenaan stonden ook wegvielen,
  // niet alleen écht verlopen advertenties. 7 dagen (21 runs) is een
  // tussenweg: ruim meer herkansingen om opnieuw gevonden te worden, terwijl
  // een advertentie die een volle week niet meer opduikt met vrij hoge
  // zekerheid daadwerkelijk weg is.
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 7);
  const cutoffStr = cutoff.toISOString().split('T')[0];
  let listings = Object.values(byId)
    .filter(l => l.bijgewerkt >= cutoffStr)
    .filter(l => !(l.bron === 'AutoScout24' && !l.titel && !l.prijs));
  // Normaliseer km/prijs naar getallen ÃÂ¢ÃÂÃÂÃÂÃÂ oude gemergde listings kunnen nog strings
  // bevatten van een eerdere (inmiddels gefixte) parser-bug
  listings.forEach(function(l) {
    if (typeof l.km === 'string') l.km = parseInt(l.km.replace(/[^0-9]/g, '')) || null;
    if (typeof l.prijs === 'string') l.prijs = parseInt(l.prijs.replace(/[^0-9]/g, '')) || null;
  });
  // Merk-extractie: vul l.merk voor alle listings (nodig voor dedup + merkenfilter)
  const _MERKEN = ["Alfa Romeo","Aston Martin","Land Rover","Mercedes-Benz","Rolls-Royce","Lynk & Co","Abarth","Citroën","Polestar","Porsche","Renault","Hyundai","Peugeot","Volkswagen","Mitsubishi","Chevrolet","Chrysler","Genesis","Lamborghini","Maserati","Ferrari","Infiniti","Leapmotor","Subaru","Toyota","Nissan","Jaguar","Lexus","Suzuki","Skoda","Škoda","Dacia","Cupra","Tesla","Honda","Mazda","Volvo","Dodge","Maxus","Seat","Ford","Opel","Jeep","Fiat","Kia","BMW","Audi","MINI","Smart","Saab","Iveco","Voyah","Daihatsu","BYD","MG","DS","VW","Mercedes","Lynk","Isuzu","Lancia","Bentley","Bugatti","McLaren","Lotus","Lada","Ssangyong","Zeekr","Xpeng","NIO","Ora","Aiways","Citroen","Range Rover","Landrover","Omoda","Jaecoo","KGM"];
  // Merkaliassen: verschillende titelvormen voor hetzelfde merk die anders als
  // aparte merken in de merkenlijst/filter zouden opduiken (bv. "Mercedes" naast
  // "Mercedes-Benz"). Canonieke vorm rechts, herkende titelvorm(en) links.
  const _MERK_ALIAS = { "Mercedes": "Mercedes-Benz", "Lynk": "Lynk & Co", "Škoda": "Skoda", "VW": "Volkswagen", "Citroen": "Citroën", "Range Rover": "Land Rover", "Landrover": "Land Rover" };
  listings.forEach(function(l) {
    const _titel = (l.titel || '').trim().toLowerCase();
    for (const _m of _MERKEN) {
      const _ml = _m.toLowerCase();
      if (_titel === _ml || _titel.startsWith(_ml + ' ') || _titel.startsWith(_ml + '-')) {
        l.merk = _MERK_ALIAS[_m] || _m;
        return;
      }
    }
    // Geen bekend merk herkend in de titel: niet meer gokken op het eerste woord
    // (dat leverde troep op als merk, bv. "Betrouwbare", "Mooie" bij
    // particuliere advertentietitels die niet met het merk beginnen).
    // Bestaande, niet-canonieke merkwaarden van eerdere runs worden hier ook
    // teruggezet naar 'overig' zodat oude vervuiling zichzelf herstelt; bestaande
    // aliaswaarden (bv. "VW" van vóór deze fix) worden gecanonicaliseerd.
    if (l.merk && _MERK_ALIAS[l.merk]) { l.merk = _MERK_ALIAS[l.merk]; return; }
    if (!l.merk || !_MERKEN.includes(l.merk)) l.merk = 'overig';
  });
  // Model-extractie: vul l.model voor listings met een herkend merk
  // (nodig voor een betrouwbare dedup-sleutel en schone modelpagina's)
  const _MODELLEN = {"Volkswagen":["Golf","Polo","Passat","Tiguan","T-Roc","ID.4","ID.3","ID.5","T-Cross","Caddy","Transporter","Up"],"BMW":["1-serie","2-serie","3-serie","4-serie","5-serie","7-serie","X1","X3","X5","iX3","i4","i3","iX1","Z3","Z4"],"Toyota":["Corolla","Yaris","RAV4","Prius","Aygo","C-HR","bZ4X"],"Ford":["Focus","Fiesta","Puma","Kuga","Mustang Mach-E","Explorer","Mondeo","Ranger","Transit"],"Audi":["A1","A3","A4","A5","A6","Q3","Q5","Q7","e-tron","Q4 e-tron"],"Peugeot":["208","308","3008","2008","508","e-208","e-2008","107","108","5008","Expert","Boxer","207","206","RCZ","Partner"],"Renault":["Clio","Megane","Captur","Zoe","Scenic","Twingo","Arkana","Trafic","Master","Kadjar"],"Hyundai":["i10","i20","i30","Tucson","Kona","IONIQ 5","IONIQ 6","Santa Fe"],"Kia":["Picanto","Stonic","Ceed","Sportage","Niro","EV6","Sorento","EV9"],"Tesla":["Model 3","Model S","Model Y","Model X"],"Volvo":["V40","V60","V90","XC40","XC60","XC90","S60","C40"],"Skoda":["Fabia","Octavia","Superb","Kodiaq","Karoq","Scala","Enyaq"],"Mercedes-Benz":["A-Klasse","B-Klasse","C-Klasse","E-Klasse","GLA","GLB","GLC","GLE","EQA","EQC","S-Klasse","V-Klasse","CLA-Klasse","Sprinter","Vito","Citan","GLS","G-Klasse","CLS"],"Seat":["Ibiza","Leon","Arona","Ateca","Tarraco"],"Opel":["Corsa","Astra","Mokka","Grandland","Insignia","Corsa-e","Crossland X","Karl","Vivaro","Combo","Meriva","Frontera","Agila","Zafira","Adam"],"Fiat":["500","500e","Panda","Tipo","500X","Punto","500C","Scudo","Talento","600","Doblo","Sedici"],"Honda":["Civic","Jazz","HR-V","CR-V"],"Mazda":["2","3","6","CX-3","CX-5","CX-30","MX-30"],"Nissan":["Micra","Qashqai","Juke","Leaf","Ariya","X-Trail"],"Citroën":["C1","C3","C3 Aircross","C4","C5 Aircross","e-C4","DS3","DS4","DS5","Berlingo","Jumpy","Jumper"],"Dacia":["Sandero","Duster","Logan","Spring","Jogger"],"Mini":["Cooper","Clubman","Countryman","Electric"],"Land Rover":["Discovery","Discovery Sport","Range Rover","Defender"],"Porsche":["Cayenne","Macan","Panamera","911","Taycan","Boxster"],"Jeep":["Renegade","Compass","Cherokee","Grand Cherokee","Wrangler","Avenger"],"Alfa Romeo":["Giulia","Stelvio","Tonale","Giulietta","Mito","Spider","147","Junior","159","GT","Brera"],"Suzuki":["Swift","Vitara","S-Cross","Jimny","Ignis","Alto","Celerio","Wagon R+","SX4","Splash","Baleno","Swace","Across","SX4 S-Cross"],"Mitsubishi":["ASX","Outlander","Eclipse Cross","Space Star","Colt","Grandis","Lancer","Pajero"],"Cupra":["Born","Formentor","Ateca","Leon"],"MG":["ZS","HS","MG4","MG5","MG3","EHS","TF","MGF","MGS5","MGS6","Marvel R","TD","MGB"],"Polestar":["Polestar 2","Polestar 3","Polestar 4"],"Jaguar":["E-Pace","F-Pace","I-Pace","XE","XF","F-Type","S-Type","E-Type","X-Type","XJ","XK","XKR","XK8"],"Subaru":["Forester","Outback","XV","Impreza"],"Lexus":["UX","NX","RX","IS","ES","CT"],"BYD":["Atto 3","Han","Tang","Seal","Dolphin"],"Smart":["#1","#3","fortwo","ForFour","#5","Roadster"],"DS":["DS3","DS4","DS7","DS9","DS5","DS8"],"Zeekr":["001","007","7X","X"],"Xpeng":["G6","G9","G9L","P7","P7+","X9","G3","P5"],"NIO":["ES6","ES8","ET7","EL6","ET5"],"Leapmotor":["C10","T03"],"Ora":["Funky Cat","Good Cat"],"Aiways":["U5","U6"],"Omoda":["5","E5","9"],"Jaecoo":["7","5","8"],"Lynk & Co":["01","02","08"],"Genesis":["GV60","GV70","GV80","G70","G80"],"KGM":["Tivoli","Korando","Torres","Rexton"]};
  // Merkaliassen die _MERKEN los herkent maar dezelfde modellenlijst delen
  _MODELLEN["VW"] = _MODELLEN["Volkswagen"];
  _MODELLEN["Mercedes"] = _MODELLEN["Mercedes-Benz"];
  _MODELLEN["MINI"] = _MODELLEN["Mini"];
  _MODELLEN["Škoda"] = _MODELLEN["Skoda"];
  // Langste (specifiekste) modelnaam eerst proberen, anders matcht bv. het
  // bare cijfer "3" (Mazda) al binnen "CX-3" voordat dat model aan bod komt.
  for (const _merkKey of Object.keys(_MODELLEN)) {
    _MODELLEN[_merkKey] = _MODELLEN[_merkKey].slice().sort((a, b) => b.length - a.length);
  }

  function _escapeRegex(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  // Accenten weghalen (e.g. é/ë/ò -> e/e/o) -- titels schrijven "Mégane"/"Scénic"
  // vaak mét accent, de modellijst bewust zonder (en vice versa); zonder
  // normalisatie matcht dat nooit. NFD ontleedt het accentteken los van de
  // letter, zodat de combining-mark er daarna uitgefilterd kan worden.
  function _normDiacritics(s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  // Bouwt een regex-patroon dat spaties, streepjes én "kale" overgangen tussen
  // een letter en een cijfer als onderling verwisselbaar behandelt -- titels
  // schrijven hetzelfde model door elkaar als "MG3", "MG 3" of "MG-3", en
  // "3-serie" (modellijst) moet ook matchen op "3 serie" of "3serie" in de
  // titel. Zonder dit faalde bv. vrijwel elke "DS 3"-titel (spatie) tegen de
  // modelwaarde "DS3" (geen spatie) -- goed voor bijna alle DS-advertenties.
  function _flexModelPattern(mLower) {
    var s = mLower
      .replace(/([a-z])(\d)/g, '$1 $2')
      .replace(/(\d)([a-z])/g, '$1 $2')
      .replace(/[\s-]+/g, ' ')
      .trim();
    return _escapeRegex(s).replace(/ /g, '[\\s-]?');
  }
  // Sommige modelnamen zijn bij een merk zo generiek dat ze bijna elk model van
  // dat merk als trimprefix vóóraan in de titel dragen (bv. "MINI Cooper
  // Clubman", "MINI Cooper Countryman" -- "Cooper" staat er bijna altijd,
  // eerder dan het eigenlijke, specifiekere model). Bij gelijke-positie-wint-
  // langste-string is dat geen probleem, maar "Cooper" staat hier juist wél
  // eerder in de titel dan "Clubman"/"Countryman" -- dus zonder uitzondering
  // zou "Cooper" onterecht winnen. Zulke namen worden pas als laatste redmiddel
  // geprobeerd, alleen als niets specifieks matcht.
  const _MODEL_FALLBACK = { "Mini": "Cooper", "MINI": "Cooper" };
  function _vindModelMatch(_titelLower, _m) {
    const _mLower = _normDiacritics(_m.toLowerCase());
    // Puur numerieke modelnamen (Mazda "2"/"3"/"6") mogen niet grenzen aan een
    // punt, anders matcht "2" op de "2.0" in een motorinhoud-aanduiding.
    const _boundary = /^\d+$/.test(_mLower) ? '[^a-z0-9.]' : '[^a-z0-9]';
    const _re = new RegExp('(^|' + _boundary + ')(' + _flexModelPattern(_mLower) + ')(' + _boundary + '|$)');
    const _match = _titelLower.match(_re);
    return _match ? { idx: _match.index + _match[1].length, len: _mLower.length } : null;
  }
  listings.forEach(function(l) {
    if (!l.merk || l.merk === 'overig') return;
    const _models = _MODELLEN[l.merk];
    if (!_models) return;
    const _titelLower = _normDiacritics((l.titel || '').toLowerCase());
    const _fallback = _MODEL_FALLBACK[l.merk];
    // Niet zomaar de eerste treffer in (lengte-gesorteerde) lijstvolgorde nemen,
    // maar over alle modellen heen degene kiezen die het vroegst in de titel
    // voorkomt (dus dichtst bij de merknaam, waar het model normaliter staat) --
    // bij gelijke positie wint de langere/specifiekere match. Dat voorkomt dat
    // een uitvoeringsnaam die toevallig ook een modelnaam is (bv. "Junior" als
    // trim van de Alfa Romeo MiTo) het echte, eerder genoemde model ("MiTo")
    // verdringt puur omdat "Junior" een langere string is.
    let _beste = null, _besteIdx = Infinity, _besteLen = -1;
    for (const _m of _models) {
      if (_m === _fallback) continue;
      const _hit = _vindModelMatch(_titelLower, _m);
      if (!_hit) continue;
      if (_hit.idx < _besteIdx || (_hit.idx === _besteIdx && _hit.len > _besteLen)) {
        _beste = _m; _besteIdx = _hit.idx; _besteLen = _hit.len;
      }
    }
    if (!_beste && _fallback && _vindModelMatch(_titelLower, _fallback)) {
      _beste = _fallback;
    }
    if (_beste) l.model = _beste;
  });
  // Deduplicatie: verwijder zelfde auto van meerdere platforms
  const _dedupMap = {};
  const _dedupList = [];
  // Per-bron telling van wat hier sneuvelt -- opgezet n.a.v. een opvallende
  // Gaspedaal-daling (9.692 -> 7.612, sep '26) die samenviel met de
  // Marktplaats-diepte-1.000-escalatie (#117). Vermoeden: Marktplaats staat
  // eerst in `listings` (zie ...mpListings hierboven) en wint dus elke
  // gelijkspel-score, dus met 4x zoveel Marktplaats-kandidaten botst een
  // Gaspedaal-advertentie nu vaker op dezelfde (merk/model/bouwjaar/km-bucket/
  // prijs-bucket) sleutel en sneuvelt als "duplicaat" -- ook wanneer het
  // eigenlijk gewoon een andere auto is. Dit logt alleen (nog geen
  // gedragswijziging) zodat we na een paar scrape-runs met echte cijfers
  // kunnen bepalen of/hoe de sleutel preciezer moet.
  const _dedupVerwijderdPerBron = {};
  function _telDedupVerwijderd(bron) {
    const b = bron || 'onbekend';
    _dedupVerwijderdPerBron[b] = (_dedupVerwijderdPerBron[b] || 0) + 1;
  }
  for (const l of listings) {
    if (!l.merk || !l.prijs) { _dedupList.push(l); continue; }
    const _key = [
      (l.merk || "").toLowerCase().replace(/\s+/g, ""),
      (l.model || "").toLowerCase().replace(/\s+/g, ""),
      l.jaar || 0,
      Math.round((l.km || 0) / 5000) * 5000,
      Math.round((l.prijs || 0) / 500) * 500
    ].join("_");
    const _score = x => (x.brandstof?1:0)+(x.km?1:0)+(x.jaar?1:0)+(x.imgSrc?1:0)+(x.transmissie?1:0);
    if (!_dedupMap[_key]) {
      _dedupMap[_key] = { listing: l, idx: _dedupList.length };
      _dedupList.push(l);
    } else if (_score(l) > _score(_dedupMap[_key].listing)) {
      _telDedupVerwijderd(_dedupMap[_key].listing.bron);
      _dedupList[_dedupMap[_key].idx] = l;
      _dedupMap[_key].listing = l;
    } else {
      _telDedupVerwijderd(l.bron);
    }
  }
  const _dupCount = listings.length - _dedupList.length;
  if (_dupCount > 0) console.log(` ÃÂ°ÃÂÃÂÃÂ  ${_dupCount} duplicaten verwijderd`);
  listings = _dedupList;


  const verwijderd = Object.keys(byId).length - listings.length;
  if (verwijderd > 0) console.log(`ÃÂÃÂ°ÃÂÃÂÃÂÃÂÃÂÃÂÃÂÃÂ¯ÃÂÃÂ¸ÃÂÃÂ  ${verwijderd} verlopen listings verwijderd (>7 dagen)`);

  console.log(`ÃÂÃÂ°ÃÂÃÂÃÂÃÂÃÂÃÂ Totaal na merge: ${listings.length} listings`);

  const data = {
    bijgewerkt: new Date().toISOString(),
    totaal: listings.length,
    bronnen: [...new Set(listings.map(l => l.bron))],
    listings
  };

    
  // Ã¢ÂÂÃ¢ÂÂ LUCAS: OUTLIER FILTER Ã¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂ
  const voorFilter = listings.length;
  listings = listings.filter(l => {
    if (l.prijs != null && (l.prijs < 300 || l.prijs > 500000)) return false;
    if (l.km != null && l.km > 1000000) return false;
    return true;
  });
  if (listings.length < voorFilter)
    console.log(`Ã°ÂÂÂ ${voorFilter - listings.length} outliers gefilterd (prijs/km buiten bereik)`);

  // ── DEAL SCORE v2 (regressie op bouwjaar+km binnen merk+model) ──
  // v1 vergeleek de prijs alleen met het platte gemiddelde van de merk+model-groep,
  // ongeacht bouwjaar/km-stand -- een auto die goedkoop is OMDAT hij oud en hoog-
  // kilometer is kreeg daardoor dezelfde (hoge) score als een auto die echt goedkoop
  // is voor zijn leeftijd/km-stand. Concreet fout voorbeeld uit de data: een Mitsubishi
  // Grandis uit 2004 met 182.579 km kreeg dealScore 100 (beste deal van de site).
  // v2 rekent per groep een verwachte prijs uit die corrigeert voor bouwjaar en
  // km-stand (lineaire regressie, km als log() ivm afnemende meerwaarde per km),
  // en vergelijkt de vraagprijs met díie verwachting i.p.v. met het platte gemiddelde.
  //
  // Het rekenwerk zelf staat in lib/dealscore.js -- dit was jarenlang het meest
  // risicovolle stukje logica in de codebase (bepaalt het getal dat elke bezoeker
  // als "goede deal" te zien krijgt) zonder één enkele test. Zie test/dealscore.test.js.
  {
    const { regressie, groepScore, onbekend } = berekenDealScores(listings);
    console.log(`🎯 DealScore v2: ${regressie} obv bouwjaar/km-regressie, ${groepScore} obv groepsgemiddelde, ${onbekend} onbekend`);
  }

  // Ã¢ÂÂÃ¢ÂÂ LUCAS: PRIJS TREND Ã¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂÃ¢ÂÂ
  for (const l of listings) {
    if (!l.prijsHistorie || l.prijsHistorie.length < 2) { l.priceTrend = 'stabiel'; continue; }
    const recent = l.prijsHistorie.slice(-7);
    const pct = (recent[recent.length-1].prijs - recent[0].prijs) / recent[0].prijs;
    l.priceTrend = pct < -0.02 ? 'dalend' : pct > 0.02 ? 'stijgend' : 'stabiel';
  }

  const bronStats = {};
  for (const l of nieuw) { const b = l.bron || 'Onbekend'; bronStats[b] = (bronStats[b] || 0) + 1; }
  const rapport = { timestamp: new Date().toISOString(), totaalNieuw: nieuw.length, bronnen: bronStats, marktplaats: mpStats };
  const rapportPad = path.join(__dirname, '..', 'data', 'scrape-report.json');
  fs.writeFileSync(rapportPad, JSON.stringify(rapport, null, 2));
  console.log('\nÃÂ°ÃÂÃÂÃÂ Scraper rapport:');
  for (const [bron, n] of Object.entries(bronStats)) console.log(`   ${bron.padEnd(14)}: ${n} listings`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const rijen = Object.entries(bronStats).map(([b,n]) => `| ${b} | ${n} |`).join('\n');
    const summary = ['## ÃÂ°ÃÂÃÂÃÂ Scraper Rapport', `**${rapport.timestamp.slice(0,10)}** ÃÂ¢ÃÂÃÂ ${nieuw.length} listings vandaag`, '', '| Bron | Listings |', '|------|----------|', rijen, '', `**Totaal in database:** ${Object.keys(byId).length}`].join('\n');
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n');
  }
  // Normaliseer transmissie (AutoScout24: AutomatischÃ¢ÂÂAutomaat, HandmatigÃ¢ÂÂHandgeschakeld)
  for (const l of (data.listings || [])) {
    const trRaw = (l.transmissie || '').trim();
    if (/automatisch/i.test(trRaw)) l.transmissie = 'Automaat';
    else if (/handmatig|manueel/i.test(trRaw)) l.transmissie = 'Handgeschakeld';
  }
  fs.writeFileSync(outPath, JSON.stringify(data));
  // ── listings-top.json: top 300 by dealScore voor snelle homepage load ──
  // Was top 5000 (~3,4MB) tot een PageSpeed-meting (19 sep) een mobiele LCP
  // van 8,0s liet zien tegenover 0,6s op desktop -- exact verklaard door deze
  // "kritieke eerste fetch" in index.html (_fetchListingsTopMetRetry()): de
  // eerste occasion-kaarten kunnen pas tekenen nadat dit bestand is
  // opgehaald EN geparsed, en op een getrottelde mobiele verbinding/CPU
  // (Lighthouse's mobiele simulatie) kost 3,4MB simpelweg te veel tijd. 300
  // is ruim genoeg (12+ pagina's bij 24 resultaten/pagina, zie _pp in
  // index.html) voordat de achtergrond-load van de volle set (via
  // window._laadVolledig, luttele seconden later) het overneemt.
  // De volledige imgs-galerij (~49% van de databytes) wordt hier weggelaten - die is
  // alleen nodig in de detailweergave, niet in de resultatenlijst (die gebruikt imgSrc).
  // De achtergrond-load van listings.json (met imgs) vult dit binnen enkele seconden aan.
  const TOP_SUBSET_SIZE = 300;
  const _topL = [...(data.listings||[])].sort((a,b)=>(b.dealScore||0)-(a.dealScore||0)).slice(0,TOP_SUBSET_SIZE)
    .map(function(l){ var _c = Object.assign({}, l); delete _c.imgs; return _c; });
  const _topStats = require('../lib/carkijker-core').marktKerncijfers(data.listings, String(data.bijgewerkt || new Date().toISOString()).slice(0, 10));
  const _topData = Object.assign({}, data, {listings: _topL, isSubset: true, subsetSize: TOP_SUBSET_SIZE, stats: _topStats});
  const _topPath = path.join(process.cwd(), 'data', 'listings-top.json');
  fs.writeFileSync(_topPath, JSON.stringify(_topData));
  console.log(' listings-top.json: top ' + _topL.length + ' deals geschreven');
  // ── listings-lean.json: ALLE advertenties, ook zonder imgs (performance-
  // audit 31 aug) -- dit is wat de frontend op de achtergrond bijlaadt nadat
  // listings-top.json getoond is (zie window._laadVolledig in index.html).
  // imgs was met ~9,26MB verreweg de grootste velden-kostenpost van het volle
  // listings.json (24MB totaal); alleen de detail-foto-gallerij gebruikt dat
  // veld, en die heeft in index.html inmiddels een vangnet dat bij een
  // ontbrekende imgs-array alsnog het bijbehorende merken/<merk>.json ophaalt
  // (dat wél altijd imgs bevat) -- dus geen zichtbaar verlies, wel ~39%
  // minder bytes voor iedereen die deze achtergrond-load daadwerkelijk
  // binnenhaalt. data/listings.json zelf blijft ongewijzigd (volledige
  // fidelity, o.a. voor de eigen merge-logica hierboven en scripts/check-
  // scrape-health.js).
  //
  // Kolomvorm i.p.v. array van objecten (8 sep '26): bij 55MB/46.8k listings
  // in listings.json groeide listings-lean.json (imgs eruit) door naar
  // 32,3MB -- over Cloudflare Workers' limiet van 25MiB per static asset
  // heen. "Workers Builds: autovergelijker" faalde daardoor stil op elke
  // push naar main (ontdekt via PR #118). De ~19 herhaalde veldnamen per
  // advertentie (id/bron/titel/...) namen ruwweg een derde van de
  // bestandsgrootte in zonder informatie toe te voegen -- een gedeelde
  // fieldlijst + array-per-rij i.p.v. object-per-rij elimineert die
  // herhaling zonder ook maar 1 byte data te verliezen. index.html
  // reconstrueert de gewone objecten meteen na het fetchen, dus verder in
  // de codebase verandert niets.
  //
  // Chunking (12 sep '26): de kolomvorm-fix loste het op bij 46,8k listings,
  // maar bij 61,7k (4 dagen later) stond listings-lean.json al weer op
  // 29,6MB -- opnieuw over de 25MiB-grens (opnieuw ontdekt via een faalde
  // Cloudflare-build, ditmaal op PR #120). Eén bestand kleiner maken lost
  // het probleem niet duurzaam op zolang het advertentie-aantal blijft
  // groeien (en dat is precies de bedoeling -- op naar de 100k). In plaats
  // van steeds opnieuw handmatig te moeten ingrijpen: splits in zoveel
  // bestanden (listings-lean-0.json, -1.json, ...) als nodig om elk ruim
  // onder de limiet te houden (streefwaarde 8MB, dus royale marge). Groeit
  // het aanbod verder, dan komt er vanzelf een chunk bij -- geen vaste
  // grens meer om ooit weer tegenaan te lopen. index.html haalt eerst chunk
  // 0 op (voor het totale chunk-aantal), en de rest daarna parallel.
  const _leanFieldSet = {};
  (data.listings||[]).forEach(function(l){
    Object.keys(l).forEach(function(k){ if (k !== 'imgs') _leanFieldSet[k] = true; });
  });
  const _leanFields = Object.keys(_leanFieldSet).sort();
  const _leanRowsAll = (data.listings||[]).map(function(l){
    return _leanFields.map(function(k){ return l[k] === undefined ? null : l[k]; });
  });
  const LEAN_CHUNK_TARGET_BYTES = 8 * 1024 * 1024; // 8MB -- ruime marge onder Cloudflare's 25MiB
  const _leanChunks = [];
  let _huidigeChunk = [];
  let _huidigeBytes = 64; // ruwe basisoverhead van de omliggende JSON-structuur per bestand
  _leanRowsAll.forEach(function(row){
    const rowBytes = JSON.stringify(row).length + 1;
    if (_huidigeChunk.length && _huidigeBytes + rowBytes > LEAN_CHUNK_TARGET_BYTES) {
      _leanChunks.push(_huidigeChunk);
      _huidigeChunk = [];
      _huidigeBytes = 64;
    }
    _huidigeChunk.push(row);
    _huidigeBytes += rowBytes;
  });
  if (_huidigeChunk.length) _leanChunks.push(_huidigeChunk);
  // Oude chunk-bestanden van een vorige (grotere) run opruimen, anders blijft
  // een verouderd, niet meer gelinkt bestand achter dat de Cloudflare-
  // buildcheck alsnog kan raken (precies zo'n bestand veroorzaakte dit issue).
  let _oudChunkIdx = _leanChunks.length;
  while (fs.existsSync(path.join(process.cwd(), 'data', 'listings-lean-' + _oudChunkIdx + '.json'))) {
    fs.unlinkSync(path.join(process.cwd(), 'data', 'listings-lean-' + _oudChunkIdx + '.json'));
    _oudChunkIdx++;
  }
  const _oudEnkelvoudigPad = path.join(process.cwd(), 'data', 'listings-lean.json');
  if (fs.existsSync(_oudEnkelvoudigPad)) fs.unlinkSync(_oudEnkelvoudigPad); // vervangen door de chunk-bestanden
  _leanChunks.forEach(function(rows, i){
    const chunkData = Object.assign({}, data);
    delete chunkData.listings;
    chunkData.fields = _leanFields;
    chunkData.rows = rows;
    chunkData.chunkIndex = i;
    chunkData.totalChunks = _leanChunks.length;
    fs.writeFileSync(path.join(process.cwd(), 'data', 'listings-lean-' + i + '.json'), JSON.stringify(chunkData));
  });
  console.log(' listings-lean-*.json: ' + _leanRowsAll.length + ' listings in ' + _leanChunks.length + ' bestand(en) (kolomvorm, zonder imgs) geschreven');
  // ââ Per-merk JSON bestanden genereren (voor lazy brand loading) ââ
  const _merkDir = path.join(process.cwd(), 'data', 'merken');
  if (!fs.existsSync(_merkDir)) fs.mkdirSync(_merkDir, { recursive: true });
  const _merkGroups = {};
  (data.listings||[]).forEach(function(l){
    const m = (l.merk||'overig').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
    if(!_merkGroups[m]) _merkGroups[m] = [];
    _merkGroups[m].push(l);
  });
  let _merkCount = 0;
  for(const [_merk, _mListing] of Object.entries(_merkGroups)){
    if(_mListing.length >= 5){
      const _mData = Object.assign({}, data, {listings: _mListing, isSubset: false, merk: _merk});
      fs.writeFileSync(path.join(_merkDir, _merk+'.json'), JSON.stringify(_mData));
      _merkCount++;
    }
  }
  console.log(' merken/: ' + _merkCount + ' merk-bestanden geschreven');
  // Ã¢ÂÂÃ¢ÂÂ Sitemap genereren Ã¢ÂÂÃ¢ÂÂ
  // Let op: hier bewust GEEN /?merk=xxx-URL per merk meer. Die canonicaliseren
  // toch allemaal terug naar de homepage (zie <link rel="canonical"> in
  // index.html), dus Google ziet ze als duplicate content -- puur
  // crawlbudget-verspilling. De echte, indexeerbare merk-landingspagina's zijn
  // /occasions/[merk]/, die generate-occasions.js hierna aan deze sitemap
  // toevoegt.
  const _today = new Date().toISOString().slice(0,10);
  const _BASE = 'https://carkijker.nl/';
  const _sitemap = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    '  <url>',
    '    <loc>' + _BASE + '</loc>',
    '    <changefreq>daily</changefreq>',
    '    <priority>1.0</priority>',
    '    <lastmod>' + _today + '</lastmod>',
    '  </url>',
    '</urlset>'
  ].join('\n');
  const _sitemapPad = path.join(process.cwd(), 'sitemap.xml');
  fs.writeFileSync(_sitemapPad, _sitemap);
  console.log('\u{1F5FA}\uFE0F  Sitemap: basis geschreven (merk-queryvarianten verwijderd) Ã¢ÂÂ ' + _sitemapPad);

  // Ã¢ÂÂÃ¢ÂÂ Marktstatistieken bijwerken Ã¢ÂÂÃ¢ÂÂ
  try {
    const _mhPath = path.join(process.cwd(), 'data', 'markt-history.json');
    const _today = new Date().toISOString().slice(0, 10);
    const _segMap = {};
    for (const l of (data.listings || [])) {
      if (!l.merk || !l.prijs || l.prijs < 500 || l.prijs > 300000) continue;
      const _key = (l.merk + (l.model ? '_' + l.model : '')).toLowerCase().replace(/\s+/g, '_');
      if (!_segMap[_key]) _segMap[_key] = [];
      _segMap[_key].push(l.prijs);
    }
    const _segStats = {};
    for (const [k, pp] of Object.entries(_segMap)) {
      if (pp.length < 3) continue;
      pp.sort((a, b) => a - b);
      const avg = Math.round(pp.reduce((s, p) => s + p, 0) / pp.length);
      const med = pp[Math.floor(pp.length / 2)];
      _segStats[k] = { n: pp.length, avg, med, min: pp[0], max: pp[pp.length - 1],
        p25: pp[Math.floor(pp.length * 0.25)], p75: pp[Math.floor(pp.length * 0.75)] };
    }
    let _mhData = [];
    try { _mhData = JSON.parse(fs.readFileSync(_mhPath, 'utf8')); } catch(e) {}
    _mhData = _mhData.filter(d => d.datum !== _today);
    _mhData.push({ datum: _today, segmenten: _segStats });
    if (_mhData.length > 365) _mhData = _mhData.slice(-365);
    fs.writeFileSync(_mhPath, JSON.stringify(_mhData));
    console.log(`Ã°ÂÂÂ  Markthistorie: ${Object.keys(_segStats).length} segmenten Ã¢ÂÂ ${_mhPath}`);
  } catch (_mhErr) { console.warn('Ã¢ÂÂ Ã¯Â¸Â  Markthistorie fout:', _mhErr.message); }

  // Scraper-gezondheid per bron bijhouden: rollend venster van actieve
  // advertenties per bron, zodat scripts/check-scrape-health.js kan zien of
  // een bron plotseling wegvalt of fors inzakt (zoals met AutoTrack/AutoTrader
  // gebeurde — dat bleef maandenlang onopgemerkt zonder dit signaal).
  try {
    const _shPath = path.join(process.cwd(), 'data', 'scrape-health.json');
    const _today = new Date().toISOString().slice(0, 10);
    const _tellingen = {};
    for (const l of (data.listings || [])) {
      if (!l.bron) continue;
      _tellingen[l.bron] = (_tellingen[l.bron] || 0) + 1;
    }
    let _shData = [];
    try { _shData = JSON.parse(fs.readFileSync(_shPath, 'utf8')); } catch(e) {}
    _shData = _shData.filter(d => d.datum !== _today);
    // dedupVerwijderd: per bron hoeveel advertenties de cross-source dedup
    // hierboven heeft weggegooid als "duplicaat van een andere bron" -- zie
    // toelichting bij _dedupVerwijderdPerBron. Los van _tellingen (dat toont
    // het EIND-aantal per bron) laat dit zien hoeveel een bron daaraan heeft
    // *ingeleverd*, wat een schijnbare bron-daling kan verklaren zonder dat
    // de bron zelf minder oplevert.
    _shData.push({ datum: _today, tellingen: _tellingen, dedupVerwijderd: _dedupVerwijderdPerBron });
    if (_shData.length > 30) _shData = _shData.slice(-30);
    fs.writeFileSync(_shPath, JSON.stringify(_shData));
    console.log('Scrape-health bijgewerkt: ' + Object.keys(_tellingen).length + ' bronnen -> ' + _shPath);
  } catch (_shErr) { console.warn('Scrape-health fout:', _shErr.message); }

  console.log(`ÃÂÃÂ¢ÃÂÃÂÃÂÃÂ Opgeslagen naar ${outPath}`);
}

// require.main-guard: zonder dit zou elke require('./scrape.js') (bijv. vanuit
// een testbestand) meteen main() starten -- echte netwerkcalls naar alle 6
// bronnen, writes naar data/. De parseer*-functies hieronder zijn wel gewoon
// puur (html-string in, listings-array uit) en dus los daarvan te testen --
// zie test/scrape.test.js.
if (require.main === module) {
  main().catch(e => { console.error('ÃÂÃÂ¢ÃÂÃÂÃÂÃÂ Fout:', e); process.exit(1); });
}

module.exports = {
  parseerMPItems,
  parseerGaspedaal,
  parseerViaBovag,
  parseerAutoTrack,
  parseerAutoScout24,
  parseerAutoTrader,
};
