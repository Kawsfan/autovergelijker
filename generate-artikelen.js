#!/usr/bin/env node
// generate-artikelen.js
// Genereert statische HTML-pagina's voor /artikelen/* vanuit data/artikelen/*.json
//
// INTERNE LINKING (belangrijk bij het schrijven van een nieuw artikel!):
// elk artikel dat een specifiek merk/model noemt, moet daarnaar linken op
// /occasions/[merk]/ of /occasions/[merk]/[model]/ (zie occasions/ voor de
// bestaande slugs -- let op afwijkende schrijfwijzen zoals "e-5008" i.p.v.
// "5008"). Twee plekken om dat te doen:
//   1. Inline in `secties[].html`, op de eerste natuurlijke vermelding van
//      het merk/model (net als de bestaande RDW/NAP-links in de checklist).
//   2. In `gerelateerd` -- mag een los {label,url}-object zijn, of een array
//      van meerdere, voor artikelen die naar meerdere modellen/merken
//      kunnen linken. Wijs bij voorkeur naar de specifieke occasion-pagina
//      i.p.v. de homepage ("/"): dat is de indexeerbare landingspagina en
//      geeft de meeste SEO-waarde door.
// Zonder deze links wordt het artikel een SEO-doodlopend eind: geen
// linkwaarde naar de 450+ occasions-pagina's, wat groei onnodig afremt.

const fs   = require('fs');
const path = require('path');

const ART_DIR      = path.join(__dirname, 'data', 'artikelen');
const OUT_DIR       = path.join(__dirname, 'artikelen');
const SITE_ORIGIN   = 'https://carkijker.nl';
const LISTINGS_PATH = path.join(__dirname, 'data', 'listings.json');
const GA_SNIPPET =
  '<script async src="https://www.googletagmanager.com/gtag/js?id=G-TD2KWCXTV3"><\/script>' +
  '<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}' +
  "gtag('js',new Date());gtag('config','G-TD2KWCXTV3');<\/script>";

function fmtDatum(iso) {
  const d = new Date(iso + 'T12:00:00');
  return d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });
}

function slugifyKop(kop) {
  return kop.toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

// ── MARKDOWN-ALTERNATIEF (/artikelen/<slug>.md) ─────────────────────────────
// Naast elke HTML-artikelpagina genereren we ook een platte markdown-versie:
// voor een LLM/AI-agent is dat veel minder tokens dan de HTML (geen nav,
// geen <style>, geen JSON-LD) voor exact dezelfde inhoud. secties[].html
// gebruikt in de praktijk maar een klein, vast setje tags (a/strong/em/h3/
// ul/ol/li/p/table -- gecontroleerd via alle bestaande artikelen in data/artikelen/),
// dus een kleine op-maat conversie i.p.v. een externe HTML->MD-library.
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ', eacute: 'é', agrave: 'à', euro: '€', minus: '−', ndash: '–' };
function decodeEntities(s) {
  return s.replace(/&(#?\w+);/g, (m, code) => (code in ENTITIES ? ENTITIES[code] : m));
}

function inlineToMd(html) {
  return decodeEntities(
    html
      .replace(/<a\s+href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g, '[$2]($1)')
      .replace(/<(strong|b)>([\s\S]*?)<\/\1>/g, '**$2**')
      .replace(/<(em|i)>([\s\S]*?)<\/\1>/g, '*$2*')
      .replace(/<[^>]+>/g, '')
  ).trim();
}

// Een vergelijkingstabel (<table> met <tr>/<th>/<td>, eerste rij = kop) wordt
// een markdown-tabel: voor een AI-agent de makkelijkst te citeren vorm.
function tableToMd(inhoud) {
  const rijen = [...inhoud.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(r =>
    [...r[1].matchAll(/<t[hd]>([\s\S]*?)<\/t[hd]>/g)].map(c => inlineToMd(c[1]).replace(/\|/g, '\\|')));
  if (!rijen.length) return '';
  const regel = cellen => '| ' + cellen.join(' | ') + ' |';
  return [regel(rijen[0]), regel(rijen[0].map(() => '---'))].concat(rijen.slice(1).map(regel)).join('\n');
}

function htmlToMarkdown(html) {
  const blokken = [...html.matchAll(/<(p|h3|ul|ol|table)>([\s\S]*?)<\/\1>/g)];
  return blokken.map(([, tag, inhoud]) => {
    if (tag === 'p') return inlineToMd(inhoud);
    if (tag === 'h3') return '### ' + inlineToMd(inhoud);
    if (tag === 'table') return tableToMd(inhoud);
    const items = [...inhoud.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(m => inlineToMd(m[1]));
    return tag === 'ul'
      ? items.map(i => '- ' + i).join('\n')
      : items.map((i, idx) => (idx + 1) + '. ' + i).join('\n');
  }).join('\n\n');
}

function buildArtikelMarkdown(art) {
  const canonicalPath = '/artikelen/' + art.slug + '/';
  const byline = 'Door ' + art.auteur + ' · Gepubliceerd ' + fmtDatum(art.gepubliceerd) +
    (art.bijgewerkt !== art.gepubliceerd ? ' · Bijgewerkt ' + fmtDatum(art.bijgewerkt) : '') +
    ' · ' + art.leestijdMinuten + ' min leestijd';

  const secties = art.secties.map(s => '## ' + s.kop + '\n\n' + htmlToMarkdown(s.html)).join('\n\n');

  const faq = art.faq && art.faq.length
    ? '## Veelgestelde vragen\n\n' + art.faq.map(f => '**' + decodeEntities(f.vraag) + '**\n\n' + decodeEntities(f.antwoord)).join('\n\n')
    : '';

  const gerelateerd = art.gerelateerd
    ? 'Zie ook: ' + (Array.isArray(art.gerelateerd) ? art.gerelateerd : [art.gerelateerd])
        .map(g => '[' + g.label + '](' + SITE_ORIGIN + g.url + ')').join(', ')
    : '';

  const geoText = 'Bronnen: Carkijker aggregeert dagelijks tweedehands auto-aanbod van Marktplaats, AutoScout24, Gaspedaal en ViaBOVAG. Dit artikel is geschreven door de Carkijker-redactie en wordt bijgewerkt zodra relevante regelgeving of marktomstandigheden wijzigen.';

  return [
    '# ' + decodeEntities(art.titel),
    '*' + byline + '*',
    decodeEntities(art.intro),
    secties,
    faq,
    gerelateerd,
    '---',
    geoText,
    '[HTML-versie van dit artikel](' + SITE_ORIGIN + canonicalPath + ') · [Alle artikelen](' + SITE_ORIGIN + '/artikelen/)',
  ].filter(Boolean).join('\n\n') + '\n';
}

const STYLE = `*{box-sizing:border-box;margin:0;padding:0}
body{font-family:"Segoe UI",Arial,sans-serif;background:#f5f5f0;color:#333;line-height:1.6}
nav{background:rgba(255,255,255,.96);border-bottom:1px solid rgba(0,0,0,.08);padding:0 1.1rem;height:56px;display:flex;align-items:center;gap:.9rem;position:sticky;top:0;z-index:200;box-shadow:0 1px 0 rgba(0,0,0,.04);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);font-size:.875rem;overflow-x:auto;white-space:nowrap}
.logo{font-size:22px;font-weight:800;color:#d14413;letter-spacing:-.5px;text-decoration:none;flex-shrink:0}
.logo span{color:#1a1a2e}
nav a{color:#d14413;text-decoration:none}
nav a+a::before{content:" › ";color:#aaa;margin:0 .3rem}
.container{max-width:760px;margin:0 auto;padding:2rem 1rem 3rem}
.cat-badge{display:inline-block;background:#fff3e0;color:#d14413;font-size:.72rem;font-weight:700;text-transform:uppercase;letter-spacing:.04em;padding:.3rem .7rem;border-radius:20px;margin-bottom:.9rem}
h1{font-size:1.9rem;font-weight:800;line-height:1.25;margin-bottom:.9rem;color:#1a1a2e}
.byline{display:flex;flex-wrap:wrap;gap:.4rem 1rem;font-size:.82rem;color:#777;margin-bottom:1.75rem;padding-bottom:1.5rem;border-bottom:1px solid rgba(0,0,0,.08)}
.byline b{color:#444}
.intro{font-size:1.08rem;color:#333;background:#fff;border-left:4px solid #d14413;border-radius:0 10px 10px 0;padding:1.1rem 1.3rem;margin-bottom:2rem;box-shadow:0 1px 4px rgba(0,0,0,.06)}
.toc{display:block;position:static;height:auto;overflow:visible;white-space:normal;backdrop-filter:none;-webkit-backdrop-filter:none;background:#fff;border:1px solid rgba(0,0,0,.07);border-radius:14px;box-shadow:0 1px 4px rgba(0,0,0,.06);padding:1.1rem 1.4rem;margin-bottom:2rem}
.toc-title{font-size:.78rem;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:#888;margin-bottom:.6rem}
.toc ol{padding-left:1.1rem}
.toc li{font-size:.9rem;margin-bottom:.35rem}
.toc a{color:#d14413;text-decoration:none}
.toc a:hover{text-decoration:underline}
article section{margin-bottom:1.9rem}
article h2{font-size:1.25rem;font-weight:700;margin-bottom:.6rem;color:#1a1a2e;scroll-margin-top:1rem}
article p{font-size:.98rem;color:#333;margin-bottom:.8rem}
article a{color:#d14413}
article table{display:block;overflow-x:auto;border-collapse:collapse;width:100%;margin:.4rem 0 1rem;font-size:.88rem;background:#fff;border-radius:10px;box-shadow:0 1px 4px rgba(0,0,0,.06)}
article th,article td{padding:.55rem .75rem;text-align:left;border-bottom:1px solid #eee;white-space:nowrap}
article th{background:#fafaf7;font-weight:700;color:#1a1a2e;font-size:.8rem}
article tr:last-child td{border-bottom:none}
.faq-sectie{margin-top:2.5rem;background:#fff;border:1px solid rgba(0,0,0,.07);border-radius:14px;box-shadow:0 1px 4px rgba(0,0,0,.06);padding:1.4rem 1.6rem}
.faq-sectie h2{font-size:1.1rem;font-weight:700;margin-bottom:1rem;color:#1a1a2e}
details{border-top:1px solid #eee;padding:.85rem 0}
details:first-of-type{border-top:none}
summary{font-weight:600;cursor:pointer;font-size:.92rem;color:#222}
summary::marker{color:#d14413}
details p{margin-top:.5rem;font-size:.88rem;color:#444}
.gerelateerd-cta{margin-top:2rem;text-align:center;background:#d14413;border-radius:12px;padding:1.6rem}
.gerelateerd-cta p{color:#fff;font-size:.95rem;margin-bottom:.8rem;font-weight:600}
.gerelateerd-cta a{display:inline-block;background:#fff;color:#d14413;font-weight:700;font-size:.9rem;padding:.6rem 1.4rem;border-radius:8px;text-decoration:none;margin:.2rem .3rem}
.back-link{display:inline-block;margin-top:2.5rem;color:#d14413;font-size:.875rem;text-decoration:none;font-weight:600}`;

function buildArtikelPage(art) {
  const canonicalPath = '/artikelen/' + art.slug + '/';
  const toc = art.secties.map(s => ({ kop: s.kop, id: slugifyKop(s.kop) }));

  const schema = {
    '@context': 'https://schema.org', '@type': 'Article',
    headline: art.titel, description: art.metaDescription,
    datePublished: art.gepubliceerd, dateModified: art.bijgewerkt,
    author: { '@type': 'Organization', name: art.auteur },
    publisher: { '@type': 'Organization', name: 'Carkijker' },
    mainEntityOfPage: SITE_ORIGIN + canonicalPath,
  };
  const bcSchema = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Carkijker', item: SITE_ORIGIN + '/' },
      { '@type': 'ListItem', position: 2, name: 'Artikelen', item: SITE_ORIGIN + '/artikelen/' },
      { '@type': 'ListItem', position: 3, name: art.titel, item: SITE_ORIGIN + canonicalPath },
    ],
  };
  const faqSchema = art.faq && art.faq.length ? {
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: art.faq.map(f => ({
      '@type': 'Question', name: f.vraag,
      acceptedAnswer: { '@type': 'Answer', text: f.antwoord },
    })),
  } : null;

  const tocHtml = toc.length > 1
    ? '<nav class="toc" aria-label="Inhoudsopgave"><div class="toc-title">Inhoud</div><ol>' +
      toc.map(t => '<li><a href="#' + t.id + '">' + t.kop + '</a></li>').join('') +
      '</ol></nav>'
    : '';

  const secties = art.secties.map((s, i) =>
    '<section><h2 id="' + toc[i].id + '">' + s.kop + '</h2>' + s.html + '</section>'
  ).join('\n');

  const faqHtml = art.faq && art.faq.length
    ? '<div class="faq-sectie"><h2>Veelgestelde vragen</h2>' +
      art.faq.map(f => '<details><summary>' + f.vraag + '</summary><p>' + f.antwoord + '</p></details>').join('') +
      '</div>'
    : '';

  const geoText = 'Bronnen: Carkijker aggregeert dagelijks tweedehands auto-aanbod van Marktplaats, AutoScout24, Gaspedaal en ViaBOVAG. Dit artikel is geschreven door de Carkijker-redactie en wordt bijgewerkt zodra relevante regelgeving of marktomstandigheden wijzigen.';

  return '<!DOCTYPE html>\n<html lang="nl">\n<head>\n' +
    '  <meta charset="UTF-8">\n' +
    '  <meta name="viewport" content="width=device-width,initial-scale=1">\n' +
    '  ' + GA_SNIPPET + '\n' +
    '  <title>' + art.titel + ' | Carkijker</title>\n' +
    '  <meta name="description" content="' + art.metaDescription + '">\n' +
    '  <meta name="robots" content="index, follow">\n' +
    '  <link rel="canonical" href="' + SITE_ORIGIN + canonicalPath + '">\n' +
    '  <link rel="alternate" type="text/markdown" title="Markdown-versie" href="' + SITE_ORIGIN + '/artikelen/' + art.slug + '.md">\n' +
    '  <meta property="og:type" content="article">\n' +
    '  <meta property="og:title" content="' + art.titel + '">\n' +
    '  <meta property="og:description" content="' + art.metaDescription + '">\n' +
    '  <meta property="og:url" content="' + SITE_ORIGIN + canonicalPath + '">\n' +
    '  <script type="application/ld+json">' + JSON.stringify(schema) + '<\/script>\n' +
    '  <script type="application/ld+json">' + JSON.stringify(bcSchema) + '<\/script>\n' +
    (faqSchema ? '  <script type="application/ld+json">' + JSON.stringify(faqSchema) + '<\/script>\n' : '') +
    '  <style>' + STYLE + '<\/style>\n' +
    '</head>\n<body>\n' +
    '  <nav><a href="/" class="logo">Car<span>kijker</span></a><a href="/artikelen/">Artikelen</a><a href="' + canonicalPath + '">' + art.titel + '</a></nav>\n' +
    '  <div class="container">\n' +
    '    <span class="cat-badge">' + art.categorie + '</span>\n' +
    '    <h1>' + art.titel + '</h1>\n' +
    '    <div class="byline"><span>Door <b>' + art.auteur + '</b></span><span>Gepubliceerd ' + fmtDatum(art.gepubliceerd) + '</span>' +
    (art.bijgewerkt !== art.gepubliceerd ? '<span>Bijgewerkt ' + fmtDatum(art.bijgewerkt) + '</span>' : '') +
    '<span>' + art.leestijdMinuten + ' min leestijd</span></div>\n' +
    '    <p class="intro">' + art.intro + '</p>\n' +
    '    ' + tocHtml + '\n' +
    '    <article>\n' + secties + '\n    </article>\n' +
    '    ' + faqHtml + '\n' +
    (art.gerelateerd ? '    <div class="gerelateerd-cta"><p>Op zoek naar je volgende auto?</p>' +
      (Array.isArray(art.gerelateerd) ? art.gerelateerd : [art.gerelateerd])
        .map(function(g){ return '<a href="' + g.url + '">' + g.label + ' &rarr;</a>'; }).join('') +
      '</div>\n' : '') +
    '    <p style="margin-top:1.5rem;font-size:.78rem;color:#999">' + geoText + '</p>\n' +
    '    <a href="/artikelen/" class="back-link">&larr; Alle artikelen</a>\n' +
    '  </div>\n</body>\n</html>';
}

function buildIndexPage(artikelen) {
  // Categorie-tellingen voor de filterbalk, in volgorde van aantal.
  const telling = {};
  artikelen.forEach(a => { telling[a.categorie] = (telling[a.categorie] || 0) + 1; });
  const categorieen = Object.keys(telling).sort((x, y) => telling[y] - telling[x] || x.localeCompare(y));
  const catSlug = c => c.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const [uitgelicht, ...rest] = artikelen;

  const filters = '<div class="cat-filter" role="group" aria-label="Filter op categorie">' +
    '<button type="button" class="actief" data-cat="" aria-pressed="true">Alle <span>' + artikelen.length + '</span></button>' +
    categorieen.map(c => '<button type="button" data-cat="' + catSlug(c) + '" aria-pressed="false">' + c + ' <span>' + telling[c] + '</span></button>').join('') +
    '</div>';

  const featured = uitgelicht
    ? '<a class="art-uitgelicht" href="/artikelen/' + uitgelicht.slug + '/" data-cat="' + catSlug(uitgelicht.categorie) + '">' +
      '<span class="art-cat">Nieuwste &middot; ' + uitgelicht.categorie + '</span>' +
      '<h2>' + uitgelicht.titel + '</h2>' +
      '<p>' + uitgelicht.metaDescription + '</p>' +
      '<span class="art-meta">' + fmtDatum(uitgelicht.bijgewerkt) + ' &middot; ' + uitgelicht.leestijdMinuten + ' min lezen</span>' +
      '</a>'
    : '';

  const rijen = rest.map(a =>
    '<a class="art-rij" href="/artikelen/' + a.slug + '/" data-cat="' + catSlug(a.categorie) + '">' +
    '<span class="art-cat">' + a.categorie + '</span>' +
    '<h2>' + a.titel + '</h2>' +
    '<p>' + a.metaDescription + '</p>' +
    '<span class="art-meta">' + fmtDatum(a.bijgewerkt) + ' &middot; ' + a.leestijdMinuten + ' min</span>' +
    '</a>'
  ).join('\n');

  const filterScript = '<script>document.querySelector(".cat-filter").addEventListener("click",function(e){var b=e.target.closest("button");if(!b)return;var c=b.dataset.cat;this.querySelectorAll("button").forEach(function(x){var on=x===b;x.classList.toggle("actief",on);x.setAttribute("aria-pressed",on);});document.querySelectorAll("[data-cat].art-rij,[data-cat].art-uitgelicht").forEach(function(a){a.hidden=!!c&&a.dataset.cat!==c;});});<\/script>';

  const indexStyle = STYLE + `
.art-kop{background:#1a1a2e;color:#fff;padding:2.6rem 0 2.2rem}
.art-kop-inner{max-width:900px;margin:0 auto;padding:0 1rem}
.art-kop h1{color:#fff;font-size:2rem;margin-bottom:.5rem;max-width:640px}
.art-kop p{color:rgba(255,255,255,.7);font-size:.95rem;max-width:600px}
.container{max-width:900px;padding-top:1.5rem}
.cat-filter{display:flex;flex-wrap:wrap;gap:.4rem;margin-bottom:1.6rem}
.cat-filter button{font:inherit;font-size:.82rem;font-weight:600;color:#1a1a2e;background:#fff;border:1px solid #e2e2da;border-radius:8px;padding:.4rem .8rem;cursor:pointer}
.cat-filter button span{color:#999;font-weight:500;margin-left:.15rem}
.cat-filter button:hover{border-color:#d14413}
.cat-filter button.actief{background:#1a1a2e;border-color:#1a1a2e;color:#fff}
.cat-filter button.actief span{color:rgba(255,255,255,.6)}
.art-cat{display:block;font-size:.72rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#d14413;margin-bottom:.45rem}
.art-meta{font-size:.78rem;color:#999}
.art-uitgelicht{display:block;background:#fff;border:1px solid #e2e2da;border-top:4px solid #d14413;border-radius:4px 4px 12px 12px;padding:1.8rem 1.9rem;text-decoration:none;color:inherit;margin-bottom:1.4rem}
.art-uitgelicht h2{font-size:1.6rem;line-height:1.25;font-weight:800;color:#1a1a2e;margin-bottom:.6rem;max-width:680px}
.art-uitgelicht p{font-size:1rem;color:#444;margin-bottom:.8rem;max-width:680px}
.art-uitgelicht:hover h2,.art-rij:hover h2{color:#d14413}
.art-lijst{display:grid;grid-template-columns:1fr 1fr;column-gap:2.2rem;border-top:1px solid #e2e2da}
.art-rij{display:block;padding:1.3rem 0;border-bottom:1px solid #e2e2da;text-decoration:none;color:inherit}
.art-rij h2{font-size:1.08rem;line-height:1.35;font-weight:700;color:#1a1a2e;margin-bottom:.4rem;transition:color .15s}
.art-rij p{font-size:.88rem;color:#555;margin-bottom:.5rem}
[hidden]{display:none!important}
@media(max-width:700px){.art-lijst{grid-template-columns:1fr}.art-kop h1{font-size:1.5rem}.art-uitgelicht{padding:1.3rem 1.2rem}.art-uitgelicht h2{font-size:1.3rem}}`;

  return '<!DOCTYPE html>\n<html lang="nl">\n<head>\n' +
    '  <meta charset="UTF-8">\n' +
    '  <meta name="viewport" content="width=device-width,initial-scale=1">\n' +
    '  ' + GA_SNIPPET + '\n' +
    '  <title>Artikelen over auto kopen, verkopen en onderhoud | Carkijker</title>\n' +
    '  <meta name="description" content="Praktische gidsen over tweedehands auto kopen, verkopen en onderhoud. Checklists en tips van de Carkijker-redactie, gebaseerd op actuele marktdata.">\n' +
    '  <link rel="canonical" href="' + SITE_ORIGIN + '/artikelen/">\n' +
    '  <link rel="alternate" type="text/markdown" title="Markdown-versie" href="' + SITE_ORIGIN + '/artikelen/index.md">\n' +
    '  <style>' + indexStyle + '<\/style>\n' +
    '</head>\n<body>\n' +
    '  <nav><a href="/" class="logo">Car<span>kijker</span></a><a href="/artikelen/">Artikelen</a></nav>\n' +
    '  <header class="art-kop"><div class="art-kop-inner">\n' +
    '    <h1>Artikelen over tweedehands auto kopen en verkopen</h1>\n' +
    '    <p>' + artikelen.length + ' gidsen, modelvergelijkingen en rijtesten van de Carkijker-redactie, met prijzen uit het Carkijker-aanbod.</p>\n' +
    '  </div></header>\n' +
    '  <main class="container">\n' +
    '    ' + filters + '\n' +
    '    ' + featured + '\n' +
    '    <div class="art-lijst">' + rijen + '</div>\n' +
    '    <a href="/" class="back-link">&larr; Terug naar live zoeken</a>\n' +
    '  </main>\n  ' + filterScript + '\n</body>\n</html>';
}

function buildIndexMarkdown(artikelen) {
  const lijst = artikelen.map(a =>
    '- [' + decodeEntities(a.titel) + '](' + SITE_ORIGIN + '/artikelen/' + a.slug + '/): ' +
    decodeEntities(a.metaDescription) + ' (' + a.categorie + ', bijgewerkt ' + fmtDatum(a.bijgewerkt) + ', ' + a.leestijdMinuten + ' min)'
  ).join('\n');

  return [
    '# Artikelen',
    'Praktische gidsen over auto kopen, verkopen en onderhoud, geschreven door de Carkijker-redactie.',
    lijst,
    '[Terug naar live zoeken](' + SITE_ORIGIN + '/)',
  ].join('\n\n') + '\n';
}

function main() {
  if (!fs.existsSync(ART_DIR)) { console.log('Geen data/artikelen/ map, niets te doen.'); return; }
  const files = fs.readdirSync(ART_DIR).filter(f => f.endsWith('.json'));
  if (!files.length) { console.log('Geen artikelen gevonden.'); return; }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const artikelen = [];

  for (const file of files) {
    const art = JSON.parse(fs.readFileSync(path.join(ART_DIR, file), 'utf-8'));
    const dir = path.join(OUT_DIR, art.slug);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), buildArtikelPage(art), 'utf-8');
    fs.writeFileSync(path.join(OUT_DIR, art.slug + '.md'), buildArtikelMarkdown(art), 'utf-8');
    artikelen.push(art);
    console.log('  [OK] /artikelen/' + art.slug + '/ (+ .md)');
  }

  artikelen.sort((a, b) => new Date(b.bijgewerkt) - new Date(a.bijgewerkt));
  fs.writeFileSync(path.join(OUT_DIR, 'index.html'), buildIndexPage(artikelen), 'utf-8');
  fs.writeFileSync(path.join(OUT_DIR, 'index.md'), buildIndexMarkdown(artikelen), 'utf-8');
  console.log('  [OK] /artikelen/ (index, ' + artikelen.length + ' artikelen, + .md)');

  // Sitemap bijwerken
  const sitemapPath = path.join(process.cwd(), 'sitemap.xml');
  if (fs.existsSync(sitemapPath)) {
    let sitemap = fs.readFileSync(sitemapPath, 'utf-8');
    const today = new Date().toISOString().slice(0, 10);
    const urls = ['artikelen/'].concat(artikelen.map(a => 'artikelen/' + a.slug + '/'));
    let added = 0;
    for (const u of urls) {
      const full = SITE_ORIGIN + '/' + u;
      // Exacte <loc>-match: "artikelen/" is een prefix van elke artikel-URL,
      // dus een losse substring-check zou 'm ten onrechte als aanwezig zien
      // zodra er minstens één artikel bestaat.
      if (!sitemap.includes('<loc>' + full + '</loc>')) {
        const prio = u === 'artikelen/' ? '0.7' : '0.6';
        const entry = '  <url><loc>' + full + '</loc><lastmod>' + today + '</lastmod><changefreq>monthly</changefreq><priority>' + prio + '</priority></url>';
        sitemap = sitemap.replace('</urlset>', entry + '\n</urlset>');
        added++;
      }
    }
    if (added) fs.writeFileSync(sitemapPath, sitemap, 'utf-8');
    console.log('Sitemap bijgewerkt: ' + added + ' nieuwe artikel-URLs');
  }

  // llms.txt bijwerken — secties tussen markers worden elke run herschreven,
  // zodat nieuwe artikelen (die er wekelijks bijkomen) automatisch verschijnen
  // én het advertentie-aantal in de intro nooit stil kan verouderen (stond
  // hardcoded op "42.000+" terwijl het aanbod inmiddels ruim over de 68.000
  // zit -- precies het soort feitelijke onjuistheid die een AI-assistent dan
  // zou citeren).
  const llmsPath = path.join(process.cwd(), 'llms.txt');
  if (fs.existsSync(llmsPath)) {
    let llms = fs.readFileSync(llmsPath, 'utf-8');

    const introStart = '<!-- INTRO:START -->';
    const introEnd = '<!-- INTRO:END -->';
    if (llms.includes(introStart) && llms.includes(introEnd) && fs.existsSync(LISTINGS_PATH)) {
      const totaal = JSON.parse(fs.readFileSync(LISTINGS_PATH, 'utf-8')).totaal || 0;
      const afgerond = Math.floor(totaal / 1000) * 1000;
      const intro = '> Carkijker is een gratis Nederlandse zoekmachine voor auto\'s die het aanbod van 6 grote platforms aggregeert op één plek. Met ' + afgerond.toLocaleString('nl-NL') + '+ actuele advertenties, een dealscore per advertentie en meerdere updates per dag.';
      const before = llms.slice(0, llms.indexOf(introStart) + introStart.length);
      const after = llms.slice(llms.indexOf(introEnd));
      llms = before + '\n' + intro + '\n' + after;
    }

    const startMarker = '<!-- ARTIKELEN:START -->';
    const endMarker = '<!-- ARTIKELEN:END -->';
    if (llms.includes(startMarker) && llms.includes(endMarker)) {
      const sectie = '## Artikelen\n\n' +
        artikelen.map(a => '- [' + a.titel + '](' + SITE_ORIGIN + '/artikelen/' + a.slug + '/): ' + a.metaDescription).join('\n') + '\n';
      const before = llms.slice(0, llms.indexOf(startMarker) + startMarker.length);
      const after = llms.slice(llms.indexOf(endMarker));
      llms = before + '\n' + sectie + '\n' + after;
    }

    fs.writeFileSync(llmsPath, llms, 'utf-8');
    console.log('llms.txt bijgewerkt: ' + artikelen.length + ' artikelen');
  }
}

if (require.main === module) {
  main();
}

module.exports = { htmlToMarkdown, buildArtikelMarkdown, buildIndexMarkdown };
