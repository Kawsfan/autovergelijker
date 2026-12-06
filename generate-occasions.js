#!/usr/bin/env node
// generate-occasions.js
// Genereert statische HTML-pagina's voor /occasions/* vanuit data/listings.json
// Draait na de dagelijkse scrape via GitHub Actions

const fs   = require('fs');
const path = require('path');
const {
  isDealer, carrosserieKlasse, slugifyMerk, dealScoreKleur, dealScoreMeterHtml, icoon,
  berekenPrijsHistogram, berekenJaarVerdeling, berekenTopDeals,
  berekenMerkenRanglijst, berekenAlleModelStats, vindVergelijkbareModellen, berekenRegionaleTop,
} = require('./lib/carkijker-core');

// Config
const LISTINGS_PATH   = path.join(__dirname, 'data', 'listings.json');
const MARKT_HIST_PATH = path.join(__dirname, 'data', 'markt-history.json');
const OUT_DIR         = path.join(__dirname, 'occasions');
const SITE_ORIGIN     = 'https://carkijker.nl';

// Marktgeschiedenis (dagelijkse mediaan per merk+model, zie scrape.js) --
// dezelfde bron als de prijstrend in de Marktanalyse-modal op de homepage,
// hier gebruikt om ook de statische SEO-pagina's een actuele trendzin te
// geven i.p.v. alleen een momentopname. Zelfde sleutel-afleiding als
// scrape.js's _key, zodat beide altijd matchen.
let MARKT_HISTORIE = [];
try { MARKT_HISTORIE = JSON.parse(fs.readFileSync(MARKT_HIST_PATH, 'utf8')); } catch (e) { MARKT_HISTORIE = []; }
function marktSegmentKey(merk, model) {
  return (merk + (model ? '_' + model : '')).toLowerCase().replace(/\s+/g, '_');
}
// Gebruikt de échte merk/model-veldwaarden van de advertenties zelf (niet de
// url-slug) voor de sleutel -- gegarandeerd identiek aan hoe scrape.js de
// segmenten opbouwt, i.p.v. de slug proberen terug te vertalen.
function berekenTrendVoorPagina(filtered) {
  if (!filtered.length || !MARKT_HISTORIE.length) return null;
  const merk = filtered[0].merk, model = filtered[0].model;
  if (!merk || !model) return null;
  const key = marktSegmentKey(merk, model);
  const reeks = MARKT_HISTORIE
    .map(d => ({ datum: d.datum, seg: d.segmenten && d.segmenten[key] }))
    .filter(x => x.seg && x.seg.n >= 3)
    .sort((a, b) => a.datum < b.datum ? -1 : (a.datum > b.datum ? 1 : 0));
  if (reeks.length < 2) return null;
  const eerste = reeks[0].seg.med, laatste = reeks[reeks.length - 1].seg.med;
  const delta = laatste - eerste;
  const pct = eerste ? Math.round(delta / eerste * 1000) / 10 : 0;
  return { nDagen: reeks.length, delta, pct, vanaf: reeks[0].datum, huidig: laatste };
}
const GA_SNIPPET =
  '<script async src="https://www.googletagmanager.com/gtag/js?id=G-TD2KWCXTV3"><\/script>' +
  '<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}' +
  "gtag('js',new Date());gtag('config','G-TD2KWCXTV3');<\/script>";
// Zelfde delegated click-listener als index.html (zie outUrl() aldaar): elke
// advertentiekaart hier is al één grote <a data-out ...>, dus één listener op
// document volstaat i.p.v. per kaart een handler. Geen server-kant nodig --
// puur client-side, net als op de homepage.
const OUT_TRACK_SNIPPET =
  '<script>document.addEventListener(\'click\',function(e){' +
  'var el=e.target.closest&&e.target.closest(\'[data-out]\');' +
  'if(!el||typeof gtag!==\'function\')return;' +
  "gtag('event','click_uitgaande_listing',{" +
  "bron:el.getAttribute('data-bron')||''," +
  "merk:el.getAttribute('data-merk')||''," +
  "prijs:Number(el.getAttribute('data-prijs'))||undefined});" +
  '});<\/script>';
// Voegt UTM's toe aan een uitgaande listing-URL, zodat de bron-site ziet dat
// het verkeer van Carkijker komt (nodig zodra er affiliate-deals zijn).
function outUrl(url, bron) {
  if (!url) return url;
  try {
    const u = new URL(url);
    u.searchParams.set('utm_source', 'carkijker');
    u.searchParams.set('utm_medium', 'referral');
    u.searchParams.set('utm_campaign', (bron || 'occasions').toLowerCase().replace(/[^a-z0-9]+/g, '-'));
    return u.toString();
  } catch (e) { return url; }
}
// Fallback voor een advertentie-foto die wél een imgSrc had maar niet laadt
// (404, hotlink-blokkade) -- zonder dit toont de browser hier het kale
// kapot-plaatje-icoon, dezelfde bugklasse als eerder al gefixt voor de
// dynamische kaarten op de homepage (index.html/_fotoLeegHtml). De
// no-imgSrc-placeholder (fotoLeegHtml) gebruikt bewust dezelfde markup,
// zodat beide gevallen er identiek uitzien.
const FOTO_ICOON_HTML = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13l1.6-4.8A2 2 0 0 1 6.5 7h11a2 2 0 0 1 1.9 1.2L21 13"/><path d="M3 13h18v3.5a1 1 0 0 1-1 1h-1.5a1 1 0 0 1-1-1V16H6.5v.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V13Z"/><circle cx="7" cy="16" r="1.2"/><circle cx="17" cy="16" r="1.2"/></svg><span>Geen foto beschikbaar</span>';
// Met een klasse (carrosserieKlasse) ligt er een klei-illustratie van dat
// carrosserietype over het icoon, plus een label dat zegt dat het géén foto
// van deze auto is. Laadt de illustratie niet, dan blijft het icoon staan.
function fotoLeegHtml(klasse) {
  const kl = ['hatchback', 'suv', 'station', 'sedan'].includes(klasse) ? klasse : 'sedan';
  return '<div class="auto-foto-leeg auto-foto-illu">' + FOTO_ICOON_HTML +
    '<img class="illu-img" src="/img/fallback/' + kl + '.webp" alt="" width="800" height="446" loading="lazy" onerror="this.remove()" onload="this.parentNode.classList.add(\'heeft-illu\')">' +
    '<span class="illu-label" title="Geen foto van deze auto; illustratie van het carrosserietype">Illustratie</span></div>';
}
const FOTO_FOUT_SCRIPT = '<script>' + fotoLeegHtml.toString() + 'const FOTO_ICOON_HTML=' + JSON.stringify(FOTO_ICOON_HTML) + ';function _fotoFout(img){img.insertAdjacentHTML("afterend",fotoLeegHtml(img.parentNode.dataset.kl));img.remove();}<\/script>';
// Dealscore-tooltip (.auto-deal-pill, zie renderAutoCard) opent standaard alleen
// via :hover -- onbereikbaar op een touchscreen. De kaart hier is (anders dan op
// de homepage) zelf een <a href>-link naar de bron, dus een tik op de pil moet
// zowel de tooltip tonen ALS voorkomen dat die tik de hele kaart wegnavigeert.
// Zelfde tap-toggle-aanpak als index.html._toggleDealTip(), hier als eigen
// scriptje omdat deze statische pagina's geen gedeeld inline-scriptblok hebben.
const DEAL_TIP_SCRIPT = '<script>function _toggleDealTip(event){event.preventDefault();event.stopPropagation();var el=event.currentTarget;var was=el.classList.contains("tip-open");document.querySelectorAll(".auto-deal-pill.tip-open").forEach(function(p){p.classList.remove("tip-open");});if(!was)el.classList.add("tip-open");}document.addEventListener("click",function(e){if(!e.target.closest(".auto-deal-pill")){document.querySelectorAll(".auto-deal-pill.tip-open").forEach(function(p){p.classList.remove("tip-open");});}});<\/script>';
const MIN_MERK_COUNT = 3;
const MIN_MODEL_COUNT = 2;
const MAX_MODELS     = 16; // was 10; numerieke modellen (208, 3008, Mazda 3) zouden anders bestaande pagina's (e-208, Rifter) verdringen

// Huisstijl-tokens, gelijk aan de CSS custom properties in index.html
// (--oranje, --donker, --tekst, --bg, ...). Deze pagina's zijn losse
// statische bestanden zonder gedeelde stylesheet, dus hardcoded overgenomen.
// OCC_STYLE is voor de merk/model-pagina's (buildPage); buildStadPage heeft
// een eigen stylesheet omdat de kaartlayout daar structureel anders is
// (verticale kaart met volle-breedte foto i.p.v. horizontale rij).
const OCC_STYLE =
  '*{box-sizing:border-box;margin:0;padding:0}' +
  'body{font-family:"Segoe UI",Arial,sans-serif;background:#f5f5f0;color:#333;line-height:1.5}' +
  'nav{background:rgba(255,255,255,.96);border-bottom:1px solid rgba(0,0,0,.08);padding:0 1.1rem;height:56px;' +
  'display:flex;align-items:center;gap:.9rem;position:sticky;top:0;z-index:200;box-shadow:0 1px 0 rgba(0,0,0,.04);' +
  'backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);font-size:.875rem;overflow-x:auto;white-space:nowrap}' +
  '.logo{font-size:22px;font-weight:800;color:#d14413;letter-spacing:-.5px;text-decoration:none;flex-shrink:0}' +
  '.logo span{color:#1a1a2e}' +
  'nav a{color:#d14413;text-decoration:none}nav a+a::before{content:" \\203a ";color:#aaa;margin:0 .3rem}' +
  '.container{max-width:960px;margin:0 auto;padding:1rem 1rem 3rem}' +
  'h1{font-size:1.5rem;font-weight:700;margin:1.5rem 0 .3rem;color:#1a1a2e}' +
  '.subtitle{color:#666;font-size:.9rem;margin-bottom:1.25rem}' +
  '.stats-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:.5rem;margin-bottom:1.25rem}' +
  '.stat{background:#fff;border-radius:12px;padding:.7rem 1rem;border:1px solid rgba(0,0,0,.07);box-shadow:0 1px 4px rgba(0,0,0,.05);display:block;text-decoration:none;color:inherit;transition:border-color .15s,box-shadow .15s}' +
  '.stat:hover{border-color:#d14413;box-shadow:0 1px 4px rgba(0,0,0,.08)}' +
  '.stat-lbl{display:block;font-size:.72rem;color:#888;margin-bottom:.15rem}.stat strong{font-size:.95rem;color:#1a1a2e}' +
  '.model-nav{display:flex;flex-wrap:wrap;gap:.4rem;margin-bottom:1.25rem}' +
  '.model-link{background:#fff;border:1px solid rgba(0,0,0,.08);border-radius:20px;padding:.3rem .85rem;font-size:.83rem;color:#d14413;text-decoration:none;transition:border-color .15s}' +
  '.model-link:hover{border-color:#d14413}.model-link span{color:#aaa;font-size:.78rem}' +
  '.back-link{display:inline-block;margin-top:2rem;color:#d14413;font-size:.875rem;text-decoration:none;font-weight:600}' +
  '.empty{text-align:center;padding:3rem;color:#888}' +
  '.model-tabel{margin:0 0 1.5rem;padding:1.25rem;background:#fff;border-radius:14px;border:1px solid rgba(0,0,0,.07);box-shadow:0 1px 4px rgba(0,0,0,.06)}' +
  '.model-tabel h2{font-size:1rem;margin-bottom:.4rem;color:#1a1a2e}.model-tabel>p{font-size:.875rem;color:#444;line-height:1.6;margin-bottom:.75rem}' +
  '.tabel-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}.model-tabel table{width:100%;border-collapse:collapse;font-size:.85rem;white-space:nowrap}' +
  '.model-tabel th{text-align:left;font-size:.72rem;font-weight:600;color:#888;text-transform:uppercase;letter-spacing:.03em;padding:.4rem .6rem;border-bottom:1px solid #eee}' +
  '.model-tabel td{padding:.5rem .6rem;border-bottom:1px solid #f3f3f0;font-variant-numeric:tabular-nums}.model-tabel tr:last-child td{border-bottom:none}' +
  '.model-tabel td a{color:#d14413;text-decoration:none}.model-tabel td:first-child a{font-weight:600;color:#1a1a2e}' +
  '.model-tabel .tabel-noot{font-size:.75rem;color:#888;margin:.6rem 0 0}' +
  '.geo-section{margin-top:2rem;padding:1.25rem;background:#fff;border-radius:14px;border:1px solid rgba(0,0,0,.07);box-shadow:0 1px 4px rgba(0,0,0,.06)}' +
  '.geo-section h2{font-size:1rem;margin-bottom:.5rem;color:#1a1a2e}.geo-section p{font-size:.875rem;color:#444;line-height:1.6}' +
  '.geo-section h3{color:#333}.geo-section a{color:#d14413}' +
  '.geo-section .model-intro-blok{background:#fff3e0;border-left:4px solid #d14413;padding:.75rem 1rem;margin-bottom:.75rem;border-radius:0 8px 8px 0;font-size:.9rem;color:#7a3510}' +
  '.kooptip{background:#fff3e0;border-left:3px solid #d14413;padding:.6rem .8rem;border-radius:0 6px 6px 0;margin-bottom:.5rem}' +
  // Dezelfde .auto-card-component als de homepage (index.html), zodat de
  // occasion-kaarten er identiek uitzien i.p.v. een losse, eigen kaartstijl.
  '.auto-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px}' +
  '.auto-card{background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,.06),0 4px 16px rgba(0,0,0,.04);border:1px solid rgba(0,0,0,.07);display:flex;flex-direction:column;text-decoration:none;color:inherit;transition:transform .15s ease,box-shadow .15s ease}' +
  '.auto-card:hover{box-shadow:0 8px 28px rgba(0,0,0,.10)}' +
  '.auto-foto{position:relative;aspect-ratio:3/2;background:#f0f0eb;overflow:hidden}' +
  '.auto-foto img{width:100%;height:100%;object-fit:cover;object-position:center 60%;transition:transform .32s ease}.auto-card:hover .auto-foto img{transform:scale(1.03)}.auto-card:hover .auto-foto .illu-img{transform:none}' +
  '.auto-foto-leeg{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:#888;background:#f0f0eb}.auto-foto-leeg span{font-size:11.5px}.auto-foto-illu{position:relative}.auto-foto-illu .illu-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#f0f0eb;filter:saturate(.6) brightness(1.05) contrast(.92)}.auto-foto-illu .illu-label{display:none;position:absolute;left:8px;bottom:8px;padding:2px 7px;border-radius:999px;background:rgba(255,255,255,.7);color:#666;font-size:10px;line-height:1.4;letter-spacing:.02em}.auto-foto-illu.heeft-illu .illu-label{display:block}' +
  '.auto-info{padding:14px 16px 12px;flex:1;display:flex;flex-direction:column;gap:6px}' +
  '.auto-info h3{font-size:14px;font-weight:700;margin:0;color:#1a1a2e;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.38}' +
  '.auto-prijs-groot{font-size:21px;font-weight:800;color:#111;letter-spacing:-.4px;margin:2px 0 0}.auto-prijs-oud{font-size:12.5px;font-weight:500;color:#9a9a95;letter-spacing:0;margin-left:8px;text-decoration-thickness:1px}' +
  '.auto-specs-row{display:flex;gap:0;flex-wrap:wrap;margin:2px 0 2px -14px;clip-path:inset(0 0 0 14px)}' +
  '.auto-spec-chip{font-size:12px;color:#6b7280;display:flex;align-items:center}.auto-spec-chip::before{content:"\\00B7";display:inline-block;width:14px;text-align:center;color:#c4c4bf}' +
  // Bron (welke site) blijft zichtbaar, maar gedegradeerd naar een klein
  // tekstlabel onderaan de kaart -- zelfde patroon als index.html.
  '.auto-card-footer{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:auto;padding-top:10px;border-top:1px solid #f1f2f4}' +
  '.auto-bron-tag{font-size:11px;font-weight:500;color:#8a8a85;letter-spacing:.01em;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
  // Dealscore-pil + tap-toggle tooltip -- zelfde CSS als index.html (.auto-deal-pill).
  '.auto-deal-pill{font-size:11px;font-weight:700;padding:2px 8px;border-radius:20px;position:relative;cursor:help;border:none;font:inherit}' +
  '.auto-deal-pill::after{content:attr(data-tip);position:absolute;bottom:calc(100% + 6px);right:0;background:#1a1a2e;color:#fff;font-size:11px;font-weight:500;line-height:1.45;padding:8px 10px;border-radius:6px;white-space:normal;width:190px;max-width:60vw;text-align:left;z-index:20;pointer-events:none;box-shadow:0 2px 8px rgba(0,0,0,.22);opacity:0;transition:opacity .15s}' +
  '.auto-deal-pill:hover::after,.auto-deal-pill.tip-open::after{opacity:1}.auto-deal-pill{white-space:nowrap;flex-shrink:0}.auto-check-row{margin-top:2px}.auto-check-pill{background:#fef3c7;color:#92400e;font-size:11px}.auto-check-pill::after{left:0;right:auto}' +
  '.ds-meter{display:inline-flex;align-items:center;gap:6px;background:none;padding:0;border-radius:0}.ds-lbl{font-size:10px;font-weight:600;color:#999;text-transform:uppercase;letter-spacing:.04em}.ds-bar{display:inline-block;width:44px;height:5px;border-radius:3px;background:#e8e8e3;overflow:hidden}.ds-bar>span{display:block;height:100%;border-radius:3px}.ds-num{font-size:13px;font-weight:800;min-width:18px;text-align:right}@media(max-width:640px){.ds-lbl{display:none}}';

const MERKEN_DISPLAY = {
  bmw: 'BMW', vw: 'Volkswagen', volkswagen: 'Volkswagen',
  audi: 'Audi', mercedes: 'Mercedes-Benz', 'mercedes-benz': 'Mercedes-Benz',
  toyota: 'Toyota', ford: 'Ford', opel: 'Opel', renault: 'Renault',
  peugeot: 'Peugeot', honda: 'Honda', nissan: 'Nissan', mazda: 'Mazda',
  kia: 'Kia', hyundai: 'Hyundai', seat: 'SEAT', skoda: 'Skoda',
  volvo: 'Volvo', tesla: 'Tesla', mini: 'MINI', fiat: 'Fiat',
  porsche: 'Porsche', dacia: 'Dacia', citroen: 'Citroen', polestar: 'Polestar',
  suzuki: 'Suzuki', mitsubishi: 'Mitsubishi', alfa: 'Alfa Romeo',
  'alfa-romeo': 'Alfa Romeo', 'alfa romeo': 'Alfa Romeo', jeep: 'Jeep',
  // cap() title-cast alleen de allereerste letter van de hele string, dus
  // zonder expliciete entry hier werden deze meerwoordige merken op de
  // homepage/occasions-pagina's als "Land rover", "Lynk & co" etc. getoond.
  'land rover': 'Land Rover', 'aston martin': 'Aston Martin', 'lynk & co': 'Lynk & Co',
  // Slugify-varianten (zie slugifyMerk() hieronder) -- de spatie/&-varianten
  // hierboven blijven staan voor bestaande code die nog de ruwe merknaam als
  // sleutel gebruikt (bv. het woord-voor-woord model-detectie hieronder),
  // maar de daadwerkelijke URL/mapnaam is sinds de "Page with redirect"-fix
  // (Google Search Console, sep '26) de geslugifyde vorm.
  'land-rover': 'Land Rover', 'aston-martin': 'Aston Martin', 'lynk-co': 'Lynk & Co',
};

// Zet een ruwe merknaam om in een URL-veilige slug: geen spaties, geen "&",
// geen diakrieten. Root cause van de "Page with redirect"-meldingen in
// Google Search Console (sep '26, 65 pagina's): meerwoordige/geaccentueerde
// merken ("Alfa Romeo", "Land Rover", "Lynk & Co", "Citroën") werden tot nu
// toe RAUW gebruikt als mapnaam ÉN in de <link rel="canonical">-tag, terwijl
// alleen sitemap.xml encodeURIComponent() toepaste -- drie verschillende
// representaties van "dezelfde" URL (rauwe spatie op disk/in canonical,
// %20 in de sitemap), waarbij een daadwerkelijk HTTP-verzoek voor de rauwe
// (ongeldige) URL uit de canonical-tag/homepage-links door Cloudflare naar
// de correcte vorm wordt doorgestuurd -- exact een "Page with redirect".
// Gebruikt vanaf nu overal als enige bron van waarheid voor de map-/URL-naam;
// de RAUWE merknaam (met spatie) blijft wél nodig voor de woord-voor-woord
// model-detectie in de generatielus hieronder, dus die twee bewust
// gescheiden gehouden (merkKey vs. merkSlug).
function escHtml(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
// Voorkomt dat een titel met een letterlijke "</script>"-substring het JSON-LD
// script-blok voortijdig afsluit en de rest als losse HTML injecteert.
function safeJsonLd(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}
function fmt(n) {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
function bronClass(bron) {
  return (bron || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}
// isDealer()/slugifyMerk() komen nu uit lib/carkijker-core.js (was hier en
// in index.html bewust gedupliceerd -- zie dat bestand voor de uitleg).
// Zelfde kaart-component (markup + classes) als .auto-card op de homepage,
// zodat een occasion-kaart er hier identiek uitziet -- i.p.v. de eigen,
// losstaande kaartstijl die deze pagina's eerder hadden.
function renderAutoCard(a, fallbackTitel) {
  const titel = a.titel || fallbackTitel || '';
  const specs = [
    a.jaar ? '<span class="auto-spec-chip">' + a.jaar + '</span>' : '',
    a.km != null ? '<span class="auto-spec-chip">' + fmt(a.km) + ' km</span>' : '',
    a.brandstof ? '<span class="auto-spec-chip">' + escHtml(a.brandstof) + '</span>' : '',
    a.transmissie ? '<span class="auto-spec-chip">' + escHtml(a.transmissie) + '</span>' : '',
  ].join('');
  // Dealer/particulier en bron samen als één rustig tekstlabel onderaan de
  // kaart, zelfde als de homepage (#220): geen gekleurde badges op de foto.
  const dealer = isDealer(a);
  const bronLabel = escHtml(a.bron || '') + (dealer === true ? ' · dealer' : dealer === false ? ' · privé' : '');
  // Eerdere vraagprijs doorgestreept naast de prijs, zelfde bron als de homepage.
  const oudePrijs = (a.prijsHistorie && a.prijsHistorie.length) ? +a.prijsHistorie[a.prijsHistorie.length - 1].prijs : 0;
  const prijsOudHtml = (oudePrijs && a.prijs && oudePrijs > a.prijs) ? '<s class="auto-prijs-oud" title="Eerdere vraagprijs">&euro; ' + fmt(oudePrijs) + '</s>' : '';
  // Dealscore stond tot nu toe alleen op de homepage-kaart (index.html), niet
  // hier -- terwijl bezoekers vanuit Google juist vaak HIER als eerste
  // binnenkomen. Zelfde pil + tooltip-tekst als index.html; tap-toggle via
  // DEAL_TIP_SCRIPT (deze kaart is zelf een <a href>, dus preventDefault is
  // hier ook nodig, anders navigeert een tik op de pil naar de bron weg).
  const dealKleur = a.dealScore != null ? dealScoreKleur(a.dealScore) : null;
  const dealPill = (a.dealScore != null && a.dealScore > 0)
    ? '<button type="button" class="auto-deal-pill ds-meter" onclick="_toggleDealTip(event)" data-tip="Dealscore: vergelijkt prijs met soortgelijke occasions' + (a.dealBasis === 'regressie' ? ', gecorrigeerd voor bouwjaar en km-stand' : '') + '. Groen (60+) = goede deal, rood (<35) = duur." >' + dealScoreMeterHtml(a.dealScore) + '</button>'
    : '';
  // Zelfde "controleer extra goed"-badge als index.html (lib/dealscore.js
  // zet verdachtGoedkoop al op het listing-object zelf, dus puur renderwerk
  // hier) -- ook hier belangrijk, want bezoekers vanuit Google komen vaak
  // hier als eerste binnen, niet via de homepage.
  // Eigen regel boven de footer: als derde item naast bron en dealscore brak
  // het label op smalle kaarten over twee regels en werd de bron afgekapt.
  const verdachtPill = a.verdachtGoedkoop
    ? '<div class="auto-check-row"><button type="button" class="auto-deal-pill auto-check-pill" onclick="_toggleDealTip(event)" data-tip="Prijs wijkt statistisch sterk af van vergelijkbare auto\'s. Dat kan een koopje zijn, maar wees extra alert: nooit vooruitbetalen, auto altijd fysiek bekijken.">⚠ Extra check</button></div>'
    : '';
  return '<a href="' + escHtml(outUrl(a.url, a.bron)) + '" target="_blank" rel="noopener noreferrer" class="auto-card" itemscope itemtype="https://schema.org/Car"' +
    ' data-out data-bron="' + escHtml(a.bron || '') + '" data-merk="' + escHtml(a.merk || '') + '" data-prijs="' + (a.prijs || '') + '">' +
    '<div class="auto-foto" data-kl="' + carrosserieKlasse(a) + '">' +
    (a.imgSrc ? '<img src="' + escHtml(a.imgSrc) + '" alt="' + escHtml(titel) + '" loading="lazy" width="300" height="200" onerror="_fotoFout(this)">' : fotoLeegHtml(carrosserieKlasse(a))) +
    '</div>' +
    '<div class="auto-info">' +
    '<h3 itemprop="name">' + escHtml(titel) + '</h3>' +
    '<div class="auto-prijs-groot" itemprop="offers" itemscope itemtype="https://schema.org/Offer"><span itemprop="price" content="' + (a.prijs || '') + '">' + (a.prijs ? '&euro; ' + fmt(a.prijs) : 'Prijs op aanvraag') + '</span><meta itemprop="priceCurrency" content="EUR">' + prijsOudHtml + '</div>' +
    '<div class="auto-specs-row">' + specs + '</div>' +
    verdachtPill +
    (a.bron || dealPill ? '<div class="auto-card-footer"><span class="auto-bron-tag">' + bronLabel + '</span>' + dealPill + '</div>' : '') +
    '</div></a>';
}
function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }
function schrapKalePrefixen(mc, prefixen) {
  prefixen.forEach(function(p){
    const samen = Object.keys(mc).filter(function(k){ return k.indexOf(p + '-') === 0; }).reduce(function(s, k){ return s + mc[k]; }, 0);
    if ((mc[p] || 0) < samen * 0.1) delete mc[p];
  });
}
// Modelnaam -> URL-segment: kleine letters, zonder accenten, alles behalve
// letters/cijfers wordt een streepje ("Model 3" -> "model-3").
function slugifyModel(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
function slugToDisplay(slug) { return MERKEN_DISPLAY[slug.toLowerCase()] || cap(slug); }

// ── Statische "Occasions per merk"-links op de homepage ──
// index.html vult #merken-links-grid ook zelf, client-side (_renderMerkenLinks),
// maar pas nadat listings.json via JS is opgehaald. Crawlers die geen
// JavaScript uitvoeren -- waaronder GPTBot, ClaudeBot, PerplexityBot en CCBot,
// allemaal expliciet toegestaan in robots.txt -- zien dan alleen een lege div
// en dus geen enkele link naar de 450+ occasions-pagina's. Deze functie zet er
// daarom ook een statische set links in (zelfde opmaak/aantal als de
// client-side versie), die bij een live bezoek gewoon door de JS-render wordt
// overschreven zodra de actuele listings binnen zijn.
function updateHomepageMerkenLinks(merkCounts) {
  const indexPath = path.join(process.cwd(), 'index.html');
  if (!fs.existsSync(indexPath)) return;
  let html = fs.readFileSync(indexPath, 'utf-8');
  // Geen slice meer -- voorheen bleven hier hardcoded maar 16 van de 63
  // merk-pagina's over, waardoor de rest (en alles wat daaronder aan
  // modelpagina's hangt) alleen via sitemap.xml bereikbaar was, niet via een
  // klikbare link. Dit is zowel het statische blok voor niet-JS-crawlers
  // (GPTBot/ClaudeBot/PerplexityBot/CCBot) als de basis die de client-side
  // render (zie index.html _renderMerkenLinks) bij een live bezoek overschrijft.
  const top = Object.entries(merkCounts)
    .filter(function(e) { return e[1] >= MIN_MERK_COUNT; })
    .sort(function(a, b) { return b[1] - a[1]; });
  if (!top.length) return;
  const links = top.map(function(e) {
    // e[0] is de rauwe merknaam (kan spaties/"&"/diakrieten bevatten) --
    // slugifyMerk() voor de href, zodat deze exact overeenkomt met de
    // daadwerkelijke mapnaam/canonical-URL (zie slugifyMerk()-comment).
    const slug = slugifyMerk(e[0]);
    return '<a href="/occasions/' + slug + '/" style="display:inline-flex;align-items:center;gap:.3rem;background:#fff;border:1px solid #e5e5ea;border-radius:20px;padding:.3rem .9rem;font-size:.83rem;color:#1a56db;text-decoration:none">' +
      slugToDisplay(slug) + ' <span style="color:#aaa;font-size:.75rem">(' + e[1] + ')</span></a>';
  }).join('');
  const re = /<div id="merken-links-grid"[^>]*>[\s\S]*?<\/div>/;
  if (!re.test(html)) { console.warn('  index.html: #merken-links-grid niet gevonden, overgeslagen'); return; }
  html = html.replace(re, '<div id="merken-links-grid" style="display:flex;flex-wrap:wrap;gap:.4rem">' + links + '</div>');
  fs.writeFileSync(indexPath, html, 'utf-8');
  console.log('  index.html: statische merken-links bijgewerkt (' + top.length + ' merken)');
}

// ── "Occasions per merk" in llms.txt ──
// Stond voorheen hardcoded (zelfde 10 merken sinds de allereerste versie van
// llms.txt) en representeerde na verloop van tijd niet meer de daadwerkelijk
// grootste merken op aantal advertenties -- gevonden tijdens een GEO-review:
// Suzuki/Mitsubishi/Tesla/Jeep stonden er nog in i.p.v. de echte top-10
// (Volvo/Toyota/Renault/Kia ontbraken, terwijl die meer advertenties hebben).
// Nu elke run herschreven met de werkelijke top 10 op merkCounts, net als
// updateHomepageMerkenLinks() hierboven -- zodat deze sectie niet opnieuw op
// die manier kan verouderen.
function updateLlmsTxtMerken(merkCounts) {
  const llmsPath = path.join(process.cwd(), 'llms.txt');
  if (!fs.existsSync(llmsPath)) return;
  let txt = fs.readFileSync(llmsPath, 'utf-8');
  const startMarker = '<!-- MERKEN:START -->';
  const endMarker = '<!-- MERKEN:END -->';
  const startIdx = txt.indexOf(startMarker);
  const endIdx = txt.indexOf(endMarker);
  if (startIdx === -1 || endIdx === -1) { console.warn('  llms.txt: MERKEN-markers niet gevonden, overgeslagen'); return; }

  const top10 = Object.entries(merkCounts)
    .sort(function(a, b) { return b[1] - a[1]; })
    .slice(0, 10);
  if (!top10.length) return;

  const regels = top10.map(function(e) {
    const slug = slugifyMerk(e[0]);
    return '- [' + slugToDisplay(slug) + ' occasions](https://carkijker.nl/occasions/' + slug + '/)';
  });
  regels.push('- [Overzicht alle merken](https://carkijker.nl/occasions/): volledige lijst van occasions per merk en model');

  const nieuweSectie = startMarker + '\n## Occasions per merk\n\n' + regels.join('\n') + '\n\n' + endMarker;
  txt = txt.slice(0, startIdx) + nieuweSectie + txt.slice(endIdx + endMarker.length);
  fs.writeFileSync(llmsPath, txt, 'utf-8');
  console.log('  llms.txt: "Occasions per merk" bijgewerkt (top ' + top10.length + ')');
}

// ── Statische "Occasions per stad"-links op de homepage ──
// Zelfde reden als updateHomepageMerkenLinks hierboven (niet-JS-crawlers
// moeten ook de steden-pagina's kunnen vinden), maar STEDEN is een vaste,
// hardcoded lijst i.p.v. data-afgeleid -- dus geen aparte client-side
// her-render nodig zoals bij de merken (die wél per scrape kunnen wisselen).
function updateHomepageStedenLinks(steden) {
  const indexPath = path.join(process.cwd(), 'index.html');
  if (!fs.existsSync(indexPath)) return;
  let html = fs.readFileSync(indexPath, 'utf-8');
  const entries = Object.entries(steden);
  if (!entries.length) return;
  const links = entries.map(function(e) {
    return '<a href="/occasions/' + e[0] + '/" style="display:inline-flex;align-items:center;gap:.3rem;background:#fff;border:1px solid #e5e5ea;border-radius:20px;padding:.3rem .9rem;font-size:.83rem;color:#1a56db;text-decoration:none">' +
      e[1].naam + '</a>';
  }).join('');
  const re = /<div id="steden-links-grid"[^>]*>[\s\S]*?<\/div>/;
  if (!re.test(html)) { console.warn('  index.html: #steden-links-grid niet gevonden, overgeslagen'); return; }
  html = html.replace(re, '<div id="steden-links-grid" style="display:flex;flex-wrap:wrap;gap:.4rem">' + links + '</div>');
  fs.writeFileSync(indexPath, html, 'utf-8');
  console.log('  index.html: statische steden-links bijgewerkt (' + entries.length + ' steden)');
}

// ── Advertentie-aantal in de homepage-meta/schema actueel houden ──
// meta description, og:description, twitter:description, de WebSite-schema
// description en één FAQ-antwoord noemen allemaal "42.000+"/"42.000
// advertenties" hardcoded. Dat is precies de tekst die Google/Bing als
// zoekresultaat-snippet toont én die een AI-assistent zou citeren als
// iemand "hoeveel auto's staan er op Carkijker" vraagt -- een stilzwijgend
// verouderd cijfer is dus geen cosmetisch issue. Matcht op de vaste tekst
// eromheen (niet op "42.000" zelf), zodat dit ook op de 2e, 3e, ... run nog
// werkt i.p.v. alleen de allereerste keer dat het cijfer klopte.
function updateHomepageStats(totaal) {
  const indexPath = path.join(process.cwd(), 'index.html');
  if (!fs.existsSync(indexPath) || !totaal) return;
  let html = fs.readFileSync(indexPath, 'utf-8');
  const afgerond = (Math.floor(totaal / 1000) * 1000).toLocaleString('nl-NL');
  let count = 0;
  const tel = function() { count++; return afgerond; };
  html = html.replace(/\d[\d.]*(?=\+ auto's van 6 platforms)/g, tel);
  html = html.replace(/\d[\d.]*(?=\+ advertenties van 6 platforms)/g, tel);
  html = html.replace(/(meer dan )\d[\d.]*(?= advertenties dagelijks bijgewerkt)/, function(m, prefix) { count++; return prefix + afgerond; });
  if (count) {
    fs.writeFileSync(indexPath, html, 'utf-8');
    console.log('  index.html: advertentie-aantal in meta/schema bijgewerkt naar ' + afgerond + '+ (' + count + ' plek(ken))');
  } else {
    console.warn('  index.html: geen advertentie-aantal-tekst gevonden om bij te werken, overgeslagen');
  }
}

function extraheerMerk(titel) {
  if (!titel) return '';
  const lower = titel.toLowerCase();
  for (const m of Object.keys(MERKEN_DISPLAY)) {
    if (lower.startsWith(m + ' ') || lower === m) return MERKEN_DISPLAY[m];
  }
  return cap(titel.split(' ')[0]);
}

function getStats(filtered) {
  const prijzen = filtered.filter(a => a.prijs).map(a => a.prijs).sort((a, b) => a - b);
  const kms     = filtered.filter(a => a.km).map(a => a.km).sort((a, b) => a - b);
  return {
    gemPrijs: prijzen.length ? Math.round(prijzen.reduce((s, v) => s + v, 0) / prijzen.length) : null,
    medPrijs: prijzen.length ? prijzen[Math.floor(prijzen.length / 2)] : null,
    medKm:    kms.length    ? kms[Math.floor(kms.length / 2)] : null,
    goedkoop: filtered.filter(a => a.prijs).reduce((m, a) => (!m || a.prijs < m.prijs) ? a : m, null),
  };
}

// Merk -> Wikidata-item, voor sameAs in de Brand-markup. Zo weten zoek- en
// AI-machines dat /occasions/xpeng/ over het automerk Xpeng gaat. Alleen
// ID's die met de hand in Wikidata zijn nagekeken; aanvullen mag, gokken niet.
const MERK_WIKIDATA = {
  'xpeng': 'Q63035278',
  'omoda': 'Q118646009',
  'jaecoo': 'Q124255702',
};
function merkBrandSchema(merkSlug, naam) {
  const b = { '@type': 'Brand', 'name': naam };
  if (merkSlug && MERK_WIKIDATA[merkSlug]) b.sameAs = 'https://www.wikidata.org/wiki/' + MERK_WIKIDATA[merkSlug];
  return b;
}

// Dunne pagina's (weinig aanbod en geen eigen tekst) krijgen noindex,follow:
// bereikbaar voor bezoekers en interne links, maar niet in de index en niet in
// de sitemap. Ze gaan vanzelf de index in zodra het aanbod groeit of er een
// MERK_TIPS/MERK_INTRO/MODEL_INTRO-tekst bij komt.
const MIN_INDEX_COUNT = 10;
const NOINDEX_PATHS = new Set();

// Prijzen per model op de merkpagina. Merkpagina's ranken in Search Console
// slecht (positie ~46) terwijl de marktanalyse-pagina's op ~10 staan: een
// lijst auto's heeft iedere concurrent, de cijfers per model niet. Alleen
// modellen met een eigen modelpagina (die bestaan dus ook in /marktanalyse/).
const MIN_TABEL_PRIJS = 500; // lagere vraagprijzen zijn vrijwel altijd schade-, onderdelen- of lokprijzen
function mediaanVan(arr) { const s = arr.slice().sort(function(a, b){ return a - b; }); return s.length ? s[Math.floor(s.length / 2)] : null; }
function modelPrijsRijen(groepen) {
  return (groepen || []).slice().sort(function(a, b){ return b.items.length - a.items.length; }).map(function(g) {
    // Lease-overnames staan met een maandbedrag als prijs in de data.
    const prijzen = g.items.filter(function(a){ return a.prijs >= MIN_TABEL_PRIJS && !/lease|overname/i.test(a.titel || ''); })
      .map(function(a){ return a.prijs; }).sort(function(a, b){ return a - b; });
    if (prijzen.length < 2) return null;
    // Instapprijs: bij 20+ advertenties het 5e percentiel, zodat één sloopauto
    // of lokprijs niet de "vanaf"-prijs in tabel en meta-description bepaalt.
    const instap = prijzen.length >= 20 ? prijzen[Math.floor(prijzen.length * 0.05)] : prijzen[0];
    return {
      slug: g.slug, naam: g.naam, aantal: g.items.length,
      vanaf: instap, mediaan: mediaanVan(prijzen),
      jaar: mediaanVan(g.items.map(function(a){ return a.jaar; }).filter(Boolean)),
      km: mediaanVan(g.items.map(function(a){ return a.km; }).filter(Boolean)),
    };
  }).filter(Boolean);
}
function modelPrijsTabelHtml(merkSlug, merkName, rijen) {
  if (rijen.length < 2) return '';
  const goedkoopst = rijen.slice().sort(function(a, b){ return a.mediaan - b.mediaan; })[0];
  const duurst = rijen.slice().sort(function(a, b){ return b.mediaan - a.mediaan; })[0];
  return '<section class="model-tabel" aria-label="Prijzen per model">' +
    '<h2>Wat kost een tweedehands ' + merkName + '? Prijzen per model</h2>' +
    '<p>Van de ' + rijen.length + ' meest aangeboden ' + merkName + '-modellen is de ' + escHtml(goedkoopst.naam) + ' het goedkoopst, met een mediaanprijs van &euro; ' + fmt(goedkoopst.mediaan) +
    (duurst.slug !== goedkoopst.slug ? '. De ' + escHtml(duurst.naam) + ' is het duurst: de helft vraagt meer dan &euro; ' + fmt(duurst.mediaan) : '') + '.</p>' +
    '<div class="tabel-scroll"><table><thead><tr><th>Model</th><th>Aanbod</th><th>Instapprijs</th><th>Mediaanprijs</th><th>Mediaan bouwjaar</th><th>Mediaan km</th></tr></thead><tbody>' +
    rijen.map(function(r) {
      return '<tr><td><a href="/occasions/' + merkSlug + '/' + r.slug + '/">' + escHtml(r.naam) + '</a></td><td>' + r.aantal + '</td><td>&euro; ' + fmt(r.vanaf) + '</td><td><a href="/marktanalyse/' + merkSlug + '/' + r.slug + '/">&euro; ' + fmt(r.mediaan) + '</a></td><td>' + (r.jaar || '–') + '</td><td>' + (r.km ? fmt(r.km) + ' km' : '–') + '</td></tr>';
    }).join('') +
    '</tbody></table></div>' +
    '<p class="tabel-noot">Instapprijs: bij 20 of meer advertenties zit 5% van het aanbod hieronder, anders de goedkoopste advertentie (lease-overnames en prijzen onder &euro; ' + fmt(MIN_TABEL_PRIJS) + ' tellen niet mee). Mediaan: de helft van het aanbod zit eronder. Klik op een mediaanprijs voor het prijsverloop en de afschrijving van dat model.</p>' +
    '</section>';
}

function buildPage({ merkSlug, modelSlug, modelNaam, filtered, listings, modelGroepen }) {
  const merkName  = merkSlug  ? slugToDisplay(merkSlug)  : 'Alle merken';
  const modelName = modelSlug ? (modelNaam || cap(modelSlug)) : null;
  const { gemPrijs, medPrijs, medKm, goedkoop } = getStats(filtered);
  const canonicalPath = merkSlug
    ? (modelSlug ? '/occasions/' + merkSlug + '/' + modelSlug + '/' : '/occasions/' + merkSlug + '/')
    : '/occasions/';
  const pageTitle = modelName
    ? 'Tweedehands ' + merkName + ' ' + modelName + ' kopen: ' + fmt(filtered.length) + ' occasions | Carkijker'
    : merkSlug
      ? 'Tweedehands ' + merkName + ' kopen: ' + fmt(filtered.length) + ' occasions | Carkijker'
      : 'Tweedehands auto kopen: ' + fmt(listings.length) + ' occasions van 6 platforms | Carkijker';
  const tabelRijen = (merkSlug && !modelSlug) ? modelPrijsRijen(modelGroepen) : [];
  const topRijen = tabelRijen.slice(0, 3);
  const metaDesc = topRijen.length >= 2
    ? fmt(filtered.length) + ' tweedehands ' + merkName + '-occasions van 6 sites naast elkaar. ' +
      topRijen.map(function(r){ return r.naam + ' vanaf &euro; ' + fmt(r.vanaf); }).join(', ') +
      '. Per model de mediaanprijs en km-stand, per auto een dealscore.'
    : [
    filtered.length + ' tweedehands ' + merkName + (modelName ? ' ' + modelName : '') + ' occasions.',
    gemPrijs ? 'Gemiddelde vraagprijs: EUR ' + fmt(gemPrijs) + '.' : '',
    medKm    ? 'Mediaan km-stand: ' + fmt(medKm) + ' km.' : '',
    'Dagelijks bijgewerkt van 6 platforms, waaronder Marktplaats en AutoScout24.',
  ].filter(Boolean).join(' ');
  const modelTabel = modelPrijsTabelHtml(merkSlug, merkName, tabelRijen);

  const schemaItems = filtered.slice(0, 12).map(function(a, i) {
    const item = {
      '@type': 'Car', 'name': a.titel || merkName,
      'brand': merkBrandSchema(merkSlug, a.merk || merkName),
      'offers': { '@type': 'Offer', 'price': a.prijs, 'priceCurrency': 'EUR', 'availability': 'https://schema.org/InStock' },
    };
    if (a.url)         item.offers.url = a.url;
    if (a.jaar)        item.vehicleModelDate = String(a.jaar);
    if (a.km)          item.mileageFromOdometer = { '@type': 'QuantitativeValue', value: a.km, unitCode: 'KMT' };
    if (a.brandstof)   item.fuelType = a.brandstof;
    if (a.transmissie) item.vehicleTransmission = a.transmissie;
    return { '@type': 'ListItem', position: i + 1, item: item };
  });
  const schema = { '@context': 'https://schema.org', '@type': 'ItemList', 'name': pageTitle, 'numberOfItems': filtered.length, 'itemListElement': schemaItems };
  if (merkSlug) schema.about = merkBrandSchema(merkSlug, merkName);
  const bcItems = [
    { '@type': 'ListItem', position: 1, name: 'Carkijker', item: SITE_ORIGIN + '/' },
    { '@type': 'ListItem', position: 2, name: 'Occasions',       item: SITE_ORIGIN + '/occasions/' },
  ];
  if (merkSlug) bcItems.push({ '@type': 'ListItem', position: 3, name: merkName, item: SITE_ORIGIN + '/occasions/' + merkSlug + '/' });
  if (modelSlug) bcItems.push({ '@type': 'ListItem', position: 4, name: modelName, item: SITE_ORIGIN + '/occasions/' + merkSlug + '/' + modelSlug + '/' });
  const bcSchema = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: bcItems };

  // Stat-blokken linken naar het aanbod verderop op dezelfde pagina -- "Goedkoopste"
  // gaat direct naar die specifieke advertentie. De prijs/km-gemiddeldes linken
  // naar de Marktanalyse-modal op de homepage (voorgeselecteerd op dit merk via
  // ?markt=, zie urlNaarMarkt() in index.html), want die geeft meer context dan
  // simpelweg naar de al zichtbare kaarten scrollen.
  // Model apart toevoegen o.b.v. het échte modelveld (niet de url-slug) --
  // urlNaarMarkt() in index.html matcht ?model= case-insensitief tegen de
  // werkelijke optiewaarden van de #mModel-select (gevuld uit a.model), dus
  // moet exact overeenkomen met wat er in de data staat, niet met de
  // (soms afwijkend geslugificeerde) url-vorm.
  const modelVeld = modelSlug && filtered.length ? filtered[0].model : null;
  // Op model-niveau bestaat er sinds kort een echte, statische marktanalyse-
  // pagina (zie buildMarktPage()) -- daar wijst dit dan naar toe i.p.v. naar
  // de JS-gerenderde /?markt=-modal (die o.a. daarom een dunne, niet-
  // indexeerbare query-string-URL was op alle 428 merk/model-pagina's, de
  // grootste bron van dat probleem tot nu toe). Op merk-niveau (geen model)
  // bestaat zo'n statische pagina niet -- daar blijft de modal-link over,
  // met rel="nofollow" zodat dat in elk geval geen crawl-budget meer kost.
  const marktHref = modelSlug
    ? '/marktanalyse/' + merkSlug + '/' + modelSlug + '/'
    : '/?markt=' + (merkSlug ? encodeURIComponent(merkSlug) : '');
  const marktRel = modelSlug ? '' : ' rel="nofollow"';
  const trend = modelSlug ? berekenTrendVoorPagina(filtered) : null;
  // Afschrijvingscurve: dealScore v2 in scrape.js zet afschrijvingJaar/afschrijvingKm
  // al op elke advertentie die met de bouwjaar+km-regressie is gescoord (zelfde
  // regressie per merk+model, dus elke advertentie in deze groep heeft identieke
  // waarden -- de eerste met beide velden volstaat).
  const afschrijving = modelSlug ? (filtered.find(a => a.afschrijvingJaar && a.afschrijvingKm) || null) : null;
  const statsHtml = '<div class="stats-grid">' +
    (filtered.length ? '<a href="#aanbod" class="stat"><span class="stat-lbl">Aanbod</span><strong>' + filtered.length + ' occasions</strong></a>' : '') +
    (gemPrijs ? '<a href="' + marktHref + '"' + marktRel + ' class="stat"><span class="stat-lbl">Gem. vraagprijs</span><strong>&euro; ' + fmt(gemPrijs) + '</strong></a>' : '') +
    (medPrijs ? '<a href="' + marktHref + '"' + marktRel + ' class="stat"><span class="stat-lbl">Mediaanprijs</span><strong>&euro; ' + fmt(medPrijs) + '</strong></a>' : '') +
    (medKm    ? '<a href="' + marktHref + '"' + marktRel + ' class="stat"><span class="stat-lbl">Mediaan km</span><strong>' + fmt(medKm) + ' km</strong></a>' : '') +
    (goedkoop ? '<a href="' + (goedkoop.url ? escHtml(outUrl(goedkoop.url, goedkoop.bron)) : '#aanbod') + '"' + (goedkoop.url ? ' target="_blank" rel="noopener noreferrer" data-out data-bron="' + escHtml(goedkoop.bron || '') + '" data-merk="' + escHtml(goedkoop.merk || '') + '" data-prijs="' + (goedkoop.prijs || '') + '"' : '') + ' class="stat"><span class="stat-lbl">Goedkoopste</span><strong>&euro; ' + fmt(goedkoop.prijs) + (goedkoop.jaar ? ' (' + goedkoop.jaar + ')' : '') + '</strong></a>' : '') +
    '</div>';

  let merkLinks = '';
  let stedenLinks = '';
  if (!merkSlug) {
    const mc = {};
    listings.forEach(function(a) { const m = (a.merk||'').toLowerCase().trim(); if (m) mc[m] = (mc[m]||0)+1; });
    // Geen slice(0,16) meer -- dit is de /occasions/-hub, de belangrijkste
    // interne-linkbron naar de merk-pagina's. Zie updateHomepageMerkenLinks()
    // hierboven voor dezelfde overweging op de homepage.
    // e[0] is de rauwe merknaam -- slugifyMerk() voor de href, zelfde reden
    // als updateHomepageMerkenLinks() hierboven (Google Search Console
    // "Page with redirect"-fix, sep '26).
    merkLinks = Object.entries(mc).filter(function(e){return e[1]>=MIN_MERK_COUNT;}).sort(function(a,b){return b[1]-a[1];})
      .map(function(e){var slug=slugifyMerk(e[0]);return '<a href="/occasions/'+slug+'/" class="model-link">'+slugToDisplay(slug)+' <span>('+e[1]+')</span></a>';}).join('');
    // Steden-pagina's (STEDEN, verderop in dit bestand) hadden tot nu toe
    // helemaal geen interne link vanaf welke hub dan ook -- alleen bereikbaar
    // via sitemap.xml. STEDEN is op module-niveau gedefinieerd en al
    // geïnitialiseerd tegen de tijd dat buildPage() daadwerkelijk aangeroepen
    // wordt (zie main-generatielus verderop), dus veilig om hier te gebruiken
    // ondanks dat de const-declaratie verderop in het bestand staat.
    stedenLinks = Object.entries(STEDEN)
      .map(function(e){return '<a href="/occasions/'+e[0]+'/" class="model-link">'+e[1].naam+'</a>';}).join('');
  }
  let modelLinks = '';
  if (merkSlug && !modelSlug) {
    const mc = {}, namen = {}, prefixen = new Set();
    filtered.forEach(function(a){
      const words = (a.titel||'').toLowerCase().split(' ');
      if (words.length>1 && /^\d+$/.test(words[1]) && a.model && slugifyModel(a.model) === words[1]) {
        // Numeriek model dat de scraper herkent (Peugeot 208, Omoda 5): zie main().
        mc[words[1]]=(mc[words[1]]||0)+1; namen[words[1]]=a.model; return;
      }
      if (words.length>1){const m=words[1];if(m&&m.length>1&&!/^\d+$/.test(m)){
        // Zelfde regel als bij het aanmaken van de modelpagina's (zie main()):
        // modellen van twee woorden krijgen hun volledige slug.
        const ms = a.model ? slugifyModel(a.model) : '';
        if (ms && ms.indexOf(m + '-') === 0) { mc[ms]=(mc[ms]||0)+1; namen[ms]=a.model; prefixen.add(m); }
        else mc[m]=(mc[m]||0)+1;
      }}
    });
    schrapKalePrefixen(mc, prefixen);
    modelLinks = Object.entries(mc).filter(function(e){return e[1]>=MIN_MODEL_COUNT;}).sort(function(a,b){return b[1]-a[1];}).slice(0,MAX_MODELS)
      .map(function(e){return '<a href="/occasions/'+merkSlug+'/'+e[0]+'/" class="model-link">'+escHtml(namen[e[0]]||cap(e[0]))+' <span>('+e[1]+')</span></a>';}).join('');
  }

  const cards = filtered.slice(0,24).map(function(a){ return renderAutoCard(a, merkName); }).join('');


  const MODEL_INTRO = {
    "bmw|3-serie": "De BMW 3 Serie heeft een groot tweedehandsaanbod en staat bekend om zijn directe besturing. Check voor aankoop de onderhoudshistorie, het koelsysteem en de remdikte, en controleer of de grote beurt bij 60.000 of 90.000 km is uitgevoerd.",
    "bmw|5-serie": "De BMW 5 Serie is een ruime, stille auto voor lange snelwegritten. De 8-traps ZF-automaat gaat bij goed onderhoud lang mee; vraag naar de volledige servicehistorie bij een BMW-dealer.",
    "audi|a4": "De Audi A4 heeft een stil interieur en een degelijke afwerking. Kies bij voorkeur een exemplaar met volledige dealerhistorie.",
    "audi|a6": "De Audi A6 is een comfortabele grote sedan die tweedehands vaak scherp geprijsd staat. Het quattro-systeem is robuust; laat bij hogere kilometerstanden wel het voordifferentieel controleren. Heeft de auto luchtvering, kijk daar dan extra goed naar, want reparatie is duur.",
    "volkswagen|golf": "De Golf is de meest verkochte occasion van Nederland. Onderdelen zijn overal verkrijgbaar, het onderhoud is voorspelbaar en de restwaarde blijft hoog. Bij een Golf 6 met 1.2 of 1.4 TSI kan de distributieketting uitrekken.",
    "volkswagen|polo": "De Volkswagen Polo is zuinig en goedkoop in onderhoud. De generatie vanaf 2017 (MK6) is op kwaliteit en veiligheid een duidelijke stap vooruit. Check de APK-status en vraag naar de beurthistorie: een Polo met complete papieren verkoop je later makkelijker door.",
    "mercedes-benz|c-klasse": "De Mercedes C-Klasse (W205, 2014-2021) is ruim tweedehands verkrijgbaar. Het infotainmentsysteem heeft soms een software-update nodig. Vraag bij aankoop om de volledige servicehistorie: beurten bij een officiële dealer houden de restwaarde op peil.",
    "mercedes-benz|e-klasse": "De Mercedes E-Klasse is stil, ruim en goed gedempt op de snelweg. Luchtvering is optioneel; is die aanwezig, check dan de compressor op slijtage (een ongelijke rijhoogte is een teken). In oudere bouwjaren werkt Apple CarPlay prettiger dan het ingebouwde navigatiesysteem.",
    "ford|focus": "De Ford Focus is ruim, betaalbaar en goedkoop in onderhoud. Zoek je een automaat, kies dan een exemplaar vanaf 2018 met de 8-traps automaat. Een handgeschakelde benzineversie heeft geen van de bekende bakproblemen.",
    "toyota|corolla": "De Toyota Corolla Hybrid (E210, vanaf 2019) heeft weinig bekende problemen, en defecten aan de hybride-accu zijn zeldzaam. Controleer wel de remschijven: een hybride remt grotendeels op de elektromotor, waardoor de schijven weinig gebruikt worden en kunnen roesten.",
    "renault|megane": "De Renault Megane rijdt comfortabel en is ruimer dan hij eruitziet. De EDC-automaat in benzineversies tot 2017 kan schokkerig schakelen als hij koud is; test dat tijdens de proefrit. Ook de elektronica is een aandachtspunt, dus vraag om een recente storingsuitlezing.",
    "honda|prelude": "Het Prelude-aanbod bestaat uit twee groepen: youngtimers uit de jaren 80 en 90 en de hybride coupé waarmee de naam in 2025 terugkwam. De sterkste versies van de 4e en 5e generatie (1992-2001) hebben de 2.2 VTEC-motor (H22), die van nature wat olie verbruikt; controleer het peil en vraag hoe vaak er bijgevuld wordt. Kijk bij alle oudere exemplaren naar roest op de achterwielkasten en dorpels, en test bij vierwielbesturing (4WS) of de achterwielen meesturen.",
    "opel|astra": "De Opel Astra K (2015-2021) biedt veel ruimte voor zijn prijs. Roest op de wielkasten bij exemplaren uit 2016-2017 is een bekende zwakte. Vraag naar de status van de distributie en laat bij twijfel een ANWB- of BOVAG-keuring doen."
  }

const MERK_INTRO = {
  "volkswagen": "Volkswagen is het bestverkochte occasionmerk van Nederland. Onderdelen zijn goedkoop en er is voor elk budget een model. Let bij DSG-bakken op regelmatige olieverversing en controleer bij TDI-diesels of de 60.000-km-beurt is gedaan.",
  "bmw": "Bij een tweedehands BMW is de onderhoudshistorie het belangrijkste document; laat die checken bij een BMW-dealer. Let bij de N20- en N26-motoren op de distributieketting en controleer de bodem op roest bij exemplaren ouder dan 8 jaar. Onderdelen zijn in Nederland goed verkrijgbaar.",
  "audi": "Controleer bij Audi-diesels (TDI) met distributieriem, zoals de A4 en A6 van voor 2015, altijd of de riem op tijd is vervangen. Quattro-vierwielaandrijving gaat lang mee, maar vraagt extra onderhoud aan koppeling en differentieelolie.",
  "mercedes-benz": "Mercedes-motoren rijden met goed onderhoud vaak honderdduizenden kilometers. Let bij oudere C- en E-Klassen op roest rond de spatborden, controleer bij diesels het AdBlue-niveau en vraag de servicehistorie op uit XENTRY, het dealersysteem van Mercedes.",
  "toyota": "De hybrides van Toyota (Yaris, Corolla, RAV4) hebben weinig bekende structurele gebreken en halen vaak hoge kilometerstanden. Kijk naast de onderhoudshistorie vooral naar banden en remmen.",
  "ford": "Ford rijdt goed voor een scherpe prijs. De 1.0 EcoBoost is zuinig, maar gevoelig voor oververhitting: controleer het koelsysteem. Voor de Focus en Fiesta zijn onderdelen en garages overal te vinden.",
  "opel": "De Astra en Corsa staan volop te koop en zijn goedkoop in onderhoud. Let bij oudere Opels op roest rond de wielkasten. Het dealernetwerk is groot.",
  "seat": "SEAT gebruikt dezelfde platforms en motoren als Volkswagen en Skoda, met een sportiever uiterlijk en meestal een lagere prijs. Onderdelen zijn goedkoop en overal verkrijgbaar. Controleer bij DSG-bakken of de service op tijd is gedaan.",
  "skoda": "Skoda gebruikt Volkswagen-techniek en is meestal goedkoper dan de vergelijkbare Volkswagen. De Octavia is een van de ruimste gezinsauto's in zijn klasse en heeft een hoge inruilwaarde.",
  "peugeot": "Peugeot legt de nadruk op rijcomfort en interieurdesign. De 308 en 3008 zijn populaire occasions met een modern infotainmentsysteem. Vraag bij automaten (EAT8) naar de servicehistorie en controleer bij diesels met hoge kilometerstanden het roetfilter.",
  "renault": "Renault biedt veel ruimte voor weinig geld. De Clio en Megane zijn betaalbare compacte auto's, de Kadjar en Captur populaire cross-overs. Controleer bij TCe-turbomotoren de distributieketting en vraag bij elektrische modellen (Zoe) naar de accustatus en of de accu gehuurd of gekocht is.",
  "honda": "Honda-motoren staan bekend om hun lange levensduur: een Civic of Jazz haalt met goed onderhoud vaak 250.000 km. Controleer bij oudere benzinemotoren de distributieriem (afhankelijk van het model) en let op de remmen bij weinig gebruikte stadsauto's.",
  "mazda": "Mazda geldt na Toyota als een van de betrouwbaarste Japanse merken. De Mazda3 en CX-5 scoren goed in tevredenheidsonderzoeken en de SkyActiv-motoren zijn zuinig en robuust. Controleer de carrosserie op lichte corrosie bij occasions uit kustprovincies.",
  "hyundai": "Hyundai deelt veel techniek met Kia. De i30 en Tucson zijn populaire occasions met een groot servicenetwerk. Controleer bij hybride en elektrische versies de staat van de accu.",
  "kia": "Kia biedt veel auto voor het geld. De Ceed en Sportage zijn praktische gezinsauto's; de EV6 is de bekendste elektrische Kia op de occasionmarkt.",
  "volvo": "Volvo staat al jaren bovenaan in veiligheidstests, en dat zie je terug in de restwaarde. Luchtvering bij de V90 en XC60 is comfortabel maar duur bij lekkage; controleer de rijhoogte bij een koude motor.",
  "tesla": "Een tweedehands Tesla beoordeel je grotendeels via het eigen scherm: laadhistorie en actueel accubereik staan in de auto. Let bij oudere Model S en X op de MCU-versie (MCU1 is trager dan MCU2) en vraag naar de Autopilot-hardwareversie als je die functie wilt gebruiken.",
  "mini": "De MINI deelt zijn platform met de BMW 1-serie en stuurt scherp en direct, maar de vering is stug op grote velgen. De 1.5 turbomotor (Cooper, vanaf 2014) is zuinig maar kan bij hoge kilometerstanden olie verbruiken; vraag naar recente olieverversingen. Bij intensief stadsgebruik is de Steptronic-automaat robuuster dan een handbak.",
  "fiat": "De sterkste troef van een tweedehands Fiat is de prijs: de 500 en Panda zijn goedkoop in aanschaf en onderhoud. De TwinAir-motor rijdt leuk, maar heeft tijdige olieverversing nodig; laat exemplaren zonder aantoonbare beurthistorie staan. Bij auto's ouder dan 8 jaar is roest aan portieren en wielkasten een bekend aandachtspunt.",
  "porsche": "Porsche-occasions houden hun waarde beter dan vrijwel elk ander merk, mits goed onderhouden. Laat vóór aankoop altijd een gespecialiseerde Porsche-keuring doen.",
  "dacia": "Dacia gebruikt Renault-techniek tegen een lagere prijs. De Sandero en Duster zijn eenvoudig van opzet, met weinig elektronica die kan haperen. Onderdelen zijn goedkoop, maar het dealernetwerk is kleiner dan dat van Renault: check vooraf hoe ver de dichtstbijzijnde garage is.",
  "citroen": "Citroën kiest voor comfort boven sportiviteit: de C4 en C5 Aircross hebben een zachte vering die op lange ritten prettig is. Let bij oudere modellen met hydropneumatische vering op lekkende bollen (duur); nieuwere modellen met PHC-vering zijn eenvoudiger te onderhouden. Vraag bij PureTech-motoren altijd wanneer de distributieriem is vervangen.",
  "polestar": "Polestar is het elektrische zustermerk van Volvo en deelt platform en accutechniek. Controleer bij de Polestar 2 het actuele accubereik via de app en vraag naar de status van de batterijgarantie (8 jaar of 160.000 km), die overdraagbaar is. Functies als Google-diensten en het Plus Pack verschillen per bouwjaar; check dat voor aankoop.",
  "suzuki": "Suzuki heeft lage onderhoudskosten en scoort hoog in betrouwbaarheidsvergelijkingen van Japanse merken. De Swift en Vitara rijden zuinig en zijn technisch eenvoudig, wat reparaties na de garantieperiode betaalbaar houdt. Het 12V-mildhybridesysteem (vanaf 2020) geeft weinig problemen; controleer bij oudere benzinemodellen met hoge kilometerstanden wel de distributieketting.",
  "mitsubishi": "Mitsubishi-occasions zijn technisch eenvoudig en gaan lang mee. De Outlander PHEV is populair; laat bij dit model altijd een uitleesrapport maken van het hoogspanningsaccupakket en van de samenwerking tussen beide motoren. De ASX en Space Star zijn mechanisch simpel en goedkoop in onderhoud.",
  "alfa": "Een Alfa Romeo stuurt directer dan de meeste Duitse concurrenten. De Giulia en Stelvio met de 2.0 turbomotor zijn krachtig, maar hebben stipt onderhoud nodig; vraag altijd om de volledige dealerhistorie. Bij vroege bouwjaren is de elektronica, vooral het infotainmentsysteem, een bekend aandachtspunt: test alle functies tijdens de proefrit.",
  "alfa-romeo": "Een Alfa Romeo stuurt directer dan de meeste Duitse concurrenten. De Giulia en Stelvio met de 2.0 turbomotor zijn krachtig, maar hebben stipt onderhoud nodig; vraag altijd om de volledige dealerhistorie. Bij vroege bouwjaren is de elektronica, vooral het infotainmentsysteem, een bekend aandachtspunt: test alle functies tijdens de proefrit.",
  "jeep": "Een Jeep-occasion in Nederland is meestal een Renegade of Compass, allebei compacte SUV's. De 1.3 turbomotor (vanaf 2019) is betrouwbaarder dan de oudere 1.4 MultiAir; vraag naar het bouwjaar van de motor, niet alleen van de auto. Test bij 4x4-versies met Selec-Terrain het systeem tijdens de proefrit, want reparatie is duur.",
  "nissan": "De Qashqai is een van de bestverkochte auto's in zijn segment. Luister bij de CVT-automaat (voor 2017) tijdens het optrekken naar een zoemend of jankend geluid, een bekend aandachtspunt. De Leaf is een goedkope instap in elektrisch rijden, maar check bij oudere accu's (voor 2018, zonder actieve koeling) het actuele accubereik via de Nissan-app of een dealer."
};

  // Merk-specifieke kooptips
  var MERK_TIPS = {"bmw":"Vraag bij een tweedehands BMW naar de BMW Online Service History en controleer of de grote beurten bij 60.000, 90.000 en 120.000 km bij een erkend bedrijf zijn gedaan. Reparaties zijn duur, dus een BOVAG- of ANWB-keuring is bij een BMW het geld waard.","audi":"De 7-traps S tronic in benzineversies van voor 2016 schakelt bij wegrijden soms schokkerig, een bekende klacht. Controleer de 2.0 TFSI op olielekken en vraag naar de staat van de distributieketting. Exemplaren met volledige Audi-dealerhistorie houden hun waarde beter.","volkswagen":"Een Volkswagen-occasion is betrouwbaar als het onderhoud aantoonbaar is. De 7-traps DSG in benzineversies van voor 2015 kan schokkerig schakelen; soms is een software-update of nieuwe koppeling nodig. Bij de 1.4 en 1.8 TSI vraagt de distributieketting boven 150.000 km aandacht. Met volledige beurthistorie halen VW's vaak 250.000 km.","vw":"Een Volkswagen-occasion is betrouwbaar als het onderhoud aantoonbaar is. Let op de 7-traps DSG in benzineversies van voor 2015 (koppelingslijtage) en vraag de beurthistorie op. Goed onderhouden exemplaren halen vaak 250.000 km.","toyota":"Toyota staat al jaren bovenaan in betrouwbaarheidsonderzoeken, en dat zie je terug in de onderhoudskosten. De hybrides (Yaris, Corolla, RAV4) rijden zuinig en hebben weinig ingrijpend onderhoud nodig. De 8-jarige fabrieksgarantie op de hybride-accu gaat bij occasions jonger dan 8 jaar mee naar de nieuwe eigenaar.","volvo":"De 2.0 Drive-E turbomotor (alle modellen na 2014) heeft regelmatig onderhoud aan turbo en koelsysteem nodig; vraag naar recente beurten. Kies bij voorkeur een exemplaar met Volvo-servicehistorie dat niet ouder is dan 10 jaar, want reparaties bij een officiële dealer zijn duur.","mercedes":"Elektrische systemen zoals luchtvering, navigatie en elektrische stoelverstelling zijn bij een tweedehands Mercedes duur om te repareren. Vraag de volledige servicehistorie op en laat vóór aankoop de storingen uitlezen. Modellen van 2015 of jonger hebben duidelijk minder problemen.","mercedes-benz":"Vraag de volledige servicehistorie op en laat vóór aankoop de storingen uitlezen: elektrische systemen zijn bij een defect duur om te repareren. Modellen van 2015 of jonger zijn duidelijk betrouwbaarder.","ford":"Ford-occasions zijn scherp geprijsd en onderdelen zijn overal verkrijgbaar. Vermijd de 6-traps PowerShift-automaat in Focus en Fiesta van voor 2018: koppelingsslijtage bij lage kilometerstanden is een veelgehoorde klacht. Een handbak of een recentere automaat is veiliger.","renault":"De Zoe is populair als occasion, maar check hoe de accu geregeld is: bij vroege modellen (2013-2016) werd de accu vaak gehuurd. Zorg dat dat contract is afgekocht, of vraag naar de maandelijkse huurkosten. Benzine- en dieselversies van Clio, Megane en Kadjar zijn betrouwbaar bij aantoonbaar onderhoud.","opel":"Opel is scherp geprijsd. Controleer bij exemplaren van voor 2018 de wielkasten en dorpels op roest. Onderdelen zijn goed verkrijgbaar en niet duur. Bij een Opel ouder dan 6 jaar is een onafhankelijke keuring sterk aan te raden.","kia":"Kia geeft 7 jaar fabrieksgarantie, en die gaat over op de volgende eigenaar. Laat bij aankoop in het Kia-systeem opzoeken hoeveel garantie er nog resteert; dat maakt de auto later ook makkelijker te verkopen.","hyundai":"Hyundai geeft 5 jaar fabrieksgarantie die overdraagbaar is: check bij aankoop hoeveel er nog over is. Voor elektrische modellen zoals de Ioniq 5 en Kona Electric groeit de tweedehandsmarkt; controleer het actuele accubereik via de Hyundai BlueLink-app.","tesla":"Kies een Model 3 of Model Y met minimaal 85% accucapaciteit en controleer of de 8-jarige accugarantie nog loopt; die is overdraagbaar. Model 3 en Model Y hebben het minste onderhoud nodig.","xpeng":"Xpeng verkoopt in Nederland via een agentuurmodel met Emil Frey als verkoop- en servicepartner. De standaard fabrieksgarantie is 5 jaar of 120.000 km; sommige G6-, G9- en P7-exemplaren kregen bij introductie 7 jaar of 160.000 km mee, dus vraag na wat er voor deze auto geldt. Op de accu zit doorgaans 8 jaar of 160.000 km. Vraag bij een occasion om een recent SOH-rapport (State of Health): veel aanbieders noemen het al in de titel, en onder 90% hoort dat terug te komen in de prijs.","omoda":"Omoda (een merk van Chery) is sinds 2025 in Nederland te koop. Op elke Omoda zit 7 jaar of 150.000 km fabrieksgarantie, en de aandrijfaccu heeft 8 jaar of 160.000 km. Die garantie gaat over op de volgende eigenaar. De Omoda 5 bestaat volledig elektrisch (EV) en als hybride (SHS-H); controleer dus welke aandrijving je koopt, want de prijzen lopen flink uiteen.","jaecoo":"Jaecoo is het SUV-merk van Chery en kwam in augustus 2025 naar Nederland, met de Jaecoo 7 als plug-inhybride. Er zit 7 jaar of 150.000 km fabrieksgarantie op en 8 jaar of 160.000 km op de accu. Omdat het merk zo nieuw is, zijn de meeste occasions demo- of voorraadauto's: vergelijk ze met de nieuwprijs.","zeekr":"Zeekr is het elektrische premiummerk van Geely, het concern achter Volvo en Polestar. De Zeekr X deelt zijn SEA-platform met de Volvo EX30. Het aanbod bestaat vooral uit bijna nieuwe demo- en voorraadauto's; vergelijk de vraagprijs daarom met de actuele nieuwprijs. De garantievoorwaarden verschillen per bouwjaar: vraag bij Zeekr na wat er voor dit chassisnummer nog loopt, en vraag om een recent SOH-rapport van de accu.","genesis":"Genesis is het premiummerk van Hyundai. De elektrische GV60 staat op hetzelfde E-GMP-platform als de Hyundai Ioniq 5 en de Kia EV6, dus accu en laadtechniek zijn bekend terrein. Genesis werkt in Nederland met een klein aantal servicepunten in plaats van een dealernet: kijk waar de dichtstbijzijnde zit en vraag of het onderhoudspakket van de eerste eigenaar meegaat naar jou.","ferrari":"Bij een tweedehands Ferrari weegt de papierwinkel zwaar in de prijs: een compleet onderhoudsboekje met stempels van een officiële Ferrari-dealer houdt de restwaarde op peil. V8's tot en met de 360 Modena hebben distributieriemen die ook bij weinig kilometers op tijd vervangen moeten worden; vraag de factuur van de laatste riemwissel. Bij de F1-robotbak (360, F430) is de koppeling een slijtagedeel, en een dealer kan het slijtagepercentage uitlezen. Voor auto's tot 15 jaar oud biedt Ferrari met Power15 een verlengde garantie, als de auto een keuring doorstaat.","porsche":"Bij de 911 met M96/M97-motor zijn het IMS-lager en de RMS-afdichting bekende aandachtspunten. Vraag bij een Macan met PDK-bak naar de laatste olieservice."};
  var kooptip = merkSlug ? MERK_TIPS[merkSlug] || '' : '';
  var modelIntro = (merkSlug && modelSlug) ? (MODEL_INTRO[merkSlug+'|'+modelSlug] || '') : '';
  var merkIntro = (merkSlug && !modelSlug) ? (MERK_INTRO[merkSlug] || '') : '';
  const dunnePagina = !!merkSlug && filtered.length < MIN_INDEX_COUNT && !kooptip && !modelIntro && !merkIntro;
  if (dunnePagina) NOINDEX_PATHS.add(canonicalPath.slice(1));

  const geoText = merkSlug && filtered.length > 0
    ? '<section class="geo-section" aria-label="Marktinformatie '+merkName+'">' +
      '<h2>Tweedehands '+merkName+(modelName?' '+modelName:'')+' kopen: aandachtspunten en prijzen</h2>' +
      ((modelIntro||merkIntro) ? '<div class="model-intro-blok"><p>'+(modelIntro||merkIntro)+'</p></div>' : '') +
      (kooptip ? '<p class="kooptip">'+kooptip+'</p>' : '') +
      '<h3 style="font-size:.9rem;margin-top:.75rem;margin-bottom:.3rem">Actuele marktdata</h3>' +
      '<p>Op basis van <strong>'+filtered.length+' actuele advertenties</strong> is de gemiddelde vraagprijs van een tweedehands '+merkName+(modelName?' '+modelName:'')+' <strong>&euro; '+(gemPrijs?fmt(gemPrijs):'onbekend')+'</strong>. De mediaanprijs (de helft van de occasions is goedkoper) ligt op &euro; '+(medPrijs?fmt(medPrijs):'onbekend')+'. De mediaan kilometerstand is '+(medKm?fmt(medKm)+' km':'onbekend')+'. Carkijker vergelijkt dagelijks het aanbod van Marktplaats, AutoScout24, Gaspedaal, ViaBOVAG, AutoTrack en AutoTrader.' +
      (trend ? ' De mediaanprijs is de afgelopen ' + trend.nDagen + ' dagen ' + (trend.delta < 0 ? 'met ' + Math.abs(trend.pct) + '% gedaald' : trend.delta > 0 ? 'met ' + trend.pct + '% gestegen' : 'stabiel gebleven') + ' (van &euro; ' + fmt(Math.round(trend.huidig - trend.delta)) + ' naar &euro; ' + fmt(trend.huidig) + ').' : '') +
      (afschrijving ? ' Op basis van vergelijkbare advertenties (gecorrigeerd voor bouwjaar en kilometerstand) verliest een ' + merkName + (modelName?' '+modelName:'') + ' gemiddeld ongeveer &euro; ' + fmt(afschrijving.afschrijvingJaar) + ' per jaar en &euro; ' + fmt(afschrijving.afschrijvingKm) + ' bij een verdubbeling van de kilometerstand.' : '') +
      '</p>' +
      '<p style="margin-top:.5rem"><a href="/" style="color:#d14413;font-size:.875rem">Bekijk alle '+merkName+' occasions met filters &rarr;</a>' +
      ((CHINA_HUB_ACTIEF && CHINA_MERK_SLUGS.has(merkSlug)) ? ' &nbsp;&middot;&nbsp; <a href="/occasions/'+CHINA_HUB_SLUG+'/" style="color:#d14413;font-size:.875rem">Vergelijk met andere Chinese EV-merken &rarr;</a>' : '') +
      ' &nbsp;&middot;&nbsp; <a href="'+marktHref+'"'+marktRel+' style="color:#d14413;font-size:.875rem">'+(modelSlug?'Volledige marktanalyse'+(trend?' (prijstrend en afschrijving)':''):'Marktanalyse (prijstrend, regiovergelijking en meer)')+' &rarr;</a></p>' +
      '</section>'
    : '';

  // FAQ schema (alleen op merk/model pagina's met voldoende data)
  let faqSchema = null;
  if (merkSlug && filtered.length >= 5) {
    const faqItems = [];
    faqItems.push({
      '@type': 'Question',
      'name': 'Wat kost een tweedehands ' + merkName + (modelName ? ' ' + modelName : '') + ' gemiddeld?',
      'acceptedAnswer': { '@type': 'Answer', 'text': gemPrijs
        ? 'Op basis van ' + filtered.length + ' actuele advertenties is de gemiddelde vraagprijs van een tweedehands ' + merkName + (modelName ? ' ' + modelName : '') + ' op Carkijker EUR ' + fmt(gemPrijs) + '. De mediaanprijs bedraagt EUR ' + (medPrijs ? fmt(medPrijs) : 'onbekend') + '.'
        : 'Er zijn momenteel onvoldoende prijsdata beschikbaar.' }
    });
    if (medKm) faqItems.push({
      '@type': 'Question',
      'name': 'Hoeveel kilometer heeft een tweedehands ' + merkName + (modelName ? ' ' + modelName : '') + ' gemiddeld?',
      'acceptedAnswer': { '@type': 'Answer', 'text': 'De mediaan kilometerstand van tweedehands ' + merkName + (modelName ? ' ' + modelName : '') + ' occasions op Carkijker is ' + fmt(medKm) + ' km, gebaseerd op ' + filtered.filter(function(a){return a.km;}).length + ' advertenties.' }
    });
    faqItems.push({
      '@type': 'Question',
      'name': 'Waar kan ik een tweedehands ' + merkName + (modelName ? ' ' + modelName : '') + ' kopen?',
      'acceptedAnswer': { '@type': 'Answer', 'text': 'Carkijker toont ' + filtered.length + ' tweedehands ' + merkName + (modelName ? ' ' + modelName : '') + ' occasions van Marktplaats, AutoScout24, Gaspedaal, ViaBOVAG, AutoTrack en AutoTrader op één plek. Het aanbod wordt dagelijks bijgewerkt.' }
    });
    if (tabelRijen.length >= 2) {
      const gs = tabelRijen.slice().sort(function(a, b){ return a.mediaan - b.mediaan; });
      faqItems.push({
        '@type': 'Question',
        'name': 'Welk ' + merkName + '-model is tweedehands het goedkoopst?',
        'acceptedAnswer': { '@type': 'Answer', 'text': 'Van de ' + gs.length + ' meest aangeboden ' + merkName + '-modellen op Carkijker heeft de ' + gs[0].naam + ' de laagste mediaanprijs: EUR ' + fmt(gs[0].mediaan) + ' (' + gs[0].aantal + ' advertenties). Daarna volgen de ' + gs[1].naam + ' (EUR ' + fmt(gs[1].mediaan) + ')' + (gs[2] ? ' en de ' + gs[2].naam + ' (EUR ' + fmt(gs[2].mediaan) + ')' : '') + '.' }
      });
    }
    if (trend) faqItems.push({
      '@type': 'Question',
      'name': 'Wordt een tweedehands ' + merkName + (modelName ? ' ' + modelName : '') + ' duurder of goedkoper?',
      'acceptedAnswer': { '@type': 'Answer', 'text': 'De mediaanprijs van een tweedehands ' + merkName + (modelName ? ' ' + modelName : '') + ' op Carkijker is de afgelopen ' + trend.nDagen + ' dagen ' + (trend.delta < 0 ? Math.abs(trend.pct) + '% gedaald' : trend.delta > 0 ? trend.pct + '% gestegen' : 'nagenoeg stabiel gebleven') + ', naar EUR ' + fmt(trend.huidig) + ' nu.' }
    });
    faqSchema = { '@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': faqItems };
  }


  return '<!DOCTYPE html>\n<html lang="nl">\n<head>\n' +
    '  <meta charset="UTF-8">\n' +
    '  <meta name="viewport" content="width=device-width,initial-scale=1">\n' +
    '  ' + GA_SNIPPET + '\n' +
    '  ' + OUT_TRACK_SNIPPET + '\n' +
    '  ' + FOTO_FOUT_SCRIPT + '\n' +
    '  ' + DEAL_TIP_SCRIPT + '\n' +
    '  <title>'+pageTitle+'</title>\n' +
    '  <meta name="description" content="'+metaDesc+'">\n' +
    '  <link rel="canonical" href="'+SITE_ORIGIN+canonicalPath+'">\n' +
    (dunnePagina ? '  <meta name="robots" content="noindex,follow">\n' : '') +
    '  <script type="application/ld+json">'+safeJsonLd(schema)+'<\/script>\n' +
    '  <script type="application/ld+json">'+safeJsonLd(bcSchema)+'<\/script>\n' +
    (faqSchema ? '  <script type="application/ld+json">'+safeJsonLd(faqSchema)+'<\/script>\n' : '') +
    '  <style>' + OCC_STYLE + '<\/style>\n' +
    '</head>\n<body>\n' +
    '  <nav><a href="/" class="logo">Car<span>kijker</span></a><a href="/occasions/">Occasions</a>' +
    (merkSlug ? '<a href="/occasions/'+merkSlug+'/">'+merkName+'</a>' : '') +
    (modelSlug ? '<a href="/occasions/'+merkSlug+'/'+modelSlug+'/">'+modelName+'</a>' : '') +
    '</nav>\n  <div class="container">\n' +
    '  <h1>'+(modelName?merkName+' '+modelName+' occasions':merkSlug?merkName+' occasions':'Tweedehands auto\'s per merk en stad')+'</h1>\n' +
    '  <p class="subtitle">'+filtered.length+' tweedehands '+merkName+(modelName?' '+modelName:'')+' occasions, dagelijks bijgewerkt van Marktplaats, AutoScout24, Gaspedaal, ViaBOVAG, AutoTrack en AutoTrader</p>\n' +
    '  '+statsHtml+'\n' +
    (merkLinks?'  <h2 style="font-size:.95rem;font-weight:700;color:#1a1a2e;margin-bottom:.5rem">Occasions per merk</h2>\n  <div class="model-nav">'+merkLinks+'</div>\n':'') +
    ((!merkSlug && CHINA_HUB_ACTIEF) ? '  <p style="margin:-.25rem 0 1rem;font-size:.875rem"><a href="/occasions/'+CHINA_HUB_SLUG+'/" style="color:#d14413">Tweedehands Chinese elektrische auto\'s: BYD, MG, Xpeng en meer &rarr;</a></p>\n' : '') +
    (stedenLinks?'  <h2 style="font-size:.95rem;font-weight:700;color:#1a1a2e;margin-bottom:.5rem">Occasions per stad</h2>\n  <div class="model-nav">'+stedenLinks+'</div>\n':'') +
    (modelLinks?'  <div class="model-nav">'+modelLinks+'</div>\n':'') +
    (modelTabel?'  '+modelTabel+'\n':'') +
    ((!merkSlug) ? '  <section style="background:#fff;border:1px solid rgba(0,0,0,.07);border-radius:14px;box-shadow:0 1px 4px rgba(0,0,0,.06);padding:1.25rem 1.5rem;margin-bottom:1.25rem">' +'<h2 style="font-size:1rem;font-weight:700;margin-bottom:.5rem;color:#1a1a2e">Tweedehands auto kopen in Nederland</h2>' +'<p style="font-size:.875rem;color:#444;line-height:1.6">Carkijker toont dagelijks bijgewerkte occasions van <strong>Marktplaats, AutoScout24, Gaspedaal, ViaBOVAG, AutoTrack en AutoTrader</strong> op &eacute;&eacute;n plek. Vergelijk '+listings.length+' tweedehands auto&rsquo;s op prijs, km-stand en merk. Klik op een merk om het volledige aanbod te zien, of ga terug naar de <a href="/" style="color:#d14413">live zoekmachine</a> voor uitgebreide filters.</p>' +'</section>\n' : '') +'  <div class="auto-grid" id="aanbod">'+(cards||'<p class="empty">Geen occasions gevonden voor deze combinatie. Probeer een andere merk- of modelcombinatie, of bekijk het <a href="/occasions/" style="color:#d14413">volledige aanbod</a>.</p>')+'</div>\n' +
    geoText +
    '  <a href="/" class="back-link">&larr; Terug naar live zoeken</a>\n' +
    '  </div>\n</body>\n</html>';
}

const STEDEN = {
  "amsterdam":  { naam: "Amsterdam",  regio: "Noord-Holland", en: true, tekst: "Binnen de A10 geldt een milieuzone voor oudere dieselauto's. Check met het kenteken op milieuzones.nl of een occasion er mag rijden." },
  "rotterdam":  { naam: "Rotterdam",  regio: "Zuid-Holland",  tekst: "In Rotterdam staan zowel particuliere verkopers als regionale dealers op het aanbod. Vraag bij een particulier altijd om de onderhoudshistorie en het NAP-rapport." },
  "den-haag":   { naam: "Den Haag",   regio: "Zuid-Holland",  tekst: "Koop je een voormalige leaseauto, controleer dan de kilometerstand via het NAP-rapport of de kentekencheck." },
  "utrecht":    { naam: "Utrecht",    regio: "Utrecht",        tekst: "De parkeerdruk in Utrecht-centrum maakt een compacte auto praktischer dan een grote SUV." },
  "eindhoven":  { naam: "Eindhoven",  regio: "Noord-Brabant", tekst: "Vraag bij elke occasion of de auto zakelijk of particulier is gebruikt: een voormalige zakenauto heeft vaak veel snelwegkilometers gemaakt." },
  "groningen":  { naam: "Groningen",  regio: "Groningen",     tekst: "Controleer bij goedkopere exemplaren altijd hoe lang de APK nog loopt en vraag om een NAP-rapport." },
  "tilburg":    { naam: "Tilburg",    regio: "Noord-Brabant", tekst: "Vraag bij een dealerauto naar de beurthistorie en welke garantie de dealer geeft." },
  "almere":     { naam: "Almere",     regio: "Flevoland",     tekst: "Vraag bij een particuliere verkoper of de auto privé of zakelijk is gebruikt." },
  "breda":      { naam: "Breda",      regio: "Noord-Brabant", tekst: "Controleer bij een importauto de NAP-status en of de onderhoudshistorie compleet is." },
  "nijmegen":   { naam: "Nijmegen",   regio: "Gelderland",    tekst: "Controleer bij een importauto, bijvoorbeeld uit Duitsland, altijd de NAP-status en of de onderhoudshistorie compleet is." },
  "arnhem":     { naam: "Arnhem",     regio: "Gelderland",    tekst: "Let bij occasions op de APK-datum en vraag altijd naar het onderhoudsboekje." },
  "haarlem":    { naam: "Haarlem",    regio: "Noord-Holland", tekst: "Rijd je vaak naar Amsterdam, check dan met het kenteken op milieuzones.nl of de auto daar de milieuzone in mag." }
};

// ── Verzamelpagina Chinese elektrische merken (/occasions/chinese-elektrische-autos/) ──
// Elk Chinees merk apart heeft te weinig aanbod voor een sterke pagina; samen
// wel. Tekst: Elena (dec 2026). Garantietermijnen gelden bij nieuwkoop en zijn
// nagekeken bij ANWB, Autozine, EV Specialisten en xpeng.com (dec 2026); jaarlijks
// opnieuw controleren. Polestar hoort er bewust niet bij (Zweeds merk).
const CHINA_HUB_SLUG = 'chinese-elektrische-autos';
const CHINA_MERKEN = [
  { merk: 'MG',        garantie: '7 jaar / 150.000 km', achter: 'SAIC' },
  { merk: 'BYD',       garantie: '8 jaar / 250.000 km', achter: 'BYD, maakt zelf zijn accu\'s' },
  { merk: 'Lynk & Co', garantie: '8 jaar / 120.000 km', achter: 'Geely' },
  { merk: 'Zeekr',     garantie: 'navragen bij importeur', achter: 'Geely' },
  { merk: 'Xpeng',     garantie: '8 jaar / 160.000 km', achter: 'Xpeng, met Emil Frey als partner in NL' },
  { merk: 'Leapmotor', garantie: '8 jaar / 160.000 km, minimaal 80% capaciteit', achter: 'Leapmotor, in Europa verkocht via Stellantis' },
  { merk: 'Omoda',     garantie: '8 jaar / 160.000 km', achter: 'Chery' },
  { merk: 'Jaecoo',    garantie: '8 jaar / 160.000 km', achter: 'Chery' },
];
const CHINA_MERK_SLUGS = new Set(CHINA_MERKEN.map(function(m){ return slugifyMerk(m.merk.toLowerCase()); }));
const CHINA_HUB_MIN = 10; // onder dit totaal geen verzamelpagina
let CHINA_HUB_ACTIEF = false; // gezet in main(), vóór de merk-/overzichtspagina's linken

function chinaHubListings(listings) {
  const namen = new Set(CHINA_MERKEN.map(function(m){ return m.merk; }));
  // Bouwjaar 2018+: MG bestond ook als Brits merk (MGB, MGF, TF), en die klassiekers
  // horen niet bij Chinese EV's. Advertenties zonder bouwjaar vallen ook af.
  return listings.filter(function(l){ return namen.has(l.merk) && l.prijs && l.jaar >= 2018; });
}

function buildChineseEvPage(listings, merkPaginas, marktPaginas) {
  const alle = chinaHubListings(listings);
  const mediaan = function(arr){ arr = arr.filter(function(x){ return x != null; }).sort(function(a,b){ return a-b; }); return arr.length ? arr[Math.floor(arr.length/2)] : null; };
  const perMerk = {};
  CHINA_MERKEN.forEach(function(m){ perMerk[m.merk] = alle.filter(function(l){ return l.merk === m.merk; }); });
  const topModellen = function(lijst, n) {
    const t = {}; lijst.forEach(function(l){ if (l.model) t[l.model] = (t[l.model]||0) + 1; });
    return Object.entries(t).sort(function(a,b){ return b[1]-a[1]; }).slice(0, n).map(function(e){ return e[0]; });
  };
  const opsomming = function(arr){ return arr.length <= 1 ? (arr[0]||'') : arr.slice(0,-1).join(', ') + ' en ' + arr[arr.length-1]; };
  const nuJaar = new Date().getFullYear();
  const mg = perMerk['MG'], byd = perMerk['BYD'], leap = perMerk['Leapmotor'];
  const mgJaar = mediaan(mg.map(function(l){ return l.jaar; })), mgKm = mediaan(mg.map(function(l){ return l.km; }));
  const bydJaar = mediaan(byd.map(function(l){ return l.jaar; })), bydKm = mediaan(byd.map(function(l){ return l.km; }));
  const minPrijs = alle.reduce(function(m, l){ return (!m || l.prijs < m) ? l.prijs : m; }, 0);
  const merkLink = function(naam) {
    const slug = slugifyMerk(naam.toLowerCase());
    return merkPaginas.has(slug) ? '<a href="/occasions/' + slug + '/">' + escHtml(naam) + '</a>' : escHtml(naam);
  };
  const marktLink = function(merk, model, label) {
    return (marktPaginas[merk] && marktPaginas[merk].has(model)) ? '<a href="/marktanalyse/' + merk + '/' + model + '/">' + label + '</a>' : label;
  };

  // Intro: alleen de zinnen waar de data van vandaag echt achter staat.
  const intro = ['Op Carkijker staan nu ' + fmt(alle.length) + ' occasions van Chinese automerken, verzameld van Marktplaats, AutoScout24, Gaspedaal en drie andere sites.'];
  if (byd.length >= 20 && bydJaar >= nuJaar - 1 && bydKm != null && bydKm < 15000)
    intro.push('BYD-occasions zijn meestal bijna nieuw: de helft is uit ' + bydJaar + ' en heeft minder dan ' + fmt(Math.ceil(bydKm / 1000) * 1000) + ' km gereden.');
  if (mg.length >= 50 && mgJaar && mgKm != null) {
    intro.push('Alleen MG heeft al een echte tweedehandsmarkt, met auto\'s die doorgaans ' + Math.max(1, nuJaar - mgJaar) + ' jaar oud zijn en rond de ' + fmt(Math.round(mgKm / 5000) * 5000) + ' km hebben gereden.');
    intro.push('Wie een Chinese EV met wat jaren erop zoekt, komt dus vooral bij MG uit.');
  }

  const rijen = CHINA_MERKEN.filter(function(m){ return perMerk[m.merk].length; }).map(function(m) {
    const lijst = perMerk[m.merk];
    return '<tr><td>' + merkLink(m.merk) + '</td><td>' + fmt(lijst.length) + '</td><td>' + (lijst.length ? '&euro; ' + fmt(mediaan(lijst.map(function(l){ return l.prijs; }))) : '&ndash;') + '</td><td>' + m.garantie + '</td><td>' + m.achter + '</td></tr>';
  }).join('');

  const mgModellen = topModellen(mg, 3), bydModellen = topModellen(byd, 2);
  const leapMin = leap.length ? leap.reduce(function(m, l){ return (!m || l.prijs < m) ? l.prijs : m; }, 0) : 0;
  const merkAlineas = [
    mg.length ? '<p><strong>MG</strong> heeft het grootste aanbod' + (mgModellen.length ? ', vooral de ' + opsomming(mgModellen) : '') + '. Op een MG uit 2022 loopt de fabrieksgarantie van 7 jaar nog tot 2029.</p>' : '',
    byd.length ? '<p><strong>BYD</strong> maakt zijn eigen LFP-accu, de Blade. Dat type accu verdraagt volladen beter dan de NMC-accu\'s in de meeste andere EV\'s.' + (bydModellen.length === 2 ? ' De ' + bydModellen[0] + ' en de ' + bydModellen[1] + ' staan het vaakst te koop, vaak als demo- of voorraadauto.' : '') + '</p>' : '',
    '<p><strong>Xpeng</strong> en <strong>Zeekr</strong> zijn duurder en hebben nog weinig occasions. Omdat er weinig servicepunten zijn, telt een onderhoudshistorie bij een erkende partner bij deze merken extra zwaar.</p>',
    leap.length ? '<p><strong>Leapmotor</strong> is het goedkoopst: de T03 is een kleine stadsauto' + (leapMin ? ', nu te koop vanaf &euro; ' + fmt(leapMin) : '') + ', meestal met bijna geen kilometers.</p>' : '',
  ].join('');

  const checklist = [
    ['Accurapport (SOH).', 'De State of Health laat zien hoeveel accucapaciteit er nog over is. Bij een auto van drie jaar oud is meer dan 90% normaal; ligt het lager, dan hoort dat terug te komen in de prijs. Veel verkopers zetten de SOH al in de titel van de advertentie.'],
    ['Garantie.', 'De meeste Chinese merken geven 7 tot 8 jaar garantie op de accu, en die garantie gaat over op de volgende eigenaar. Op de rest van de auto is de garantie vaak korter, bij Lynk &amp; Co bijvoorbeeld 4 jaar.'],
    ['App en software.', 'Laden, voorverwarmen en updates regel je bij deze merken via een app. Vraag of het account op jouw naam kan, en of de auto de nieuwste software heeft.'],
    ['Servicepartner.', 'Jonge merken hebben in Nederland nog weinig dealers. Zoek voor je koopt op waar de dichtstbijzijnde zit, zeker als je buiten de Randstad woont.'],
    ['Nieuwprijs.', 'Sinds eind 2024 betaal je in de EU extra invoerheffing op elektrische auto\'s die in China gebouwd zijn. Daardoor zijn nieuwe exemplaren niet goedkoper geworden, en blijven ook jonge occasions duur. Reken bij een demo-auto uit hoeveel je echt onder de nieuwprijs zit.'],
  ].map(function(p){ return '<li><strong>' + p[0] + '</strong> ' + p[1] + '</li>'; }).join('');

  const faq = [
    { q: 'Zijn Chinese elektrische auto\'s betrouwbaar?', a: 'Over de lange termijn is nog weinig bekend: de meeste merken zijn pas sinds 2022 in Nederland te koop. MG is hier het langst en heeft het grootste tweedehandsaanbod. De garantie van 7 tot 8 jaar dekt het duurste onderdeel, de accu, en gaat over op de volgende eigenaar.' },
    { q: 'Welke Chinese EV is als occasion het goedkoopst?', a: 'Dat zijn nu de Leapmotor T03 en oudere MG ZS EV\'s.' + (minPrijs ? ' De goedkoopste Chinese EV op Carkijker kost nu &euro; ' + fmt(minPrijs) + '.' : '') },
    { q: 'Hoe snel schrijft een Chinese EV af?', a: 'Op de marktanalysepagina per model zie je hoe de vraagprijs daalt naarmate een auto ouder wordt en meer kilometers heeft. Dat wordt berekend uit het aanbod van dat moment, bijvoorbeeld voor de ' + marktLink('mg', 'zs', 'MG ZS') + ' en de ' + marktLink('byd', 'seal', 'BYD Seal') + '.' },
    { q: 'Wat is het verschil tussen BYD en MG?', a: 'MG, onderdeel van SAIC, heeft meer occasions en lagere prijzen. BYD maakt zelf zijn accu\'s en verkoopt vooral nieuwere auto\'s, met een langere accugarantie: 8 jaar of 250.000 km, tegen 7 jaar of 150.000 km bij MG.' },
  ];
  const faqSchema = { '@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': faq.map(function(f){
    return { '@type': 'Question', 'name': f.q, 'acceptedAnswer': { '@type': 'Answer', 'text': f.a.replace(/<[^>]+>/g, '').replace(/&euro;/g, 'EUR').replace(/&amp;/g, '&') } };
  }) };

  // Kaarten: per merk om de beurt de beste dealscore, zodat niet alleen MG en BYD in beeld komen.
  const rijenPerMerk = CHINA_MERKEN.map(function(m){ return perMerk[m.merk].slice().sort(function(a,b){ return (b.dealScore||0) - (a.dealScore||0); }); });
  const kaarten = [];
  for (let i = 0; kaarten.length < 24 && rijenPerMerk.some(function(r){ return r.length > i; }); i++)
    rijenPerMerk.forEach(function(r){ if (r[i] && kaarten.length < 24) kaarten.push(r[i]); });

  const canonical = SITE_ORIGIN + '/occasions/' + CHINA_HUB_SLUG + '/';
  const titel = 'Tweedehands Chinese elektrische auto kopen: ' + fmt(alle.length) + ' occasions | Carkijker';
  const schema = { '@context': 'https://schema.org', '@type': 'ItemList', 'name': titel, 'numberOfItems': alle.length,
    'itemListElement': kaarten.slice(0, 12).map(function(a, i){
      const item = { '@type': 'Car', 'name': a.titel || a.merk, 'brand': merkBrandSchema(slugifyMerk((a.merk||'').toLowerCase()), a.merk),
        'offers': { '@type': 'Offer', 'price': a.prijs, 'priceCurrency': 'EUR', 'availability': 'https://schema.org/InStock' } };
      if (a.url) item.offers.url = a.url;
      return { '@type': 'ListItem', position: i + 1, item: item };
    }) };
  const bcSchema = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Carkijker', item: SITE_ORIGIN + '/' },
    { '@type': 'ListItem', position: 2, name: 'Occasions', item: SITE_ORIGIN + '/occasions/' },
    { '@type': 'ListItem', position: 3, name: 'Chinese elektrische auto\'s', item: canonical },
  ] };
  const hubStijl = '.hub-tabel{width:100%;border-collapse:collapse;background:#fff;border-radius:12px;overflow:hidden;font-size:.85rem;margin:.5rem 0 .75rem;box-shadow:0 1px 4px rgba(0,0,0,.06)}' +
    '.hub-tabel th{background:#f5f5f0;text-align:left;font-weight:600;color:#555;padding:.55rem .7rem;font-size:.78rem}.hub-tabel td{padding:.55rem .7rem;border-top:1px solid #f0f0eb;vertical-align:top}' +
    '.hub-tabel a,.hub-tekst a{color:#d14413}.hub-scroll{overflow-x:auto}.hub-tekst p{font-size:.9rem;color:#444;line-height:1.6;margin-bottom:.6rem}' +
    '.hub-tekst h2{font-size:1.05rem;color:#1a1a2e;margin:1.5rem 0 .5rem}.hub-tekst ol{padding-left:1.2rem;font-size:.9rem;color:#444;line-height:1.6}.hub-tekst li{margin-bottom:.45rem}' +
    '.hub-faq h3{font-size:.92rem;color:#1a1a2e;margin:.9rem 0 .2rem}';

  return '<!DOCTYPE html>\n<html lang="nl">\n<head>\n' +
    '  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width,initial-scale=1">\n' +
    '  ' + GA_SNIPPET + '\n  ' + OUT_TRACK_SNIPPET + '\n  ' + FOTO_FOUT_SCRIPT + '\n  ' + DEAL_TIP_SCRIPT + '\n' +
    '  <title>' + titel + '</title>\n' +
    '  <meta name="description" content="' + fmt(alle.length) + ' tweedehands EV\'s van BYD, MG, Xpeng, Zeekr, Leapmotor, Lynk &amp; Co en Omoda. Met prijzen, accugarantie per merk en waar je op let bij een Chinese EV.">\n' +
    '  <link rel="canonical" href="' + canonical + '">\n' +
    '  <script type="application/ld+json">' + safeJsonLd(schema) + '<\/script>\n' +
    '  <script type="application/ld+json">' + safeJsonLd(bcSchema) + '<\/script>\n' +
    '  <script type="application/ld+json">' + safeJsonLd(faqSchema) + '<\/script>\n' +
    '  <style>' + OCC_STYLE + hubStijl + '<\/style>\n' +
    '</head>\n<body>\n' +
    '  <nav><a href="/" class="logo">Car<span>kijker</span></a><a href="/occasions/">Occasions</a><a href="/occasions/' + CHINA_HUB_SLUG + '/">Chinese EV\'s</a></nav>\n' +
    '  <div class="container hub-tekst">\n' +
    '  <h1>Tweedehands Chinese elektrische auto\'s</h1>\n' +
    '  <p>' + intro.join(' ') + '</p>\n' +
    '  <h2>Aanbod en garantie per merk</h2>\n' +
    '  <div class="hub-scroll"><table class="hub-tabel"><thead><tr><th>Merk</th><th>Aanbod</th><th>Mediaanprijs</th><th>Accugarantie (nieuw)</th><th>Achter het merk</th></tr></thead><tbody>' + rijen + '</tbody></table></div>\n' +
    '  <p>Polestar staat niet in deze lijst. Veel Polestars worden in China gebouwd en het merk is van Geely, maar het is een Zweeds merk.</p>\n' +
    '  ' + merkAlineas + '\n' +
    '  <h2 id="aanbod">Actueel aanbod</h2>\n' +
    '  <div class="auto-grid">' + kaarten.map(function(a){ return renderAutoCard(a, a.merk); }).join('') + '</div>\n' +
    '  <h2>Waar je op let bij een tweedehands Chinese EV</h2>\n  <ol>' + checklist + '</ol>\n' +
    '  <section class="hub-faq"><h2>Veelgestelde vragen</h2>' + faq.map(function(f){ return '<h3>' + f.q + '</h3><p>' + f.a + '</p>'; }).join('') + '</section>\n' +
    '  <a href="/" class="back-link">&larr; Terug naar live zoeken</a>\n' +
    '  </div>\n</body>\n</html>';
}

// Aandeel elektrisch/hybride en diesel in een set advertenties. De bronnen
// schrijven brandstof op een handvol manieren ("Elektrisch", "Elektriciteit",
// "Hybride Elektrisch/Benzine", "Elektro/Benzine", ...), vandaar de regexen.
function brandstofAandelen(lijst) {
  let n = 0, elekHybride = 0, diesel = 0;
  lijst.forEach(function(l){
    const b = String(l.brandstof || '').toLowerCase();
    if (!b) return;
    n++;
    if (/^elektri|hybride|^elektro\//.test(b)) elekHybride++;
    else if (b === 'diesel') diesel++;
  });
  return n ? { n: n, elekHybride: elekHybride / n, diesel: diesel / n } : null;
}

function buildStadPage(stadSlug, stad, filtered, listings, landelijkeStats) {
  const gemPrijs = filtered.length ? Math.round(filtered.reduce((s,l)=>s+(l.prijs||0),0)/filtered.length) : 0;
  const medPrijs = filtered.length ? [...filtered].sort((a,b)=>(a.prijs||0)-(b.prijs||0))[Math.floor(filtered.length/2)].prijs : 0;
  // Regionale prijsvergelijking (statisch, voor crawlers/LLM's) -- de bestaande
  // interactieve regio-tool in de Marktanalyse-modal doet dit al per merk+model
  // op straal-basis, maar dat vergt een klik en is dus onzichtbaar voor niet-JS-
  // uitvoerende bots. Dit is de cross-sectionele tegenhanger: alle occasions in
  // de stad vs. het landelijk gemiddelde.
  //
  // BELANGRIJK: locatie is het vestigingsadres van de verkoper/dealer, niet een
  // gelijkmatige steekproef van lokale kopers -- één grote (vaak EV/premium-merk)
  // dealer kan een hele stad-statistiek vertekenen. Concreet gevonden in de data:
  // 49 advertenties van één Lexus-dealer onder "Groningen" trokken die stad 40%
  // boven het landelijk gemiddelde, terwijl Groningen juist bekendstaat als een
  // betaalbare studentenstad. Daarom eerst een concentratie-check: als één merk
  // lokaal >10% van de advertenties uitmaakt EN dat >3x het landelijke aandeel
  // van datzelfde merk is, is de lokale prijs vermoedelijk niet representatief
  // en tonen we liever geen (misleidende) claim dan een verkeerde.
  // merkTellingen (en de afgeleide topMerk) los van de regioTekst-gate
  // berekend -- de FAQ hieronder gebruikt het populairste merk ook wanneer
  // filtered.length < 8 (de drempel is alleen bedoeld om de landelijke
  // prijsvergelijking betrouwbaar te houden, niet voor "welk merk komt hier
  // het vaakst voor").
  const merkTellingen = {};
  filtered.forEach(function(l){ var m=l.merk||'onbekend'; merkTellingen[m]=(merkTellingen[m]||0)+1; });
  let topMerk = null, topMerkCount = 0;
  for (const m in merkTellingen) {
    if (m === 'onbekend') continue;
    if (merkTellingen[m] > topMerkCount) { topMerk = m; topMerkCount = merkTellingen[m]; }
  }
  const topMerkNaam = topMerk ? (MERKEN_DISPLAY[topMerk] || cap(topMerk)) : null;

  let regioTekst = '';
  let regioDuiding = ''; // "3% goedkoper dan"/"vergelijkbaar met" -- ook los gebruikt in de FAQ hieronder
  let gedomineerd = false;
  if (landelijkeStats) {
    for (const m in merkTellingen) {
      if (merkTellingen[m] < 5) continue;
      const lokaalAandeel = merkTellingen[m] / filtered.length;
      const landAandeel = landelijkeStats.merkAandeel[m] || 0.001;
      if (lokaalAandeel > 0.10 && (lokaalAandeel / landAandeel) > 3) { gedomineerd = true; break; }
    }
  }
  if (filtered.length >= 8 && landelijkeStats && landelijkeStats.gem > 0 && gemPrijs > 0) {
    if (!gedomineerd) {
      const verschilPct = Math.round((gemPrijs - landelijkeStats.gem) / landelijkeStats.gem * 100);
      regioDuiding = verschilPct < -3 ? Math.abs(verschilPct) + '% goedkoper dan' : verschilPct > 3 ? verschilPct + '% duurder dan' : 'vergelijkbaar met';
      regioTekst = 'Gemiddeld betaal je in ' + stad.naam + ' &euro; ' + gemPrijs.toLocaleString('nl-NL') + ' voor een tweedehands auto, dat is ' + regioDuiding + ' het landelijk gemiddelde van &euro; ' + landelijkeStats.gem.toLocaleString('nl-NL') + '.';
    }
  }

  // Twee cijfers die de vaste stadstekst (STEDEN) vervangen als het gaat om
  // "wat voor aanbod staat hier": de prijsband van de middelste helft en de
  // brandstofmix t.o.v. landelijk. Eerder stonden daar handgeschreven claims
  // ("veel leaseretouren", "vraag naar EV's boven gemiddeld") zonder bron;
  // dit komt rechtstreeks uit de advertenties. Zelfde dominantie-check als de
  // prijsvergelijking: één grote merkdealer verschuift ook de brandstofmix.
  let aanbodTekst = '';
  const prijzenStad = filtered.map(function(l){ return l.prijs; }).filter(function(p){ return p != null && p >= 300 && p <= 500000; }).sort(function(a,b){ return a-b; });
  if (prijzenStad.length >= 20) {
    const p25 = prijzenStad[Math.floor(prijzenStad.length * 0.25)];
    const p75 = prijzenStad[Math.floor(prijzenStad.length * 0.75)];
    aanbodTekst += 'De middelste helft van de occasions in ' + stad.naam + ' kost tussen &euro; ' + fmt(Math.round(p25/100)*100) + ' en &euro; ' + fmt(Math.round(p75/100)*100) + '.';
  }
  const bsStad = brandstofAandelen(filtered);
  const bsLand = landelijkeStats && landelijkeStats.brandstof;
  if (!gedomineerd && bsStad && bsLand && bsStad.n >= 30) {
    const pct = function(x){ return Math.round(x * 100) + '%'; };
    aanbodTekst += (aanbodTekst ? ' ' : '') + pct(bsStad.elekHybride) + ' is elektrisch of hybride (landelijk ' + pct(bsLand.elekHybride) + ') en ' + pct(bsStad.diesel) + ' rijdt op diesel (landelijk ' + pct(bsLand.diesel) + ').';
  }

  // Goedkoopste occasion in de stad -- eigen berekening (buildPage() heeft dit
  // al voor merk/model-pagina's, maar buildStadPage() had nog geen "goedkoop"-
  // stat). prijs >= 300 sluit invoerfouten/placeholder-nullen uit, zelfde
  // ondergrens als de landelijke referentiestatistiek hierboven (landelijkeAutos).
  const metPrijs = filtered.filter(function(l){ return l.prijs != null && l.prijs >= 300; });
  const goedkoopste = metPrijs.length ? [...metPrijs].sort(function(a,b){ return (a.prijs||0)-(b.prijs||0); })[0] : null;
  const cards = filtered.slice(0,24).map(function(l){ return renderAutoCard(l, stad.naam); }).join('');

  // Structured data -- ontbrak hier volledig (in tegenstelling tot buildPage(),
  // dat wel ItemList/BreadcrumbList/FAQPage schema meegeeft aan merk/model-
  // pagina's). Zelfde ItemList+BreadcrumbList-patroon, zodat GPTBot/ClaudeBot/
  // PerplexityBot/CCBot (die geen JS uitvoeren) ook op de 12 stad-pagina's
  // machineleesbare aanbodinfo krijgen i.p.v. alleen de platte HTML-kaarten.
  const stadSchemaItems = filtered.slice(0, 12).map(function(l, i) {
    const item = {
      '@type': 'Car', 'name': l.titel || stad.naam,
      'brand': { '@type': 'Brand', 'name': l.merk || 'Onbekend' },
      'offers': { '@type': 'Offer', 'price': l.prijs, 'priceCurrency': 'EUR', 'availability': 'https://schema.org/InStock' },
    };
    if (l.url)         item.offers.url = l.url;
    if (l.jaar)        item.vehicleModelDate = String(l.jaar);
    if (l.km)          item.mileageFromOdometer = { '@type': 'QuantitativeValue', value: l.km, unitCode: 'KMT' };
    if (l.brandstof)   item.fuelType = l.brandstof;
    if (l.transmissie) item.vehicleTransmission = l.transmissie;
    return { '@type': 'ListItem', position: i + 1, item: item };
  });
  const stadSchema = { '@context': 'https://schema.org', '@type': 'ItemList', 'name': 'Tweedehands auto occasions '+stad.naam, 'numberOfItems': filtered.length, 'itemListElement': stadSchemaItems };
  const stadBcSchema = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Carkijker', item: SITE_ORIGIN + '/' },
    { '@type': 'ListItem', position: 2, name: 'Occasions', item: SITE_ORIGIN + '/occasions/' },
    { '@type': 'ListItem', position: 3, name: stad.naam,   item: SITE_ORIGIN + '/occasions/' + stadSlug + '/' },
  ] };

  // FAQ -- zowel zichtbare HTML (Google eist dat FAQPage-schema overeenkomt met
  // wat de bezoeker daadwerkelijk op de pagina ziet) als JSON-LD. Dit is het
  // belangrijkste SEO/GEO-onderdeel van deze pagina: concrete, quotable
  // antwoorden op vragen die mensen letterlijk aan Google/ChatGPT/Perplexity
  // stellen ("wat kost een occasion in <stad>") zijn precies het soort content
  // dat antwoord-engines citeren, en die vandaag nergens op deze pagina stond.
  const faqItems = [];
  if (filtered.length > 0 && gemPrijs > 0) {
    faqItems.push({
      q: 'Wat kost een tweedehands auto in ' + stad.naam + '?',
      a: 'Op basis van ' + filtered.length + ' actuele advertenties is de gemiddelde vraagprijs van een tweedehands auto in ' + stad.naam + ' &euro; ' + fmt(gemPrijs) + '. De mediaanprijs (waarbij de helft goedkoper is) ligt op &euro; ' + fmt(medPrijs) + '.' + (regioDuiding ? ' Dat is ' + regioDuiding + ' het landelijk gemiddelde van &euro; ' + fmt(landelijkeStats.gem) + '.' : ''),
    });
  }
  if (topMerk && topMerkCount >= 3) {
    faqItems.push({
      q: 'Wat is het populairste automerk als occasion in ' + stad.naam + '?',
      a: topMerkNaam + ' komt het vaakst voor in het occasion-aanbod van ' + stad.naam + ': ' + topMerkCount + ' van de ' + filtered.length + ' advertenties (' + Math.round(topMerkCount / filtered.length * 100) + '%).',
    });
  }
  if (goedkoopste) {
    faqItems.push({
      q: 'Wat is de goedkoopste occasion in ' + stad.naam + '?',
      a: 'De goedkoopste tweedehands auto in het huidige aanbod van ' + stad.naam + ' is een ' + (goedkoopste.titel || 'occasion') + ' voor &euro; ' + fmt(goedkoopste.prijs) + '. Het aanbod wisselt dagelijks.',
    });
  }
  faqItems.push({
    q: 'Waar vind ik tweedehands auto\'s in ' + stad.naam + '?',
    a: 'Carkijker verzamelt dagelijks occasions uit ' + stad.naam + ' en omgeving van Marktplaats, AutoScout24, Gaspedaal, ViaBOVAG, AutoTrack en AutoTrader op één plek, van zowel particuliere verkopers als dealers.',
  });
  // Engelstalige vragen voor steden met veel expats (STEDEN[..].en). Search
  // Console: "used cars amsterdam" stond op positie 8 met 1.030 vertoningen en
  // 0 klikken; titel en pagina waren alleen Nederlands.
  const enItems = [];
  if (stad.en && filtered.length > 0) {
    enItems.push({
      q: 'How many used cars are for sale in ' + stad.naam + '?',
      a: 'Carkijker currently lists ' + filtered.length + ' used cars in ' + stad.naam + ' from dealers and private sellers, collected daily from Marktplaats, AutoScout24, Gaspedaal, ViaBOVAG, AutoTrack and AutoTrader. Half of them are priced below &euro; ' + fmt(medPrijs) + '.',
    });
    enItems.push({
      q: 'What do I need to buy a used car in the Netherlands?',
      a: 'To put a car in your name you need a valid ID and an address registered with your municipality (BRP). The ownership transfer is done at the RDW, at a post office with a vehicle registration counter, or by the dealer. Third-party insurance (WA) is mandatory from the moment the car is registered to you, and road tax is billed automatically.',
    });
    enItems.push({
      q: 'How do I check a used car before buying?',
      a: 'Look up the licence plate in our <a href="/kentekencheck/">kentekencheck</a>: it shows the APK (annual roadworthiness test) expiry date and the NAP odometer verdict. For an older diesel, check on milieuzones.nl whether it may enter the ' + stad.naam + ' low-emission zone.',
    });
  }
  const enHtml = enItems.length
    ? '<div class="faq-section" lang="en" aria-label="Used cars in ' + stad.naam + ': questions in English">' +
      '<h2>Used cars in ' + stad.naam + ': buying as an expat</h2>' +
      enItems.map(function(f){ return '<div class="faq-item"><h3>'+f.q+'</h3><p>'+f.a+'</p></div>'; }).join('') +
      '</div>'
    : '';
  const faqSchema = faqItems.length ? { '@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': faqItems.concat(enItems).map(function(f){
    return { '@type': 'Question', 'name': f.q, 'acceptedAnswer': { '@type': 'Answer', 'text': f.a.replace(/&euro;/g, 'EUR').replace(/<[^>]+>/g, '') } };
  }) } : null;
  const faqHtml = faqItems.length
    ? '<div class="faq-section" aria-label="Veelgestelde vragen over occasions in '+stad.naam+'">' +
      '<h2>Veelgestelde vragen over occasions in '+stad.naam+'</h2>' +
      faqItems.map(function(f){ return '<div class="faq-item"><h3>'+f.q+'</h3><p>'+f.a+'</p></div>'; }).join('') +
      '</div>'
    : '';

  // Andere steden -- interne links waren tot nu toe beperkt tot Home/Occasions/
  // huidige stad in de nav. Dezelfde regio eerst (meest relevant voor een
  // bezoeker die net buiten de kernstad zoekt), daarna aangevuld met overige
  // steden tot een handvol links.
  const andereSteden = Object.entries(STEDEN).filter(function(e){ return e[0] !== stadSlug; });
  const zelfdeRegio = andereSteden.filter(function(e){ return e[1].regio === stad.regio; });
  const overigeRegio = andereSteden.filter(function(e){ return e[1].regio !== stad.regio; });
  const nabijeSteden = zelfdeRegio.concat(overigeRegio).slice(0, 6);
  const nabijeStedenHtml = nabijeSteden.length
    ? '<div class="nearby-section"><h2>Occasions in andere steden</h2><div class="nearby-links">' +
      nabijeSteden.map(function(e){ return '<a href="/occasions/'+e[0]+'/" class="nearby-link">'+e[1].naam+'</a>'; }).join('') +
      '</div></div>'
    : '';

  return '<!doctype html><html lang="nl"><head>'+
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    GA_SNIPPET +
    OUT_TRACK_SNIPPET +
    FOTO_FOUT_SCRIPT +
    DEAL_TIP_SCRIPT +
    '<title>Tweedehands auto '+stad.naam+(stad.en?' (used cars)':'')+': '+filtered.length+' occasions | Carkijker</title>'+
    '<meta name="description" content="'+(stad.en
      ? filtered.length+' tweedehands auto\'s in '+stad.naam+' van dealers en particulieren, dagelijks vergeleken. Used cars in '+stad.naam+' from 6 sites, with prices and mileage side by side.'
      : 'Bekijk '+filtered.length+' tweedehands auto occasions in '+stad.naam+', '+stad.regio+'. Vergelijk vraagprijzen, kilometerstanden en dealscores.')+'">'+
    '<link rel="canonical" href="https://carkijker.nl/occasions/'+stadSlug+'/">'+
    '<script type="application/ld+json">'+safeJsonLd(stadSchema)+'<\/script>'+
    '<script type="application/ld+json">'+safeJsonLd(stadBcSchema)+'<\/script>'+
    (faqSchema ? '<script type="application/ld+json">'+safeJsonLd(faqSchema)+'<\/script>' : '')+
    '<style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:"Segoe UI",Arial,sans-serif;background:#f5f5f0;color:#333;line-height:1.5}'+
    'nav{background:rgba(255,255,255,.96);border-bottom:1px solid rgba(0,0,0,.08);padding:0 1.1rem;height:56px;display:flex;align-items:center;gap:.9rem;'+
    'position:sticky;top:0;z-index:200;box-shadow:0 1px 0 rgba(0,0,0,.04);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);font-size:.875rem;overflow-x:auto;white-space:nowrap}'+
    '.logo{font-size:22px;font-weight:800;color:#d14413;letter-spacing:-.5px;text-decoration:none;flex-shrink:0}.logo span{color:#1a1a2e}'+
    'nav a{color:#d14413;text-decoration:none}nav a+a::before{content:" \\203a ";color:#aaa;margin:0 .3rem}'+
    '.container{max-width:960px;margin:0 auto;padding:1rem}h1{font-size:1.5rem;font-weight:700;margin:1.5rem 0 .3rem;color:#1a1a2e}'+
    '.subtitle{color:#666;font-size:.9rem;margin-bottom:1rem}.geo-blok{background:#fff3e0;border-left:4px solid #d14413;padding:.75rem 1rem;margin-bottom:1rem;border-radius:0 8px 8px 0}'+
    '.stats-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:.75rem;margin:1rem 0}'+
    '.stat-card{background:#fff;border-radius:12px;padding:.75rem 1rem;text-align:center;box-shadow:0 1px 4px rgba(0,0,0,.06);border:1px solid rgba(0,0,0,.07);display:block;text-decoration:none;color:inherit;transition:border-color .15s}'+
    '.stat-card:hover{border-color:#d14413}'+
    '.stat-val{font-size:1.25rem;font-weight:700;color:#d14413}.stat-label{font-size:.75rem;color:#666;margin-top:.2rem}'+
    '.auto-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px;margin-top:1rem}'+
    '.auto-card{background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,.06),0 4px 16px rgba(0,0,0,.04);border:1px solid rgba(0,0,0,.07);display:flex;flex-direction:column;text-decoration:none;color:inherit;transition:transform .15s ease,box-shadow .15s ease}'+
    '.auto-card:hover{box-shadow:0 8px 28px rgba(0,0,0,.10)}'+
    '.auto-foto{position:relative;aspect-ratio:3/2;background:#f0f0eb;overflow:hidden}'+
    '.auto-foto img{width:100%;height:100%;object-fit:cover;object-position:center 60%;transition:transform .32s ease}.auto-card:hover .auto-foto img{transform:scale(1.03)}.auto-card:hover .auto-foto .illu-img{transform:none}'+
    '.auto-foto-leeg{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:#888;background:#f0f0eb}.auto-foto-leeg span{font-size:11.5px}.auto-foto-illu{position:relative}.auto-foto-illu .illu-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#f0f0eb;filter:saturate(.6) brightness(1.05) contrast(.92)}.auto-foto-illu .illu-label{display:none;position:absolute;left:8px;bottom:8px;padding:2px 7px;border-radius:999px;background:rgba(255,255,255,.7);color:#666;font-size:10px;line-height:1.4;letter-spacing:.02em}.auto-foto-illu.heeft-illu .illu-label{display:block}'+
    '.auto-info{padding:14px 16px 12px;flex:1;display:flex;flex-direction:column;gap:6px}'+
    '.auto-info h3{font-size:14px;font-weight:700;margin:0;color:#1a1a2e;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.38}'+
    '.auto-prijs-groot{font-size:21px;font-weight:800;color:#111;letter-spacing:-.4px;margin:2px 0 0}.auto-prijs-oud{font-size:12.5px;font-weight:500;color:#9a9a95;letter-spacing:0;margin-left:8px;text-decoration-thickness:1px}'+
    '.auto-specs-row{display:flex;gap:0;flex-wrap:wrap;margin:2px 0 2px -14px;clip-path:inset(0 0 0 14px)}'+
    '.auto-spec-chip{font-size:12px;color:#6b7280;display:flex;align-items:center}.auto-spec-chip::before{content:"\\00B7";display:inline-block;width:14px;text-align:center;color:#c4c4bf}'+
    '.auto-card-footer{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:auto;padding-top:10px;border-top:1px solid #f1f2f4}'+
    '.auto-bron-tag{font-size:11px;font-weight:500;color:#8a8a85;letter-spacing:.01em;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
    '.auto-deal-pill{font-size:11px;font-weight:700;padding:2px 8px;border-radius:20px;position:relative;cursor:help;border:none;font:inherit}'+
    '.auto-deal-pill::after{content:attr(data-tip);position:absolute;bottom:calc(100% + 6px);right:0;background:#1a1a2e;color:#fff;font-size:11px;font-weight:500;line-height:1.45;padding:8px 10px;border-radius:6px;white-space:normal;width:190px;max-width:60vw;text-align:left;z-index:20;pointer-events:none;box-shadow:0 2px 8px rgba(0,0,0,.22);opacity:0;transition:opacity .15s}'+
    '.auto-deal-pill:hover::after,.auto-deal-pill.tip-open::after{opacity:1}.auto-deal-pill{white-space:nowrap;flex-shrink:0}.auto-check-row{margin-top:2px}.auto-check-pill{background:#fef3c7;color:#92400e;font-size:11px}.auto-check-pill::after{left:0;right:auto}'+
    '.ds-meter{display:inline-flex;align-items:center;gap:6px;background:none;padding:0;border-radius:0}.ds-lbl{font-size:10px;font-weight:600;color:#999;text-transform:uppercase;letter-spacing:.04em}.ds-bar{display:inline-block;width:44px;height:5px;border-radius:3px;background:#e8e8e3;overflow:hidden}.ds-bar>span{display:block;height:100%;border-radius:3px}.ds-num{font-size:13px;font-weight:800;min-width:18px;text-align:right}@media(max-width:640px){.ds-lbl{display:none}}'+
    // FAQ + andere-steden secties -- zelfde kaartstijl (wit blok, afgeronde
    // hoeken, subtiele schaduw) als .geo-blok/.stat-card hierboven, voor
    // visuele consistentie met de rest van de pagina.
    '.faq-section{margin-top:1.5rem;padding:1.25rem;background:#fff;border-radius:14px;border:1px solid rgba(0,0,0,.07);box-shadow:0 1px 4px rgba(0,0,0,.06)}'+
    '.faq-section h2{font-size:1.05rem;margin-bottom:.75rem;color:#1a1a2e}'+
    '.faq-item{margin-bottom:.9rem}.faq-item:last-child{margin-bottom:0}'+
    '.faq-item h3{font-size:.9rem;color:#1a1a2e;margin-bottom:.2rem}'+
    '.faq-item p{font-size:.875rem;color:#444}'+
    '.nearby-section{margin-top:1.5rem}'+
    '.nearby-section h2{font-size:1.05rem;margin-bottom:.6rem;color:#1a1a2e}'+
    '.nearby-links{display:flex;flex-wrap:wrap;gap:.5rem}'+
    '.nearby-link{background:#fff;border:1px solid rgba(0,0,0,.08);border-radius:20px;padding:.35rem .9rem;font-size:.83rem;color:#d14413;text-decoration:none;transition:border-color .15s}'+
    '.nearby-link:hover{border-color:#d14413}'+
    '</style></head><body>'+
    '<nav><a href="/" class="logo">Car<span>kijker</span></a><a href="/occasions/">Occasions</a><a href="/occasions/'+stadSlug+'/">'+stad.naam+'</a></nav>'+
    '<div class="container">'+
    '<h1>Tweedehands auto\'s in '+stad.naam+'</h1>'+
    '<p class="subtitle">'+filtered.length+' occasions gevonden in en rond '+stad.naam+', '+stad.regio+'</p>'+
    '<div class="geo-blok"><p>'+[regioTekst, aanbodTekst, stad.tekst].filter(Boolean).join(' ')+'</p></div>'+
    '<div class="stats-grid">'+
    '<a href="#aanbod" class="stat-card"><div class="stat-val">'+filtered.length+'</div><div class="stat-label">Occasions</div></a>'+
    '<a href="/?markt=" rel="nofollow" class="stat-card"><div class="stat-val">&#8364; '+(Math.round(gemPrijs/100)*100).toLocaleString("nl-NL")+'</div><div class="stat-label">Gem. prijs</div></a>'+
    '<a href="/?markt=" rel="nofollow" class="stat-card"><div class="stat-val">&#8364; '+(Math.round(medPrijs/100)*100).toLocaleString("nl-NL")+'</div><div class="stat-label">Mediaan</div></a>'+
    '</div>'+
    '<div class="auto-grid" id="aanbod">'+cards+'</div>'+
    (filtered.length === 0 ? '<p style="color:#666;margin-top:1rem">Geen occasions gevonden in '+stad.naam+'. Bekijk ons <a href="/">volledig aanbod</a>.</p>' : '')+
    faqHtml +
    enHtml +
    nabijeStedenHtml +
    '</div></body></html>';
}

// ── Marktanalyse-pagina's (/marktanalyse/<merk>/<model>/) ──
// De Marktanalyse-modal op de homepage (prijstrend, afschrijving) was tot nu
// toe alleen bereikbaar via /?markt=<merk>&model=<model> -- een JS-gerenderde
// modal, dus onzichtbaar voor crawlers, en precies zo'n dunne query-string-
// URL als de net (PR #119) van rel="nofollow" voorziene vergelijk-tool-links.
// marktHref in buildPage() wees daar tot nu toe ALTIJD naartoe, op alle 428
// merk/model-pagina's -- een veel grotere bron van diezelfde "Discovered/
// Crawled - currently not indexed"-categorie dan de vergelijker ooit was.
//
// Deze pagina's zetten die content om in echte, indexeerbare content: een
// server-side gerenderde SVG-prijstrendgrafiek (dezelfde data als de modal,
// data/markt-history.json) plus een uitleg die NIET louter herhaalt wat al
// in de FAQ van de bijbehorende /occasions/<merk>/<model>/-pagina staat
// (prijs/mediaan/km) -- expliciet gericht op de trend, afschrijving en een
// koop/verkoop-duiding, om duplicate-content tussen beide paginatypes te
// vermijden.
// Zelfde betrouwbaarheidsconventie als _betrouwbaarheidsTekst() in index.html
// (Marktanalyse-modal) -- een trend/afschrijving op een handvol advertenties
// (bv. 2-3, zoals bij niche-modellen) kan er stellig uitzien terwijl het in
// werkelijkheid ruis is. Vooral belangrijk hier: dit tekstblok wordt zonder
// enige gebruikersinteractie geïndexeerd, dus moet het zelf al de juiste
// voorzichtigheid uitstralen i.p.v. dat pas te doen ná een klik.
function betrouwbaarheidsTekst(n) {
  if (n >= 100) return null;
  if (n >= 30) return 'Gebaseerd op ' + n + ' advertenties: redelijk betrouwbaar.';
  return 'Gebaseerd op slechts ' + n + ' advertenties: kleine steekproef, interpreteer met voorzichtigheid.';
}
// Retourneert alleen het <svg>-element (area+lijn), geen ingebakken
// tekstlabels -- de aanroeper zet de datumrange daaronder als losse
// .chart-labels-div, zelfde patroon als bouwHistogramChart/bouwJaarChart
// hieronder, en consistent met hoe /inruilwaarde/ en /tco/ hun labels buiten
// de SVG houden i.p.v. <text>-elementen (scherper op elk scherm/font).
function bouwPrijsChart(reeks) {
  const W = 680, H = 160, PAD = 4;
  const innerW = W, innerH = H - PAD;
  const n = reeks.length;
  const prijzen = reeks.map(function(r){ return r.seg.med; });
  const min = Math.min.apply(null, prijzen), max = Math.max.apply(null, prijzen);
  const span = (max - min) || 1;
  function xAt(i) { return n <= 1 ? 0 : (i / (n - 1)) * innerW; }
  function yAt(p) { return PAD + innerH - ((p - min) / span) * innerH; }
  const pathD = reeks.map(function(r, i){ return (i === 0 ? 'M' : 'L') + xAt(i).toFixed(1) + ',' + yAt(r.seg.med).toFixed(1); }).join(' ');
  const areaD = pathD + ' L' + xAt(n - 1).toFixed(1) + ',' + H + ' L' + xAt(0).toFixed(1) + ',' + H + ' Z';
  return '<svg class="chart-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="Prijstrend">' +
    '<path d="' + areaD + '" fill="rgba(209,68,19,.08)" stroke="none"/>' +
    '<path d="' + pathD + '" fill="none" stroke="#d14413" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>' +
    '</svg>';
}
const MAANDEN_KORT = ['jan','feb','mrt','apr','mei','jun','jul','aug','sep','okt','nov','dec'];
function fmtDatumKort(d) {
  const MAANDEN = MAANDEN_KORT;
  const dt = new Date(d + 'T12:00:00');
  return dt.getDate() + ' ' + MAANDEN[dt.getMonth()];
}
// Statische pendant van het histogram-SVG uit index.html's berekenMarkt() --
// zelfde bucket-data (berekenPrijsHistogram, lib/carkijker-core.js), hier als
// eigen renderfunctie omdat de modal rechtstreeks in DOM-elementen schrijft.
function bouwHistogramChart(h) {
  const W = 680, buckets = h.counts.length;
  const bw = Math.max(2, Math.floor((W - (buckets - 1) * 2) / buckets));
  const maxCount = Math.max.apply(null, h.counts);
  const medI = Math.min(Math.floor((h.mediaan - h.histMin) / h.step), buckets - 1);
  const bars = h.counts.map(function (c, i) {
    const bh = maxCount ? Math.max(4, Math.round(c / maxCount * 66)) : 4;
    return '<rect x="' + (i * (bw + 2)) + '" y="' + (74 - bh) + '" width="' + bw + '" height="' + bh + '" rx="3" fill="' + (i === medI ? '#d14413' : '#f2a074') + '"/>';
  }).join('');
  return '<svg class="chart-svg" viewBox="0 0 ' + W + ' 100" preserveAspectRatio="none" role="img" aria-label="Prijsverdeling">' + bars + '</svg>' +
    '<div class="chart-labels"><span>' + fmt(h.histMin) + '</span><span>Mediaan: ' + fmt(h.mediaan) + '</span><span>' + fmt(h.histMax) + '</span></div>' +
    (h.buitenBereik ? '<p style="font-size:11.5px;color:var(--muted);margin-top:8px">' + h.buitenBereik + ' uitschieter' + (h.buitenBereik === 1 ? '' : 's') + ' buiten dit bereik meegeteld in de buitenste balk.</p>' : '');
}
// Statische pendant van het bouwjaar-histogram uit index.html's berekenMarkt().
function bouwJaarChart(v) {
  if (!v.jaren.length) return '';
  const W = 400, buckets = v.jaren.length;
  const bw = Math.max(3, Math.floor((W - (buckets - 1) * 2) / buckets));
  const maxCount = Math.max.apply(null, v.counts);
  const bars = v.counts.map(function (c, i) {
    const bh = maxCount ? Math.max(4, Math.round(c / maxCount * 66)) : 4;
    return '<rect x="' + (i * (bw + 2)) + '" y="' + (74 - bh) + '" width="' + bw + '" height="' + bh + '" rx="3" fill="#1a1a2e" opacity=".75"/>';
  }).join('');
  return '<svg class="chart-svg" viewBox="0 0 ' + W + ' 100" preserveAspectRatio="none" role="img" aria-label="Bouwjaarverdeling">' + bars + '</svg>' +
    '<div class="chart-labels"><span>' + v.jaren[0] + '</span><span>' + v.jaren[v.jaren.length - 1] + '</span></div>';
}
const MARKT_DIR = path.join(__dirname, 'marktanalyse');
// Zelfde design-systeem (kleurtokens, kaarten, hero) als /tco/ en
// /inruilwaarde/ -- de Marktanalyse-pagina's stamden nog uit #121 (2021-
// stijl, losstaand van de rest van de site) en waren daarmee visueel het
// enige overgebleven inconsistente paginatype.
const MARKT_STYLE =
  ':root{--oranje:#d14413;--oranje-dark:#c43d10;--bg:#f5f5f0;--card:#fff;--border:#e2e2da;--text:#1a1a18;--muted:#6b6b60;--green:#16a34a;--red:#dc2626;--radius:14px}' +
  '*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}' +
  'body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;background:var(--bg);color:var(--text);min-height:100vh}' +
  'nav{background:#fff;border-bottom:1px solid var(--border);padding:0 16px;height:56px;display:flex;align-items:center;gap:10px;position:sticky;top:0;z-index:200;font-size:13px;overflow-x:auto;white-space:nowrap}' +
  '.logo{font-size:22px;font-weight:800;color:var(--oranje);letter-spacing:-.5px;text-decoration:none;flex-shrink:0}.logo span{color:var(--text)}' +
  'nav a.crumb{color:var(--oranje);text-decoration:none}nav a.crumb+a.crumb::before{content:"\\203a";color:#bbb;margin:0 6px}' +
  '.hero{background:#1a1a18;color:#fff;padding:36px 20px 32px;text-align:center}' +
  '.hero h1{font-size:clamp(1.3rem,4vw,1.8rem);font-weight:800;letter-spacing:-.5px;margin-bottom:6px}' +
  '.hero p{color:rgba(255,255,255,.65);font-size:14px;max-width:480px;margin:0 auto}' +
  '.page{max-width:720px;margin:0 auto;padding:20px 16px 48px}' +
  '.card{background:var(--card);border:1px solid var(--border);border-radius:var(--radius);padding:20px 18px;margin-bottom:14px}' +
  '.card-title{font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.4px;color:var(--muted);margin-bottom:14px;display:flex;align-items:center;gap:7px}' +
  '.lijn-ic{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0}.card-title .lijn-ic{color:var(--oranje)}' +
  '.results{background:var(--oranje);border-radius:var(--radius);padding:22px 18px;color:#fff;margin-bottom:14px}' +
  '.results-title{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.4px;opacity:.75;margin-bottom:14px}' +
  '.results-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:12px}' +
  '.result-item{background:rgba(255,255,255,.15);border-radius:10px;padding:12px 14px;text-decoration:none;color:inherit;display:block}' +
  '.result-label{font-size:11.5px;opacity:.8;margin-bottom:3px}.result-amount{font-size:1.3rem;font-weight:800;line-height:1.1}.result-sub{font-size:10.5px;opacity:.65;margin-top:2px}' +
  '.schaarste-badge{display:inline-block;font-size:10.5px;font-weight:700;padding:3px 9px;border-radius:20px;margin-top:12px}' +
  '.schaarste-badge.ruim{background:rgba(255,255,255,.22)}.schaarste-badge.normaal{background:rgba(255,255,255,.16)}.schaarste-badge.beperkt{background:rgba(255,255,255,.12)}' +
  '.trend-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}' +
  '.trend-badge{font-size:1.2rem;font-weight:800}.trend-badge.omlaag{color:var(--green)}.trend-badge.omhoog{color:var(--red)}.trend-badge.stabiel{color:var(--muted)}' +
  '.trend-sub{font-size:12px;color:var(--muted)}' +
  '.chart-svg{width:100%;height:auto;display:block}' +
  '.chart-labels{display:flex;justify-content:space-between;font-size:11px;color:var(--muted);margin-top:6px}' +
  '.info-box{background:#f0f9ff;border:1px solid #bae6fd;border-radius:10px;padding:12px 14px;font-size:12.5px;color:#0369a1;margin-top:12px;line-height:1.5}' +
  '.faq-item{border-top:1px solid var(--border);padding:14px 0}.faq-item:last-child{border-bottom:1px solid var(--border)}' +
  '.faq-q{font-size:13.5px;font-weight:700}.faq-a{font-size:12.5px;color:var(--muted);line-height:1.6;margin-top:8px}' +
  '.cta-link{display:block;text-align:center;background:var(--text);color:#fff;text-decoration:none;border-radius:12px;padding:14px;font-size:14.5px;font-weight:700;margin-top:4px}' +
  '.cta-link.secundair{background:transparent;color:var(--text);border:1.5px solid var(--border);margin-top:10px}' +
  '.data-tabel{width:100%;border-collapse:collapse;font-size:13px}' +
  '.data-tabel th{text-align:left;color:var(--muted);font-weight:600;font-size:10.5px;text-transform:uppercase;letter-spacing:.3px;padding:5px 6px;border-bottom:1.5px solid var(--border)}' +
  '.data-tabel td{padding:9px 6px;border-bottom:1px solid var(--border);color:var(--text)}.data-tabel tr:last-child td{border-bottom:none}' +
  '.data-tabel a{color:var(--text);text-decoration:none;font-weight:600}.data-tabel a:hover{color:var(--oranje)}' +
  '.data-tabel .beter{color:var(--green);font-weight:700}' +
  '.deal-badge{display:inline-block;background:#dcfce7;color:#15803d;border-radius:20px;padding:2px 9px;font-size:11.5px;font-weight:700}' +
  '.tile-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}' +
  '.tile{background:var(--bg);border:1px solid var(--border);border-radius:10px;padding:10px 12px;text-decoration:none;color:inherit;display:block}' +
  '.tile-lbl{display:block;font-size:11.5px;color:var(--muted);margin-bottom:2px}.tile strong{font-size:14px;color:var(--text)}' +
  '@media(max-width:480px){.results-grid{grid-template-columns:1fr 1fr}}';
function buildMarktPage(merkSlug, modelSlug, merkName, modelName, filtered, alleModelStats) {
  const naam = merkName + ' ' + modelName;
  const gemPrijs = filtered.length ? Math.round(filtered.reduce(function(s,l){return s+(l.prijs||0);},0)/filtered.length) : 0;
  const medPrijs = filtered.length ? [...filtered].sort(function(a,b){return (a.prijs||0)-(b.prijs||0);})[Math.floor(filtered.length/2)].prijs : 0;
  const kmWaarden = filtered.filter(function(a){return a.km!=null;}).map(function(a){return a.km;}).sort(function(a,b){return a-b;});
  const medKm = kmWaarden.length ? kmWaarden[Math.floor(kmWaarden.length/2)] : null;
  const afschrijving = filtered.find(function(a){return a.afschrijvingJaar && a.afschrijvingKm;}) || null;
  const key = marktSegmentKey(filtered[0].merk, filtered[0].model);
  const reeks = MARKT_HISTORIE
    .map(function(d){ return { datum: d.datum, seg: d.segmenten && d.segmenten[key] }; })
    .filter(function(x){ return x.seg && x.seg.n >= 3; })
    .sort(function(a,b){ return a.datum < b.datum ? -1 : (a.datum > b.datum ? 1 : 0); });
  const trend = reeks.length >= 2
    ? (function(){
        const eerste = reeks[0].seg.med, laatste = reeks[reeks.length-1].seg.med;
        const delta = laatste - eerste;
        const pct = eerste ? Math.round(delta/eerste*1000)/10 : 0;
        return { nDagen: reeks.length, delta: delta, pct: pct, huidig: laatste };
      })()
    : null;
  const richting = trend ? (trend.delta < -1 ? 'omlaag' : trend.delta > 1 ? 'omhoog' : 'stabiel') : 'stabiel';
  const trendTekst = trend
    ? (richting==='omlaag' ? 'gedaald met ' + String(Math.abs(trend.pct)).replace('.', ',') + '%' : richting==='omhoog' ? 'gestegen met ' + String(trend.pct).replace('.', ',') + '%' : 'nagenoeg stabiel gebleven')
    : null;
  // Zelfde betrouwbaarheids-conventie als de Marktanalyse-modal: bij weinig
  // advertenties (vooral nichemodellen) kan een trendpercentage stellig
  // klinken terwijl het feitelijk ruis is (bv. +66,9% op een handvol
  // advertenties). Boodschap toevoegen i.p.v. de trend zelf verbergen --
  // maar de interpretatieve "kopen of verkopen"-vraag hieronder juist wél
  // weglaten bij een te dunne steekproef, want een geïndexeerde, expliciete
  // koop/verkoopaanbeveling gebaseerd op ruis is misleidend, ook mét caveat.
  const betrouw = betrouwbaarheidsTekst(filtered.length);
  const voldoendeVoorDuiding = filtered.length >= 30;
  // Zelfde aanbod-schaarste-drempels als de Marktanalyse-modal (index.html) --
  // filtered ÍS hier al het merk+model-segment (deze pagina's hebben geen
  // extra jaar/brandstof-subfilter), dus filtered.length is direct de
  // segmentgrootte, geen aparte berekening nodig zoals in de modal.
  const schaarsteCls = filtered.length >= 150 ? 'ruim' : filtered.length >= 40 ? 'normaal' : 'beperkt';
  const schaarsteLbl = filtered.length >= 150 ? 'Ruim aanbod' : filtered.length >= 40 ? 'Normaal aanbod' : 'Beperkt aanbod';

  // Vier extra secties die tot nu toe alleen in de JS-gerenderde Marktanalyse-
  // modal zaten (histogram, bouwjaarverdeling, top-deals, vergelijkbare
  // modellen, regionaal aanbod) -- hier als echte, crawlbare content op basis
  // van dezelfde, gedeelde berekeningen uit lib/carkijker-core.js. Regionaal
  // toont bewust de steden met het meeste aanbod i.p.v. "vergelijk met mijn
  // plaats" (dat heeft de bezoekerslocatie nodig, dus geen vaste content).
  const prijzen = filtered.map(function(a){return a.prijs;}).filter(function(p){return p>=500;});
  const histogram = berekenPrijsHistogram(prijzen);
  const jaarVerdeling = berekenJaarVerdeling(filtered);
  const topDeals = medPrijs ? berekenTopDeals(filtered, medPrijs, 5) : [];
  const vergelijkbaar = alleModelStats ? vindVergelijkbareModellen(alleModelStats, filtered[0].merk, filtered[0].model, 2) : null;
  const regionaleTop = berekenRegionaleTop(filtered, 5);

  // Title/meta zijn op de zoekvraag geschreven (GSC dec '26: top-10-posities
  // met 0% CTR op "Marktanalyse X: prijstrend en afschrijving"). Wie zoekt
  // typt "<model> tweedehands", "<model> prijs" of "inruilwaarde <model>",
  // niet "marktanalyse". Mediaanprijs + maand in de title geven een concreet,
  // actueel antwoord in het zoekresultaat; /occasions/ houdt "kopen".
  const maandJaar = MAANDEN_KORT[new Date().getMonth()] + ' ' + new Date().getFullYear();
  const pageTitle = naam + ' tweedehands: prijs' + (medPrijs ? ' &euro; ' + fmt(medPrijs) : '') + ' en afschrijving (' + maandJaar + ')';
  const metaDesc = 'Een tweedehands ' + naam + ' kost nu ' + (medPrijs ? 'mediaan &euro; ' + fmt(medPrijs) + ', ' : '') +
    'op basis van ' + filtered.length + ' advertentie' + (filtered.length === 1 ? '' : 's') + '.' +
    (trend && voldoendeVoorDuiding ? ' Prijs ' + trendTekst + ' in ' + trend.nDagen + ' dagen.' : '') +
    (afschrijving ? ' Afschrijving ca. &euro; ' + fmt(afschrijving.afschrijvingJaar) + ' per jaar.' : '') +
    ' Zo bepaal je ook wat jouw ' + naam + ' waard is.';

  const faqItems = [];
  if (medPrijs) {
    faqItems.push({
      q: 'Wat kost een tweedehands ' + naam + '?',
      a: 'Een tweedehands ' + naam + ' kost op Carkijker nu mediaan &euro; ' + fmt(medPrijs) + ', op basis van ' + filtered.length + ' actuele advertentie' + (filtered.length === 1 ? '' : 's') +
        (medKm ? ' met een mediane kilometerstand van ' + fmt(medKm) + ' km' : '') + '. De helft van het aanbod is goedkoper, de helft duurder; bouwjaar en kilometerstand bepalen waar een auto in die verdeling valt.',
    });
    faqItems.push({
      q: 'Wat is mijn ' + naam + ' waard?',
      a: 'De vraagprijzen hierboven zijn een bovengrens voor wat je bij verkoop vraagt: particulier verkopen levert meestal iets minder op dan de vraagprijs van een dealer, inruilen nog minder. Vergelijk jouw bouwjaar en kilometerstand met de verdeling op deze pagina, of bereken de inruilwaarde met de calculator van Carkijker.',
    });
  }
  if (trend) {
    faqItems.push({
      q: 'Hoe heeft de prijs van een tweedehands ' + naam + ' zich ontwikkeld?',
      a: 'De mediaanprijs van een tweedehands ' + naam + ' op Carkijker is de afgelopen ' + trend.nDagen + ' dagen ' + trendTekst + ', naar &euro; ' + fmt(trend.huidig) + ' nu.' + (betrouw ? ' ' + betrouw : ''),
    });
  }
  if (afschrijving) {
    faqItems.push({
      q: 'Hoeveel verliest een ' + naam + ' aan waarde?',
      a: 'Op basis van vergelijkbare advertenties (gecorrigeerd voor bouwjaar en kilometerstand) verliest een ' + naam + ' gemiddeld ongeveer &euro; ' + fmt(afschrijving.afschrijvingJaar) + ' per jaar, en &euro; ' + fmt(afschrijving.afschrijvingKm) + ' bij een verdubbeling van de kilometerstand.',
    });
  }
  if (trend && voldoendeVoorDuiding) {
    const duiding = richting === 'omlaag'
      ? 'De prijs beweegt momenteel in het voordeel van kopers: een ' + naam + ' is de afgelopen periode goedkoper geworden. Voor verkopers kan het lonen niet te lang te wachten als deze trend doorzet.'
      : richting === 'omhoog'
        ? 'De prijs beweegt momenteel in het voordeel van verkopers: een ' + naam + ' is de afgelopen periode duurder geworden. Kopers doen er goed aan de markt te blijven volgen voordat de vraagprijs verder oploopt.'
        : 'De prijs is de afgelopen periode nauwelijks veranderd, geen duidelijk voor- of nadeel voor kopers of verkopers op dit moment.';
    faqItems.push({
      q: 'Is nu een goed moment om een ' + naam + ' te kopen of verkopen?',
      a: duiding,
    });
  }
  const faqSchema = faqItems.length ? { '@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': faqItems.map(function(f){
    return { '@type': 'Question', 'name': f.q, 'acceptedAnswer': { '@type': 'Answer', 'text': f.a.replace(/&euro;/g, 'EUR') } };
  }) } : null;
  const bcSchema = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Carkijker', item: SITE_ORIGIN + '/' },
    { '@type': 'ListItem', position: 2, name: 'Occasions', item: SITE_ORIGIN + '/occasions/' },
    { '@type': 'ListItem', position: 3, name: merkName, item: SITE_ORIGIN + '/occasions/' + merkSlug + '/' },
    { '@type': 'ListItem', position: 4, name: 'Marktanalyse ' + naam, item: SITE_ORIGIN + '/marktanalyse/' + merkSlug + '/' + modelSlug + '/' },
  ] };

  return '<!doctype html><html lang="nl"><head>' +
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    GA_SNIPPET + OUT_TRACK_SNIPPET +
    '<title>' + pageTitle + ' | Carkijker</title>' +
    '<meta name="description" content="' + metaDesc + '">' +
    '<link rel="canonical" href="' + SITE_ORIGIN + '/marktanalyse/' + merkSlug + '/' + modelSlug + '/">' +
    '<script type="application/ld+json">' + safeJsonLd(bcSchema) + '<\/script>' +
    (faqSchema ? '<script type="application/ld+json">' + safeJsonLd(faqSchema) + '<\/script>' : '') +
    '<style>' + MARKT_STYLE + '</style></head><body>' +
    '<nav><a href="/" class="logo">Car<span>kijker</span></a><a href="/occasions/" class="crumb">Occasions</a><a href="/marktanalyse/" class="crumb">Marktanalyse</a><a href="/occasions/' + merkSlug + '/" class="crumb">' + merkName + '</a></nav>' +
    '<div class="hero"><h1>Tweedehands ' + naam + ': prijs, waarde en afschrijving</h1><p>Prijstrend, afschrijving en marktdata op basis van ' + filtered.length + ' actuele advertenties, dagelijks bijgewerkt</p></div>' +
    '<div class="page">' +
    '<div class="results"><div class="results-title">Op dit moment</div><div class="results-grid">' +
    '<a href="/occasions/' + merkSlug + '/' + modelSlug + '/" class="result-item"><div class="result-label">Aanbod</div><div class="result-amount">' + filtered.length + '</div><div class="result-sub">occasions</div></a>' +
    (medPrijs ? '<a href="/occasions/' + merkSlug + '/' + modelSlug + '/" class="result-item"><div class="result-label">Mediaanprijs</div><div class="result-amount">&euro; ' + fmt(medPrijs) + '</div></a>' : '') +
    (gemPrijs ? '<a href="/occasions/' + merkSlug + '/' + modelSlug + '/" class="result-item"><div class="result-label">Gem. vraagprijs</div><div class="result-amount">&euro; ' + fmt(gemPrijs) + '</div></a>' : '') +
    (medKm ? '<a href="/occasions/' + merkSlug + '/' + modelSlug + '/" class="result-item"><div class="result-label">Mediaan km-stand</div><div class="result-amount">' + Math.round(medKm/1000) + 'k km</div></a>' : '') +
    '</div><span class="schaarste-badge ' + schaarsteCls + '">' + schaarsteLbl + '</span></div>' +
    (trend
      ? '<div class="card"><div class="card-title">' + icoon('stijgend') + 'Prijsontwikkeling (laatste ' + trend.nDagen + ' dagen)</div>' +
        '<div class="trend-row"><span class="trend-badge ' + richting + '">' + (richting === 'omlaag' ? '&#8600;' : richting === 'omhoog' ? '&#8599;' : '&#8594;') + ' ' + (trend.delta < 0 ? '-' : trend.delta > 0 ? '+' : '') + Math.abs(trend.pct) + '%</span>' +
        '<span class="trend-sub">mediaanprijs ' + trendTekst + ', nu &euro; ' + fmt(trend.huidig) + '</span></div>' +
        bouwPrijsChart(reeks) +
        '<div class="chart-labels"><span>' + fmtDatumKort(reeks[0].datum) + '</span><span>' + fmtDatumKort(reeks[reeks.length-1].datum) + '</span></div>' +
        (betrouw ? '<p style="font-size:11.5px;color:var(--muted);margin-top:10px">' + betrouw + '</p>' : '') +
        '</div>'
      : '<div class="card"><div class="card-title">' + icoon('stijgend') + 'Prijsontwikkeling</div><p style="font-size:13px;color:var(--muted)">Nog onvoldoende historische data voor een betrouwbare trend van deze specifieke combinatie. Kom later terug, dit wordt dagelijks bijgewerkt.</p></div>') +
    (histogram
      ? '<div class="card"><div class="card-title">' + icoon('grafiek') + 'Prijsverdeling</div>' + bouwHistogramChart(histogram) + '</div>'
      : '') +
    (jaarVerdeling.jaren.length
      ? '<div class="card"><div class="card-title">' + icoon('kalender') + 'Aanbod per bouwjaar</div>' + bouwJaarChart(jaarVerdeling) + '</div>'
      : '') +
    (afschrijving
      ? '<div class="card"><div class="card-title">' + icoon('dalend') + 'Afschrijving</div><p style="font-size:13.5px;color:var(--muted);line-height:1.6">Op basis van vergelijkbare advertenties (gecorrigeerd voor bouwjaar en kilometerstand) verliest een ' + naam + ' gemiddeld ongeveer <strong style="color:var(--text)">&euro; ' + fmt(afschrijving.afschrijvingJaar) + ' per jaar</strong> en <strong style="color:var(--text)">&euro; ' + fmt(afschrijving.afschrijvingKm) + '</strong> bij een verdubbeling van de kilometerstand.</p></div>'
      : '') +
    (topDeals.length
      ? '<div class="card"><div class="card-title">' + icoon('label') + 'Opvallende deals</div><table class="data-tabel"><thead><tr><th>Advertentie</th><th>Prijs</th><th>T.o.v. mediaan</th></tr></thead><tbody>' +
        topDeals.map(function(d){
          const a = d.advertentie;
          const titelKort = escHtml((a.titel||naam).slice(0,40)+((a.titel||'').length>40?'…':''));
          const link = a.url ? '<a href="'+escHtml(outUrl(a.url,a.bron))+'" target="_blank" rel="nofollow">'+titelKort+'</a>' : titelKort;
          return '<tr><td>'+link+'</td><td>&euro; '+fmt(a.prijs)+'</td><td><span class="deal-badge">'+d.pct+'%</span></td></tr>';
        }).join('') + '</tbody></table>' +
        '<div class="info-box">Selectie op basis van prijs, kilometerstand en bouwjaar t.o.v. vergelijkbare advertenties. Altijd zelf de advertentie en verkoper controleren.</div></div>'
      : '') +
    (vergelijkbaar && vergelijkbaar.vergelijkbaar.length
      ? '<div class="card"><div class="card-title">' + icoon('kolommen') + 'Vergelijkbare modellen</div><table class="data-tabel"><thead><tr><th></th><th>' + escHtml(naam) + '</th>' +
        vergelijkbaar.vergelijkbaar.map(function(s){ return '<th>' + escHtml(s.merk+' '+s.model) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        '<tr><td>Mediaan prijs</td><td>&euro; ' + fmt(vergelijkbaar.basis.mediaan) + '</td>' +
        vergelijkbaar.vergelijkbaar.map(function(s){ return '<td'+(s.mediaan<vergelijkbaar.basis.mediaan?' class="beter"':'')+'>&euro; '+fmt(s.mediaan)+'</td>'; }).join('') + '</tr>' +
        '<tr><td>Prijsspreiding (p25&ndash;p75)</td><td>&euro; ' + fmt(vergelijkbaar.basis.p25) + ' &ndash; &euro; ' + fmt(vergelijkbaar.basis.p75) + '</td>' +
        vergelijkbaar.vergelijkbaar.map(function(s){ return '<td>&euro; '+fmt(s.p25)+' &ndash; &euro; '+fmt(s.p75)+'</td>'; }).join('') + '</tr>' +
        '<tr><td>Aanbod</td><td>' + vergelijkbaar.basis.n + ' adv.</td>' +
        vergelijkbaar.vergelijkbaar.map(function(s){ return '<td'+(s.n>vergelijkbaar.basis.n?' class="beter"':'')+'>'+s.n+' adv.</td>'; }).join('') + '</tr>' +
        '</tbody></table><div class="info-box">Gekozen op basis van de dichtstbijzijnde mediaanprijs -- handig om te bepalen wélk model je gaat zoeken.</div></div>'
      : '') +
    (regionaleTop
      ? '<div class="card"><div class="card-title">' + icoon('locatie') + 'Aanbod per regio</div><table class="data-tabel"><thead><tr><th>Plaats</th><th>Advertenties</th><th>Mediaanprijs</th></tr></thead><tbody>' +
        regionaleTop.steden.map(function(s){ return '<tr><td>'+escHtml(s.locatie)+'</td><td>'+s.n+'</td><td>&euro; '+fmt(s.mediaan)+'</td></tr>'; }).join('') +
        '</tbody></table><div class="info-box">Landelijke mediaanprijs: &euro; ' + fmt(regionaleTop.landelijkMediaan) + ' (' + regionaleTop.landelijkN + ' advertenties).</div></div>'
      : '') +
    (faqItems.length
      ? '<div class="card"><div class="card-title">' + icoon('vraag') + 'Veelgestelde vragen</div>' + faqItems.map(function(f){ return '<div class="faq-item"><div class="faq-q">' + f.q + '</div><div class="faq-a">' + f.a + '</div></div>'; }).join('') + '</div>'
      : '') +
    '<a href="/occasions/' + merkSlug + '/' + modelSlug + '/" class="cta-link">Bekijk alle ' + naam + '-occasions &rarr;</a>' +
    '<a href="/inruilwaarde/" class="cta-link secundair">Wat is jouw huidige auto waard? &rarr;</a>' +
    '</div></body></html>';
}

// Landingspagina /marktanalyse/ -- de merkenranglijst (top-volume, top-
// goedkoopste merken) die in de modal alleen zichtbaar is zonder merk-
// selectie, hier als eigen crawlbare hub-pagina i.p.v. onbereikbare content.
// Linkt door naar de bestaande /occasions/<merk>/-pagina's (er bestaat geen
// merk-alleen /marktanalyse/<merk>/-pagina, alleen op merk+model-niveau).
function buildMarktIndexPage(listings) {
  const ranglijst = berekenMerkenRanglijst(listings, 10);
  const bcSchema = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Carkijker', item: SITE_ORIGIN + '/' },
    { '@type': 'ListItem', position: 2, name: 'Marktanalyse', item: SITE_ORIGIN + '/marktanalyse/' },
  ] };
  const rijMerk = function(m, waarde){
    const slug = slugifyMerk(m.merk);
    return '<a href="/occasions/'+slug+'/" class="tile"><span class="tile-lbl">'+escHtml(m.merk)+'</span><strong>'+waarde+'</strong></a>';
  };
  return '<!doctype html><html lang="nl"><head>' +
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    GA_SNIPPET + OUT_TRACK_SNIPPET +
    '<title>Marktanalyse tweedehands auto\'s: prijzen per merk | Carkijker</title>' +
    '<meta name="description" content="Vergelijk prijzen, aanbod en prijstrends van tweedehands auto\'s per merk en model. Gebaseerd op '+listings.length+' actuele advertenties, dagelijks bijgewerkt.">' +
    '<link rel="canonical" href="' + SITE_ORIGIN + '/marktanalyse/">' +
    '<script type="application/ld+json">' + safeJsonLd(bcSchema) + '<\/script>' +
    '<style>' + MARKT_STYLE + '</style></head><body>' +
    '<nav><a href="/" class="logo">Car<span>kijker</span></a><a href="/occasions/" class="crumb">Occasions</a><a href="/marktanalyse/" class="crumb">Marktanalyse</a></nav>' +
    '<div class="hero"><h1>Marktanalyse: tweedehands auto\'s per merk</h1><p>Prijzen, aanbod en trends op basis van ' + listings.length + ' actuele advertenties, dagelijks bijgewerkt</p></div>' +
    '<div class="page">' +
    '<div class="card"><div class="card-title">' + icoon('grafiek') + 'Meeste aanbod</div><div class="tile-grid">' +
    ranglijst.topVolume.map(function(m){ return rijMerk(m, m.n+' adv.'); }).join('') +
    '</div></div>' +
    '<div class="card"><div class="card-title">' + icoon('euro') + 'Goedkoopste merken (mediaanprijs, min. 20 advertenties)</div><div class="tile-grid">' +
    ranglijst.topGoedkoop.map(function(m){ return rijMerk(m, '&euro; '+fmt(m.mediaan)); }).join('') +
    '</div></div>' +
    '<p style="font-size:12.5px;color:var(--muted);text-align:center;margin-top:8px">Kies hierboven een merk voor het volledige aanbod, of bekijk de marktanalyse van een specifiek model via de merk- en modelpagina\'s.</p>' +
    '</div></body></html>';
}

function main() {
  if (!fs.existsSync(LISTINGS_PATH)) { console.error('listings.json niet gevonden'); process.exit(1); }
  const raw = JSON.parse(fs.readFileSync(LISTINGS_PATH, 'utf-8'));
  const listings = raw.listings || [];
  console.log('Geladen: ' + listings.length + ' listings');
  listings.forEach(function(a){ if(!a.merk) a.merk = extraheerMerk(a.titel||''); });
  // Eén keer voor de hele dataset berekend (i.p.v. per marktanalyse-pagina
  // opnieuw) -- zie de toelichting bij vindVergelijkbareModellen() in
  // lib/carkijker-core.js: dat zou anders de volledige dataset net zo vaak
  // opnieuw doorzoeken als er merk/model-pagina's zijn.
  const alleModelStats = berekenAlleModelStats(listings);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  let pageCount = 0;

  // Landelijke referentie voor de regionale prijsvergelijking op de stad-pagina's
  // (zie buildStadPage) -- één keer berekend i.p.v. per stad opnieuw.
  const landelijkeAutos = listings.filter(function(l){ return l.prijs != null && l.prijs >= 300 && l.prijs <= 500000; });
  const landGem = landelijkeAutos.length ? Math.round(landelijkeAutos.reduce(function(s,l){return s+l.prijs;},0)/landelijkeAutos.length) : 0;
  const landMerkTellingen = {};
  landelijkeAutos.forEach(function(l){ var m=l.merk||'onbekend'; landMerkTellingen[m]=(landMerkTellingen[m]||0)+1; });
  const landMerkAandeel = {};
  for (var _m in landMerkTellingen) landMerkAandeel[_m] = landMerkTellingen[_m] / landelijkeAutos.length;
  const landelijkeStats = { gem: landGem, merkAandeel: landMerkAandeel, brandstof: brandstofAandelen(landelijkeAutos) };

  CHINA_HUB_ACTIEF = chinaHubListings(listings).length >= CHINA_HUB_MIN;
  fs.writeFileSync(path.join(OUT_DIR, 'index.html'), buildPage({ merkSlug: null, modelSlug: null, filtered: listings, listings: listings }), 'utf-8');
  pageCount++; console.log('  [OK] /occasions/');

  fs.mkdirSync(MARKT_DIR, { recursive: true });
  fs.writeFileSync(path.join(MARKT_DIR, 'index.html'), buildMarktIndexPage(listings), 'utf-8');
  pageCount++; console.log('  [OK] /marktanalyse/');

  // Houdt bij welke top-level en merk/model-mappen dit run echt gegenereerd zijn,
  // zodat verweesde mappen van eerdere runs (merk/model dat onder de drempel is
  // gezakt) hieronder opgeruimd kunnen worden i.p.v. voor altijd te blijven staan.
  const validTopDirs = new Set();
  const validModelDirs = {};
  const validMarktDirs = {}; // orphan-cleanup voor /marktanalyse/<merk>/<model>/, zie buildMarktPage()

  const merkCounts = {};
  listings.forEach(function(a){ const m=(a.merk||'').toLowerCase().trim(); if(m) merkCounts[m]=(merkCounts[m]||0)+1; });

  Object.entries(merkCounts).filter(function(e){return e[1]>=MIN_MERK_COUNT;}).sort(function(a,b){return b[1]-a[1];}).forEach(function(entry) {
    // merkKey: rauwe merknaam (kan spaties/"&"/diakrieten bevatten, bv. "alfa
    // romeo", "lynk & co", "citroën") -- alléén voor het matchen tegen
    // advertentie-merk/titel hieronder. merkSlug: geslugifyde vorm, de enige
    // die nog als mapnaam/URL-padsegment gebruikt wordt (zie slugifyMerk()
    // hierboven voor waarom -- dit was de bron van 65 "Page with redirect"-
    // meldingen in Google Search Console, sep '26).
    const merkKey = entry[0];
    const merkSlug = slugifyMerk(merkKey);
    const filtered = listings.filter(function(a){
      const m=(a.merk||'').toLowerCase().trim();
      return m===merkKey||m.includes(merkKey)||(merkKey==='vw'&&(m==='volkswagen'||(a.titel||'').toLowerCase().startsWith('volkswagen')));
    });
    if (filtered.length < MIN_MERK_COUNT) return;
    const merkDir = path.join(OUT_DIR, merkSlug);
    fs.mkdirSync(merkDir, { recursive: true });
    validTopDirs.add(merkSlug);
    validModelDirs[merkSlug] = new Set();
    validMarktDirs[merkSlug] = new Set();

    const mc = {};
    const modelGroepen = []; // voor de prijstabel op de merkpagina
    const samengesteld = {}; // slug -> modelnaam zoals de scraper die herkent
    const prefixen = new Set();
    // Sla de volledige merknaam over, ook als die uit meerdere woorden bestaat
    // (bv. "alfa romeo", "land rover", "aston martin", "lynk & co") -- anders wordt
    // het tweede woord van de merknaam zélf (bv. "romeo", "rover", "martin") ten
    // onrechte als modelnaam gezien. Elk woord van de RAUWE merknaam (merkKey,
    // niet de geslugifyde merkSlug -- die heeft geen spaties meer om op te
    // splitsen) wordt tegen de titel gematcht, waarbij een los "&"-teken in de
    // titel wordt overgeslagen (sommige advertenties spellen "Lynk & Co" zonder
    // het teken). Begint de titel niet met de merknaam (de verzamelcategorie
    // "overig" bv. is geen woord uit de advertentietitel zelf), dan valt dit
    // terug op de oude aanname van precies één woord vóór het model, zodat dat
    // gedrag daar ongewijzigd blijft.
    // # en ? zijn ongeldig in gedeployde bestandsnamen (Netlify) en werken sowieso
    // niet als padsegment in een URL (# is een fragment-scheidingsteken) — verwijderen
    // vóórdat dit als mapnaam/modelSlug gebruikt wordt (bv. modelnamen als "Smart #1").
    const merkWoorden = merkKey.split(' ').filter(function(x){ return x && x !== '&'; });
    filtered.forEach(function(a){
      const w = (a.titel||'').toLowerCase().split(' ');
      let idx = 0;
      if (w[0] === merkWoorden[0]) {
        merkWoorden.forEach(function(mw){ while (w[idx] === '&') idx++; if (w[idx] === mw) idx++; });
        while (w[idx] === '&') idx++;
      } else {
        idx = 1;
      }
      if (w.length > idx) {
        // Trailing komma (bv. bij chassisaanduidingen als "109," of "88,") eraf
        // strippen vóór de puur-numerieke check, anders glipt zo'n aanduiding
        // er als "model" doorheen terwijl het gewoon een getal is.
        const m = (w[idx]||'').replace(/[#?]/g,'').replace(/,+$/,'');
        // Puur numerieke modellen (Peugeot 208, Mazda 3, Omoda 5, Jaecoo 7,
        // Fiat 500) vielen hier altijd af, omdat een los getal in een titel
        // ook een bouwjaar of motorinhoud kan zijn. Herkent de scraper het
        // getal echter als model (a.model), dan is het wel een model: filter
        // die pagina dan op a.model i.p.v. op het titelwoord, zodat "208" niet
        // ook de "e-208"-advertenties meeneemt.
        const msNum = (m && /^\d+$/.test(m) && a.model) ? slugifyModel(a.model) : '';
        if (msNum && msNum === m) {
          samengesteld[m] = a.model; a._modelSlug = m;
          mc[m] = (mc[m]||0) + 1;
        } else if (m && m.length>1 && !/^\d+$/.test(m)) {
          // Modellen van twee woorden ("Model 3", "Range Rover", "Santa Fe"):
          // het eerste titelwoord alleen is dan te grof en gooit bv. Tesla
          // Model 3, Y, S en X op één pagina /tesla/model/. Begint het door de
          // scraper herkende model (a.model) met dit woord, dan telt het
          // volledige model als slug.
          const ms = a.model ? slugifyModel(a.model) : '';
          if (ms && ms.indexOf(m + '-') === 0) {
            samengesteld[ms] = a.model; prefixen.add(m); a._modelSlug = ms;
            mc[ms]=(mc[ms]||0)+1;
          } else {
            mc[m]=(mc[m]||0)+1;
          }
        }
      }
    });
    // Het losse prefixwoord ("model") alleen schrappen als er nauwelijks
    // advertenties overblijven (minder dan 10% van de samengestelde modellen):
    // bij Tesla vormen de paar titels zonder herkend model anders een
    // restpagina /tesla/model/. Bij "C3" naast "C3 Aircross" of "Mustang"
    // naast "Mustang Mach-E" is het losse model een eigen auto en blijft het.
    schrapKalePrefixen(mc, prefixen);
    Object.entries(mc).filter(function(e){return e[1]>=MIN_MODEL_COUNT;}).sort(function(a,b){return b[1]-a[1];}).slice(0,MAX_MODELS).forEach(function(me){
      const modelSlug=me[0];
      const mf=samengesteld[modelSlug]
        ? filtered.filter(function(a){return a._modelSlug===modelSlug;})
        // Heel woord, geen substring: includes('tt') ving ook "Attraction" en
        // zette zo 685 advertenties op /occasions/audi/tt/.
        : filtered.filter(function(a){return (a.titel||'').toLowerCase().split(/\s+/).some(function(w){return w.replace(/[#?]/g,'').replace(/,+$/,'')===modelSlug;});});
      const modelNaam=samengesteld[modelSlug]||null;
      if(mf.length<MIN_MODEL_COUNT) return;
      const mDir=path.join(merkDir,modelSlug);
      fs.mkdirSync(mDir,{recursive:true});
      fs.writeFileSync(path.join(mDir,'index.html'),buildPage({merkSlug:merkSlug,modelSlug:modelSlug,modelNaam:modelNaam,filtered:mf,listings:listings}),'utf-8');
      pageCount++; console.log('    [OK] /occasions/'+merkSlug+'/'+modelSlug+'/ ('+mf.length+')');
      validModelDirs[merkSlug].add(modelSlug);
      modelGroepen.push({ slug: modelSlug, naam: modelNaam || (/\d/.test(modelSlug) || modelSlug.length <= 2 ? modelSlug.toUpperCase() : cap(modelSlug)), items: mf });

      // Marktanalyse-pagina (prijstrend + afschrijving) voor dezelfde merk/model-
      // combinatie -- zie toelichting bij buildMarktPage() hierboven.
      const marktModelDir = path.join(MARKT_DIR, merkSlug, modelSlug);
      fs.mkdirSync(marktModelDir, { recursive: true });
      fs.writeFileSync(path.join(marktModelDir, 'index.html'), buildMarktPage(merkSlug, modelSlug, slugToDisplay(merkSlug), modelNaam || cap(modelSlug), mf, alleModelStats), 'utf-8');
      pageCount++; console.log('      [OK] /marktanalyse/'+merkSlug+'/'+modelSlug+'/');
      validMarktDirs[merkSlug].add(modelSlug);
    });
    // Merkpagina na de modellen, zodat de prijstabel per model erop kan.
    fs.writeFileSync(path.join(merkDir, 'index.html'), buildPage({ merkSlug: merkSlug, modelSlug: null, filtered: filtered, listings: listings, modelGroepen: modelGroepen }), 'utf-8');
    pageCount++; console.log('  [OK] /occasions/'+merkSlug+'/ ('+filtered.length+')');
  });

  updateHomepageMerkenLinks(merkCounts);
  updateHomepageStedenLinks(STEDEN);
  updateHomepageStats(listings.length);
  updateLlmsTxtMerken(merkCounts);

  // Merk/model-URLs verzamelen voor de sitemap (encodeURIComponent i.v.m.
  // merknamen met een spatie, zoals "alfa romeo" of "aston martin").
  const generatedMerkUrls = [];
  for (const merkSlug of Object.keys(validModelDirs)) {
    generatedMerkUrls.push('occasions/' + encodeURIComponent(merkSlug) + '/');
    for (const modelSlug of validModelDirs[merkSlug]) {
      generatedMerkUrls.push('occasions/' + encodeURIComponent(merkSlug) + '/' + encodeURIComponent(modelSlug) + '/');
    }
  }
  for (const merkSlug of Object.keys(validMarktDirs)) {
    for (const modelSlug of validMarktDirs[merkSlug]) {
      generatedMerkUrls.push('marktanalyse/' + encodeURIComponent(merkSlug) + '/' + encodeURIComponent(modelSlug) + '/');
    }
  }

  // Regiopagina's per stad
  const OUT_STAD = OUT_DIR;
  const generatedStadUrls = [];
  for (const [stadSlug, stad] of Object.entries(STEDEN)) {
    const filtered = listings.filter(l => {
      const loc = (l.locatie || l.stad || '').toLowerCase();
      return loc.includes(stad.naam.toLowerCase()) || loc.includes(stadSlug);
    });
    if (filtered.length < 3) continue;
    const stadDir = path.join(OUT_STAD, stadSlug);
    fs.mkdirSync(stadDir, {recursive: true});
    fs.writeFileSync(path.join(stadDir, 'index.html'), buildStadPage(stadSlug, stad, filtered, listings, landelijkeStats), 'utf-8');
    generatedStadUrls.push('occasions/'+stadSlug+'/');
    pageCount++;
    console.log('  [OK] /occasions/'+stadSlug+'/ ('+filtered.length+')');
    validTopDirs.add(stadSlug);
  }

  // Verzamelpagina Chinese elektrische merken (na de merkpagina's: linkt alleen
  // naar merk- en marktanalysepagina's die deze run echt bestaan).
  if (CHINA_HUB_ACTIEF) {
    const hubDir = path.join(OUT_DIR, CHINA_HUB_SLUG);
    fs.mkdirSync(hubDir, { recursive: true });
    fs.writeFileSync(path.join(hubDir, 'index.html'), buildChineseEvPage(listings, validTopDirs, validMarktDirs), 'utf-8');
    generatedStadUrls.push('occasions/' + CHINA_HUB_SLUG + '/');
    validTopDirs.add(CHINA_HUB_SLUG);
    pageCount++; console.log('  [OK] /occasions/' + CHINA_HUB_SLUG + '/ (' + chinaHubListings(listings).length + ')');
  }

  // Verweesde mappen opruimen: merk/model/stad-combinaties die niet meer aan de
  // huidige drempels voldoen (of niet meer bestaan) blijven anders voor altijd
  // als dode statische pagina's staan.
  let removedCount = 0;
  fs.readdirSync(OUT_DIR, { withFileTypes: true }).forEach(function(entry) {
    if (!entry.isDirectory()) return;
    const topDir = path.join(OUT_DIR, entry.name);
    if (!validTopDirs.has(entry.name)) {
      fs.rmSync(topDir, { recursive: true, force: true });
      removedCount++;
      console.log('  [VERWIJDERD] /occasions/'+entry.name+'/ (voldoet niet meer aan drempel)');
      return;
    }
    const models = validModelDirs[entry.name];
    if (!models) return; // stad-map, heeft geen submappen
    fs.readdirSync(topDir, { withFileTypes: true }).forEach(function(sub) {
      if (!sub.isDirectory()) return;
      if (!models.has(sub.name)) {
        fs.rmSync(path.join(topDir, sub.name), { recursive: true, force: true });
        removedCount++;
        console.log('    [VERWIJDERD] /occasions/'+entry.name+'/'+sub.name+'/ (voldoet niet meer aan drempel)');
      }
    });
  });
  // Zelfde opruiming voor /marktanalyse/<merk>/<model>/ -- deze boom heeft geen
  // merk-alleen-pagina's (marktHref valt daarvoor terug op /?markt=, zie
  // buildPage()), dus alleen de modelmappen per merk hoeven gecontroleerd.
  if (fs.existsSync(MARKT_DIR)) {
    fs.readdirSync(MARKT_DIR, { withFileTypes: true }).forEach(function(entry) {
      if (!entry.isDirectory()) return;
      const merkDir = path.join(MARKT_DIR, entry.name);
      const models = validMarktDirs[entry.name];
      if (!models) {
        fs.rmSync(merkDir, { recursive: true, force: true });
        removedCount++;
        console.log('  [VERWIJDERD] /marktanalyse/'+entry.name+'/ (merk voldoet niet meer aan drempel)');
        return;
      }
      fs.readdirSync(merkDir, { withFileTypes: true }).forEach(function(sub) {
        if (!sub.isDirectory()) return;
        if (!models.has(sub.name)) {
          fs.rmSync(path.join(merkDir, sub.name), { recursive: true, force: true });
          removedCount++;
          console.log('    [VERWIJDERD] /marktanalyse/'+entry.name+'/'+sub.name+'/ (voldoet niet meer aan drempel)');
        }
      });
    });
  }
  if (removedCount) console.log(removedCount + ' verweesde pagina(\'s) opgeruimd');

  // Sitemap bijwerken
  // Eerder ontbraken hier /occasions/ zelf, /tco/, en alle merk/model-pagina's
  // (alleen de stad-pagina's werden toegevoegd) -- 400+ pagina's stonden
  // daardoor niet in de sitemap.
  const sitemapPath = path.join(process.cwd(), 'sitemap.xml');
  if (fs.existsSync(sitemapPath)) {
    let sitemap = fs.readFileSync(sitemapPath, 'utf-8');
    const today = new Date().toISOString().slice(0,10);
    const base = 'https://carkijker.nl/';
    const vasteUrls = ['occasions/', 'tco/', 'inruilwaarde/', 'kentekencheck/', 'marktanalyse/', 'over-ons/'];
    const allUrls = [...vasteUrls, ...generatedMerkUrls, ...generatedStadUrls]
      .filter(function(u){ return !NOINDEX_PATHS.has(decodeURIComponent(u)); });
    let removed = 0;
    NOINDEX_PATHS.forEach(function(u){
      const parts = u.split('/').map(encodeURIComponent).join('/');
      const re = new RegExp('\\n?\\s*<url><loc>' + (base + parts).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '</loc>.*?</url>', 'g');
      const voor = sitemap.length; sitemap = sitemap.replace(re, ''); if (sitemap.length < voor) removed++;
    });
    let added = 0;
    for (const u of allUrls) {
      const full = base + u;
      // Exacte <loc>-match i.p.v. sitemap.includes(full): "occasions/" zit
      // als prefix in élke merk/model/stad-URL, dus een losse substring-check
      // dacht ten onrechte dat die al aanwezig was.
      if (!sitemap.includes('<loc>'+full+'</loc>')) {
        const prio = u === 'occasions/' ? '0.8' : (u.split('/').length > 3 ? '0.5' : '0.6');
        const entry = '  <url><loc>'+full+'</loc><lastmod>'+today+'</lastmod><changefreq>weekly</changefreq><priority>'+prio+'</priority></url>';
        sitemap = sitemap.replace('</urlset>', entry + '\n</urlset>');
        added++;
      }
    }
    fs.writeFileSync(sitemapPath, sitemap, 'utf-8');
    console.log('Sitemap bijgewerkt: '+added+' nieuwe URLs (van '+allUrls.length+' gecontroleerd), '+removed+' noindex-pagina\'s verwijderd');
  }

  console.log('\nKlaar: '+pageCount+' pagina\'s gegenereerd in '+OUT_DIR);
}

main();
