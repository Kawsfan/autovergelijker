// mcp-server/src/tools.js
// Pure logica voor de Carkijker MCP-server -- bewust zonder fetch/netwerk,
// zodat dit los van de Workers-runtime met `node --test` te testen is (zie
// mcp-server/test/tools.test.js). index.js haalt de databestanden op en
// roept deze functies aan met de rauwe listings-array.
'use strict';

// LET OP: dit is NIET dezelfde functie als slugifyMerk() in
// lib/carkijker-core.js (die NFD-normaliseert en diakritische tekens
// wegstript, gebruikt voor /occasions/<slug>/-URL's). data/merken/<x>.json
// wordt geschreven met een eigen, simpelere inline-variant in
// scripts/scrape.js (geen NFD-stap) -- "Citroën" wordt zo "citro-n", niet
// "citroen". Deze kopie moet dus exact scrape.js volgen, niet
// carkijker-core.js, anders 404't elke merk-lookup met een diakritisch
// teken in de naam stilletjes terug naar de generieke top-300-fallback.
function slugifyMerk(naam) {
  return String(naam || 'overig').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

var MAX_LIMIET = 25;
var DEFAULT_LIMIET = 10;

function bevat(veld, zoek) {
  if (!zoek) return true;
  if (!veld) return false;
  return String(veld).toLowerCase().indexOf(String(zoek).toLowerCase()) !== -1;
}

function filterListings(listings, f) {
  f = f || {};
  return listings.filter(function (a) {
    if (f.merk && !bevat(a.merk, f.merk)) return false;
    if (f.model && !bevat(a.model || a.titel, f.model)) return false;
    if (f.prijsMin != null && (a.prijs == null || a.prijs < f.prijsMin)) return false;
    if (f.prijsMax != null && (a.prijs == null || a.prijs > f.prijsMax)) return false;
    if (f.jaarMin != null && (a.jaar == null || a.jaar < f.jaarMin)) return false;
    if (f.jaarMax != null && (a.jaar == null || a.jaar > f.jaarMax)) return false;
    if (f.kmMax != null && (a.km == null || a.km > f.kmMax)) return false;
    if (f.brandstof && !bevat(a.brandstof, f.brandstof)) return false;
    if (f.carrosserie && !bevat(a.carrosserie, f.carrosserie)) return false;
    if (f.transmissie && !bevat(a.transmissie, f.transmissie)) return false;
    return true;
  });
}

function sorteerOpDealscore(listings) {
  return listings.slice().sort(function (a, b) {
    var sa = typeof a.dealScore === 'number' ? a.dealScore : -1;
    var sb = typeof b.dealScore === 'number' ? b.dealScore : -1;
    return sb - sa;
  });
}

// Platformnamen die we niet bij naam doorgeven (verzoek AutoScout24 NL, dec
// 2026) -- zelfde regel als CarkijkerCore.bronWeergave()/schoneTitel().
var _NEUTRAAL_RE = /^(autoscout24|autotrack|autotrader|gaspedaal)$/i;
function bronWeergave(b) { b = String(b || ''); return _NEUTRAAL_RE.test(b) ? 'Autoplatform' : b; }
function schoneTitel(t) { return String(t || '').replace(/\s*[|\-–—]\s*(autoscout24|autotrack|autotrader|gaspedaal)(\.nl)?\s*$/i, '').trim(); }

// opts.metImg: standaard false -- de MCP-tool search_listings (voor
// AI-agents) laat imgSrc bewust weg (zie tools.test.js: "geen imgs/imgSrc-
// ruis"), dat is alleen ruis in een tekst-gesprek. De /ask-route (de
// AI-zoekassistent voor sitebezoekers, zie mcp-server/src/index.mjs) heeft
// 'm wel nodig om resultaatkaarten met foto te tonen -- die vraagt 'm apart
// op met metImg:true, LOS van wat er naar het taalmodel zelf gestuurd wordt
// (zie ask-logica.js: dataVoorFrontend), zodat een plaatje-URL geen extra
// tokens kost in de AI-call.
function compacteListing(a, opts) {
  opts = opts || {};
  var basis = {
    // id gaat altijd mee (ook naar MCP-agents, al hebben die er zelf weinig
    // aan) -- de /ask-frontend heeft 'm nodig om een auto te kunnen
    // favorieten/vergelijken met dezelfde id als op de hoofdsite (zelfde
    // localStorage-sleutel _av_favs), en 'id' stond al ongefilterd in de
    // publieke listings-top.json/merken-bestanden die hier worden opgehaald.
    id: a.id,
    titel: schoneTitel(a.titel), merk: a.merk, model: a.model, prijs: a.prijs, jaar: a.jaar, km: a.km,
    brandstof: a.brandstof, carrosserie: a.carrosserie, transmissie: a.transmissie,
    dealScore: a.dealScore, bron: bronWeergave(a.bron), locatie: a.locatie, url: a.url,
    bijgewerkt: a.bijgewerkt,
    // dealScore is PUUR prijs-t.o.v.-verwacht (zie lib/dealscore.js) en heeft
    // geen enkel besef van "beschadigd"/"defect" -- een total-loss-auto die
    // daarom spotgoedkoop staat scoort dus even hoog als een echte koopje.
    // verdachtGoedkoop (statistische uitschieter-detectie, zelfde badge als
    // "⚠ Extra check" op de hoofdsite) is het enige signaal dat dat compenseert,
    // en moet daarom ALTIJD meegaan -- ook naar AI-agents via de MCP-tool, niet
    // pas sinds opts.metImg-achtig gated, anders mist een agent precies het
    // signaal dat voorkomt dat 'ie een total loss als beste deal aanprijst.
    verdachtGoedkoop: !!a.verdachtGoedkoop,
  };
  if (opts.metImg) basis.imgSrc = a.imgSrc || null;
  return basis;
}

function zoekListings(listings, ruweFilters, opts) {
  ruweFilters = ruweFilters || {};
  var limiet = Math.min(Math.max(parseInt(ruweFilters.limiet, 10) || DEFAULT_LIMIET, 1), MAX_LIMIET);
  var gefilterd = filterListings(listings, ruweFilters);
  var gesorteerd = sorteerOpDealscore(gefilterd);
  return {
    totaalGevonden: gefilterd.length,
    resultaten: gesorteerd.slice(0, limiet).map(function (a) { return compacteListing(a, opts); }),
  };
}

var DEALSCORE_UITLEG =
  'Dealscore loopt van 0 t/m 100 per advertentie: hoe hoger, hoe gunstiger de vraagprijs is ' +
  'vergeleken met andere advertenties van hetzelfde merk, model, bouwjaar en kilometerstand ' +
  '(regressie op bouwjaar + km-stand per merk/modelgroep, uitgedrukt als z-score). Het is GEEN ' +
  'kwaliteitsoordeel over de auto zelf, alleen een prijsindicatie t.o.v. vergelijkbare exemplaren. ' +
  '60 of hoger = relatief goedkoop voor dit type auto, onder de 35 = relatief duur. ' +
  'Volledige rekenmethode: https://carkijker.nl/artikelen/dealscore-uitgelegd/';

// marktSegmentKey: IDENTIEK aan scrape.js's segment-sleutel (waar deze data
// vandaan komt) en generate-occasions.js's marktSegmentKey() (die dezelfde
// segmenten.json-data gebruikt voor de prijstrend op /marktanalyse/-pagina's)
// -- moet letterlijk hetzelfde blijven, anders matcht een opzoeking hier
// stilletjes nooit meer met de data (zoals scrape.js's eigen sleutel dat tot
// de /\\s+/-regexfix hierboven deed voor elk merk/model met een spatie erin,
// bijv. "Tesla Model 3": https://github.com/Kawsfan/autovergelijker/pull/<dit>).
function marktSegmentKey(merkNaam, modelNaam) {
  return (String(merkNaam || '') + (modelNaam ? '_' + modelNaam : '')).toLowerCase().replace(/\s+/g, '_');
}

// dagenTerugVoorTrend: minimaal aantal dagen terug om een trend-referentiepunt
// te zoeken (marktHistorie heeft niet gegarandeerd precies 1 entry per dag).
function marktStatsVoorMerk(marktHistorie, merkNaam, modelNaam, dagenTerugVoorTrend) {
  dagenTerugVoorTrend = dagenTerugVoorTrend || 28;
  if (!Array.isArray(marktHistorie) || !marktHistorie.length) return null;
  var merkKey = marktSegmentKey(merkNaam, modelNaam);
  var laatste = marktHistorie[marktHistorie.length - 1];
  var huidig = laatste && laatste.segmenten && laatste.segmenten[merkKey];
  if (!huidig) return null;

  var referentie = null;
  for (var i = marktHistorie.length - 1; i >= 0; i--) {
    var dagenTerug = (new Date(laatste.datum) - new Date(marktHistorie[i].datum)) / 86400000;
    if (dagenTerug >= dagenTerugVoorTrend) { referentie = marktHistorie[i]; break; }
  }
  var vorig = referentie && referentie.segmenten && referentie.segmenten[merkKey];
  var trendPct = (vorig && vorig.avg) ? Math.round(((huidig.avg - vorig.avg) / vorig.avg) * 1000) / 10 : null;

  return {
    merk: merkNaam,
    model: modelNaam || null,
    datum: laatste.datum,
    aantalAdvertenties: huidig.n,
    gemiddeldePrijs: huidig.avg,
    mediaanPrijs: huidig.med,
    prijsRange: { min: huidig.min, max: huidig.max, p25: huidig.p25, p75: huidig.p75 },
    trend30Dagen: trendPct === null ? null : { percentage: trendPct, referentieDatum: referentie.datum },
  };
}

// volledigeListingDetails: in tegenstelling tot compacteListing() (voor
// zoekresultaten-lijsten, bewust compact) geeft dit ALLE velden terug die
// nuttig zijn voor één specifieke advertentie, inclusief prijsHistorie --
// precies het veld dat compacteListing() weglaat en waar search_listings dus
// geen antwoord op geeft. Nooit imgs/imgSrc (zelfde "geen beeld-ruis richting
// agents"-afspraak als compacteListing, zie daar).
function volledigeListingDetails(a) {
  return {
    id: a.id, titel: schoneTitel(a.titel), merk: a.merk, model: a.model, prijs: a.prijs, jaar: a.jaar, km: a.km,
    brandstof: a.brandstof, carrosserie: a.carrosserie, transmissie: a.transmissie, kleur: a.kleur || null,
    locatie: a.locatie, bron: bronWeergave(a.bron), url: a.url, bijgewerkt: a.bijgewerkt, eersteGezien: a.eersteGezien || null,
    dealScore: typeof a.dealScore === 'number' ? a.dealScore : null,
    dealBasis: a.dealBasis || null,
    afschrijvingJaar: typeof a.afschrijvingJaar === 'number' ? a.afschrijvingJaar : null,
    afschrijvingKm: typeof a.afschrijvingKm === 'number' ? a.afschrijvingKm : null,
    priceTrend: a.priceTrend || null,
    verdachtGoedkoop: !!a.verdachtGoedkoop,
    prijsHistorie: Array.isArray(a.prijsHistorie) ? a.prijsHistorie : [],
  };
}

function vindListingById(listings, id) {
  if (!id || !Array.isArray(listings)) return null;
  var gevonden = listings.find(function (a) { return a.id === id; });
  return gevonden ? volledigeListingDetails(gevonden) : null;
}

module.exports = {
  slugifyMerk: slugifyMerk,
  filterListings: filterListings,
  sorteerOpDealscore: sorteerOpDealscore,
  compacteListing: compacteListing,
  zoekListings: zoekListings,
  DEALSCORE_UITLEG: DEALSCORE_UITLEG,
  marktSegmentKey: marktSegmentKey,
  marktStatsVoorMerk: marktStatsVoorMerk,
  volledigeListingDetails: volledigeListingDetails,
  vindListingById: vindListingById,
  MAX_LIMIET: MAX_LIMIET,
  DEFAULT_LIMIET: DEFAULT_LIMIET,
};
