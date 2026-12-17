// lib/carkijker-core.js
// Gedeelde, puur-functionele logica die tot nu toe BEWUST gedupliceerd stond
// in index.html, generate-occasions.js en scripts/send-notifications.js (zie
// de "bewust hier gedupliceerd"-comments die deze code verving). Drie
// kopieën van dezelfde regel betekent drie plekken die uit de pas kunnen
// lopen -- en precies dát overkwam _toURL()'s parameter-mapping eerder al
// (de GSC "Page with redirect"-bug, #131). Dit bestand is de ene bron van
// waarheid, met unit-tests in test/carkijker-core.test.js.
//
// Werkt zowel in Node (via require() in de generator-scripts) als in de
// browser (via <script src="/lib/carkijker-core.js"></script> vóór
// index.html's eigen inline scripts, als globale CarkijkerCore).

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CarkijkerCore = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {

  // Herleidt of een advertentie van een dealer of particulier is.
  // Gaspedaal/ViaBovag/AutoScout24 zijn altijd dealerplatforms. Marktplaats
  // is de enige bron hier met echte particuliere aanbieders -- zonder
  // dealer-signaalwoorden in de titel is dat vrijwel zeker particulier. Bij
  // andere/onbekende bronnen blijft het "onbekend" (null) i.p.v. een gok.
  function isDealer(a) {
    if (!a) return null;
    var b = (a.bron || '').toLowerCase();
    if (b === 'gaspedaal' || b === 'viabovag' || b === 'autoscout24') return true;
    var t = (a.titel || '').toLowerCase();
    if (['dealer', 'garage', 'occasions', 'autobedrijf', 'autohandel'].some(function (w) { return t.includes(w); })) return true;
    if (b === 'marktplaats') return false;
    return null;
  }

  // Normaliseert een merknaam naar een URL-/mapnaam-veilige slug (ë -> e,
  // spaties -> streepjes, enz.). Enige bron van waarheid voor de map-/
  // URL-naam van een merk -- zie generate-occasions.js voor de achtergrond
  // van waarom dit ook al eens een "Page with redirect" veroorzaakte.
  function slugifyMerk(naam) {
    return String(naam || '')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  // Dezelfde kleurdrempels (60/35) die overal waar een dealscore getoond
  // wordt hetzelfde horen te zijn: groen (60+) = goede deal, rood (<35) =
  // duur, geel = ertussenin. Retourneert {bg, fg} hex-kleuren.
  var DEAL_SCORE_GOED = 60;
  var DEAL_SCORE_DUUR = 35;
  function dealScoreKleur(score) {
    if (score > DEAL_SCORE_GOED) return { bg: '#dcfce7', fg: '#15803d' };
    if (score < DEAL_SCORE_DUUR) return { bg: '#fee2e2', fg: '#b91c1c' };
    return { bg: '#fef9c3', fg: '#854d0e' };
  }

  // De vier filter-<select>/<input>-DOM-id's die een andere naam hebben dan
  // hun canonieke URL-parameter (zie filtersNaarURL()/urlNaarFilters() in
  // index.html voor die canonieke namen: merk, model, brandstof,
  // carrosserie). _toURL() gebruikte voorheen de kale DOM-id als
  // parameternaam, wat bij deze vier niet overeenkwam met wat elders op de
  // site (en in gedeelde links) verwacht werd -- vandaar 65 "Page with
  // redirect"-meldingen in Search Console (#131). resolveUrlParamNaam()
  // is de ene plek die deze vertaling nu nog doet.
  var URL_PARAM_NAAM = {
    merkFilter: 'merk',
    modelInput: 'model',
    brandstofFilter: 'brandstof',
    carrosserieFilter: 'carrosserie',
  };
  function resolveUrlParamNaam(id) {
    return URL_PARAM_NAAM[id] || id;
  }

  // Schat de markt-/inruilwaarde van een auto op basis van vergelijkbare
  // live advertenties van hetzelfde merk+model. Was tot nu toe alleen
  // inline in index.html's Markt-modal gedefinieerd (als _schatInruilwaarde,
  // DOM-gebonden) -- hierheen verplaatst (puur-functioneel, geen DOM) zodat
  // zowel de Markt-modal als de losse /inruilwaarde/-pagina exact dezelfde,
  // geteste berekening gebruiken i.p.v. twee kopieën die uit de pas kunnen
  // lopen. `advertenties` is een array van {merk, model, prijs, km, jaar}
  // (subset-filtering op merk/model gebeurt hier zelf, niet door de caller).
  function schatInruilwaarde(advertenties, merk, model, km, jaar) {
    if (!merk || !model) return { fout: 'Selecteer een merk en model.' };
    var huidigJaar = new Date().getFullYear();
    if (!km || km <= 0) return { fout: 'Vul je kilometerstand in voor een schatting.' };
    if (!jaar || jaar < 1980 || jaar > huidigJaar + 1) return { fout: 'Vul het bouwjaar van je auto in voor een schatting.' };

    var subset = (advertenties || []).filter(function (a) {
      return a.merk === merk && a.model === model && a.prijs >= 500;
    });
    if (subset.length < 5) return { fout: 'Onvoldoende advertenties van dit merk en model voor een betrouwbare schatting.' };

    var metKm = subset.filter(function (a) { return a.km > 1000 && a.km < 300000; });
    if (metKm.length < 5) return { fout: 'Onvoldoende advertenties met bekende kilometerstand voor een betrouwbare schatting.' };

    // Multiple regressie prijs ~ b0 + b1*km + b2*jaar, met bouwjaar als
    // tweede voorspeller (een jonge auto met veel km is meer waard dan een
    // oude auto met evenveel km).
    var metKmJaar = metKm.filter(function (a) { return a.jaar >= 1980 && a.jaar <= huidigJaar + 1; });

    var marktwaarde;
    var n;
    if (metKmJaar.length >= 8) {
      n = metKmJaar.length;
      var meanKm = 0, meanJaar = 0, meanP = 0;
      metKmJaar.forEach(function (a) { meanKm += a.km; meanJaar += a.jaar; meanP += a.prijs; });
      meanKm /= n; meanJaar /= n; meanP /= n;
      var Sxx = 0, Sxz = 0, Szz = 0, Sxy = 0, Szy = 0;
      metKmJaar.forEach(function (a) {
        var dk = a.km - meanKm, dj = a.jaar - meanJaar, dp = a.prijs - meanP;
        Sxx += dk * dk; Sxz += dk * dj; Szz += dj * dj; Sxy += dk * dp; Szy += dj * dp;
      });
      var det = Sxx * Szz - Sxz * Sxz;
      if (Math.abs(det) > 1e-6 * (Sxx * Szz || 1)) {
        var b1 = (Sxy * Szz - Szy * Sxz) / det;
        var b2 = (Szy * Sxx - Sxy * Sxz) / det;
        var b0 = meanP - b1 * meanKm - b2 * meanJaar;
        marktwaarde = Math.max(500, Math.round(b0 + b1 * km + b2 * jaar));
      }
    }
    if (marktwaarde == null) {
      // Fallback: te weinig spreiding in jaar of te weinig data voor een
      // stabiele multiple regressie -- dan een enkelvoudige regressie op km.
      n = metKm.length;
      var sX = 0, sY = 0, sXY = 0, sX2 = 0;
      metKm.forEach(function (a) { sX += a.km; sY += a.prijs; sXY += a.km * a.prijs; sX2 += a.km * a.km; });
      var denom = n * sX2 - sX * sX;
      var sl = denom ? (n * sXY - sX * sY) / denom : 0;
      var ic = (sY - sl * sX) / n;
      marktwaarde = Math.max(500, Math.round(ic + sl * km));
    }

    var inruilMin = Math.round(marktwaarde * 0.70 / 50) * 50;
    var inruilMax = Math.round(marktwaarde * 0.85 / 50) * 50;

    // Bereik van de vergelijkbare advertenties zelf (niet van de regressie-
    // uitkomst) -- puur voor een visuele "waar valt mijn schatting binnen de
    // groep"-balk bij de uitkomst, geen invloed op de berekening hierboven.
    var groepPrijzen = subset.map(function (a) { return a.prijs; });
    var groepMin = Math.min.apply(null, groepPrijzen);
    var groepMax = Math.max.apply(null, groepPrijzen);

    return { marktwaarde: marktwaarde, inruilMin: inruilMin, inruilMax: inruilMax, n: n, groepMin: groepMin, groepMax: groepMax };
  }

  function mediaanVan(prijzen) {
    var pp = prijzen.slice().sort(function (a, b) { return a - b; });
    var n = pp.length;
    return n % 2 === 0 ? Math.round((pp[n / 2 - 1] + pp[n / 2]) / 2) : pp[Math.floor(n / 2)];
  }

  // Prijshistogram met IQR-hekken tegen uitschieters: één extreme advertentie
  // (bv. een exoot voor €400k tussen occasions van €20k) trekt anders bijna de
  // hele balkenreeks samen in de eerste 1-2 balken. Dezelfde methode als een
  // boxplot (Q1-1,5*IQR / Q3+1,5*IQR) i.p.v. vaste percentielen -- die laatste
  // kunnen bij kleine n een enkele uitschieter niet uitsluiten. Was tot nu toe
  // alleen inline in index.html's berekenMarkt() gedefinieerd; hierheen
  // verplaatst zodat de statische Marktanalyse-pagina's (generate-occasions.js)
  // exact dezelfde, geteste histogramberekening gebruiken.
  function berekenPrijsHistogram(prijzen, buckets) {
    buckets = buckets || 12;
    var pp = (prijzen || []).slice().sort(function (a, b) { return a - b; });
    var n = pp.length;
    if (!n) return null;
    var minP = pp[0], maxP = pp[n - 1];
    var histMin = minP, histMax = maxP;
    var q1 = pp[Math.floor(n * 0.25)];
    var q3 = pp[Math.min(n - 1, Math.floor(n * 0.75))];
    var iqr = q3 - q1;
    if (iqr > 0) {
      histMin = Math.max(minP, q1 - 1.5 * iqr);
      histMax = Math.min(maxP, q3 + 1.5 * iqr);
      if (histMax <= histMin) { histMin = minP; histMax = maxP; }
    }
    var range = (histMax - histMin) || 1, step = range / buckets;
    var counts = new Array(buckets).fill(0);
    var buitenBereik = 0;
    pp.forEach(function (p) {
      if (p < histMin || p > histMax) buitenBereik++;
      var clamped = Math.min(Math.max(p, histMin), histMax);
      var i = Math.min(Math.floor((clamped - histMin) / step), buckets - 1);
      counts[i]++;
    });
    return { histMin: histMin, histMax: histMax, step: step, counts: counts, buitenBereik: buitenBereik, mediaan: mediaanVan(pp), n: n };
  }

  // Bouwjaarverdeling (2008 t/m huidig jaar) -- zelfde bereik als de
  // Marktanalyse-modal's jaarData, hierheen verplaatst om ook de statische
  // pagina's dezelfde verdeling te laten tonen.
  function berekenJaarVerdeling(advertenties) {
    var huidigJaar = new Date().getFullYear();
    var jaarData = {};
    (advertenties || []).forEach(function (a) {
      if (a.jaar >= 2008 && a.jaar <= huidigJaar) jaarData[a.jaar] = (jaarData[a.jaar] || 0) + 1;
    });
    var jaren = Object.keys(jaarData).map(Number).sort(function (a, b) { return a - b; });
    return { jaren: jaren, counts: jaren.map(function (j) { return jaarData[j]; }) };
  }

  // Top-deals: zelfde dealScore-weging als de Marktanalyse-modal (40% prijs
  // t.o.v. mediaan, 40% km-ratio voor leeftijd, 20% bouwjaar) -- hierheen
  // verplaatst zodat de statische pagina's dezelfde, geteste selectie tonen
  // i.p.v. een tweede kopie van deze formule.
  function berekenTopDeals(advertenties, mediaan, limit) {
    limit = limit || 5;
    if (!mediaan) return [];
    var huidigJaar = new Date().getFullYear();
    return (advertenties || [])
      .filter(function (a) { return a.prijs > 5000 && a.prijs < mediaan * 0.95 && a.jaar >= 2008 && a.km > 10000 && a.km < 220000; })
      .map(function (a) {
        var pct = Math.round((a.prijs - mediaan) / mediaan * 100);
        var prijsScore = Math.max(0, (mediaan - a.prijs) / mediaan);
        var leeftijd = Math.max(1, huidigJaar - a.jaar);
        var kmRatio = a.km / (leeftijd * 15000);
        var kmScore = Math.max(0, 1 - kmRatio);
        var jaarScore = Math.max(0, Math.min(1, (a.jaar - 2005) / (huidigJaar - 2005)));
        var dealScore = 0.40 * prijsScore + 0.40 * kmScore + 0.20 * jaarScore;
        return { advertentie: a, pct: pct, dealScore: dealScore };
      })
      .sort(function (x, y) { return y.dealScore - x.dealScore; })
      .slice(0, limit);
  }

  // Merkenranglijst: top-volume en top-goedkoopste merken (mediaan, min. 20
  // advertenties) over de hele dataset -- zelfde als de Marktanalyse-modal's
  // ranglijst wanneer er geen merk geselecteerd is (_renderMerkenRanglijst).
  function berekenMerkenRanglijst(advertenties, topN) {
    topN = topN || 8;
    var groepen = {};
    (advertenties || []).forEach(function (a) {
      if (!a.merk || a.merk === 'overig' || !a.prijs || a.prijs < 500) return;
      if (!groepen[a.merk]) groepen[a.merk] = [];
      groepen[a.merk].push(a.prijs);
    });
    var merken = Object.keys(groepen).map(function (m) {
      return { merk: m, n: groepen[m].length, mediaan: mediaanVan(groepen[m]) };
    });
    var topVolume = merken.slice().sort(function (a, b) { return b.n - a.n; }).slice(0, topN);
    var topGoedkoop = merken.filter(function (m) { return m.n >= 20; }).sort(function (a, b) { return a.mediaan - b.mediaan; }).slice(0, topN);
    return { topVolume: topVolume, topGoedkoop: topGoedkoop };
  }

  // Statistieken van één merk+model-groep (mediaan, prijsspreiding,
  // afschrijving per 1.000 km) uit een reeds gefilterde subset -- gedeelde
  // rekenkern voor modelMarktStats() en berekenAlleModelStats() hieronder.
  function _modelStatsUitGroep(merk, model, subset) {
    if (subset.length < 5) return null;
    var pp = subset.map(function (a) { return a.prijs; }).sort(function (a, b) { return a - b; });
    var n = pp.length;
    var metKm = subset.filter(function (a) { return a.km > 1000 && a.km < 300000; });
    var slope = null;
    if (metKm.length >= 5) {
      var kn = metKm.length, sX = 0, sY = 0, sXY = 0, sX2 = 0;
      metKm.forEach(function (a) { sX += a.km; sY += a.prijs; sXY += a.km * a.prijs; sX2 += a.km * a.km; });
      var denom = kn * sX2 - sX * sX;
      slope = denom ? (kn * sXY - sX * sY) / denom : 0;
    }
    return {
      merk: merk, model: model, n: n, mediaan: mediaanVan(pp),
      p25: pp[Math.floor(n * 0.25)], p75: pp[Math.min(n - 1, Math.floor(n * 0.75))],
      afschrKm: slope == null ? null : slope * 1000,
    };
  }

  // Statistieken van één merk+model-segment -- zelfde als de modal's
  // _modelStats(), maar hier zonder DOM-afhankelijkheid. Voor één opzoeking;
  // zie berekenAlleModelStats() als je dit voor (bijna) elke merk+model-
  // combinatie tegelijk nodig hebt (bv. vindVergelijkbareModellen) -- dat in
  // een lus over deze functie aanroepen zou de hele dataset net zo vaak
  // opnieuw filteren.
  function modelMarktStats(advertenties, merk, model) {
    var subset = (advertenties || []).filter(function (a) { return a.merk === merk && a.model === model && a.prijs >= 500; });
    return _modelStatsUitGroep(merk, model, subset);
  }

  // Statistieken van ALLE merk+model-segmenten tegelijk, in één keer over de
  // dataset (O(n) groeperen + O(aantal segmenten) statistiek) -- de bouwsteen
  // voor vindVergelijkbareModellen() op honderden pagina's tegelijk (zie
  // generate-occasions.js) zonder de hele dataset per pagina opnieuw te
  // doorzoeken.
  function berekenAlleModelStats(advertenties) {
    var groepen = {};
    (advertenties || []).forEach(function (a) {
      if (!a.merk || !a.model || !a.prijs || a.prijs < 500) return;
      var key = a.merk + '\u0000' + a.model;
      if (!groepen[key]) groepen[key] = { merk: a.merk, model: a.model, items: [] };
      groepen[key].items.push(a);
    });
    var resultaat = [];
    Object.keys(groepen).forEach(function (key) {
      var g = groepen[key];
      var s = _modelStatsUitGroep(g.merk, g.model, g.items);
      if (s) resultaat.push(s);
    });
    return resultaat;
  }

  // Vergelijkbare modellen: kiest 'limit' andere modellen met de dichtstbijzijnde
  // mediaanprijs -- de statische pendant van de modal's vrije 2-model-kiezer
  // (_renderModelVergelijk), die een bezoekerskeuze nodig heeft en dus niet
  // vooraf gerenderd kan worden. Helpt kiezen wélk model te zoeken, o.b.v.
  // hetzelfde prijssegment. Neemt bewust een reeds met berekenAlleModelStats()
  // vooraf berekende lijst i.p.v. de rauwe advertenties -- anders zou elke
  // aanroep (één per merk+model-pagina) de hele dataset opnieuw doorzoeken.
  function vindVergelijkbareModellen(alleModelStats, merk, model, limit) {
    limit = limit || 2;
    var basis = (alleModelStats || []).find(function (s) { return s.merk === merk && s.model === model; });
    if (!basis) return null;
    var vergelijkbaar = (alleModelStats || [])
      .filter(function (s) { return !(s.merk === merk && s.model === model); })
      .map(function (s) { return { stats: s, afstand: Math.abs(s.mediaan - basis.mediaan) }; })
      .sort(function (a, b) { return a.afstand - b.afstand; })
      .slice(0, limit)
      .map(function (x) { return x.stats; });
    return { basis: basis, vergelijkbaar: vergelijkbaar };
  }

  // Regionale prijstop: top steden (exacte locatienaam uit de advertentie,
  // geen geocoding) op advertentie-aantal, met mediaanprijs t.o.v. landelijk.
  // De statische pendant van de modal's "vergelijk met mijn plaats"-widget
  // (_renderRegionaal), die de locatie van de bezoeker nodig heeft en dus niet
  // vooraf gerenderd kan worden -- hier tonen we in plaats daarvan de steden
  // met het meeste aanbod van dit merk+model.
  function berekenRegionaleTop(advertenties, limit) {
    limit = limit || 5;
    var subset = (advertenties || []).filter(function (a) { return a.prijs >= 500 && a.locatie; });
    if (subset.length < 5) return null;
    var landelijkMediaan = mediaanVan(subset.map(function (a) { return a.prijs; }));
    var groepen = {};
    subset.forEach(function (a) {
      var loc = String(a.locatie).trim();
      if (!loc) return;
      if (!groepen[loc]) groepen[loc] = [];
      groepen[loc].push(a.prijs);
    });
    var steden = Object.keys(groepen).map(function (loc) {
      return { locatie: loc, n: groepen[loc].length, mediaan: mediaanVan(groepen[loc]) };
    }).filter(function (s) { return s.n >= 3; })
      .sort(function (a, b) { return b.n - a.n; })
      .slice(0, limit);
    if (!steden.length) return null;
    return { landelijkMediaan: landelijkMediaan, landelijkN: subset.length, steden: steden };
  }

  // Kerncijfers voor de homepage-hero: mediaan vraagprijs en het aantal
  // advertenties dat op de peildatum (YYYY-MM-DD) voor het eerst gezien is.
  // De scraper schrijft dit in listings-top.json; de browser rekent het
  // zelf uit als dat veld (nog) ontbreekt.
  function marktKerncijfers(listings, peildatum) {
    var prijzen = [], nieuw = 0;
    (listings || []).forEach(function (l) {
      if (typeof l.prijs === 'number' && l.prijs > 500) prijzen.push(l.prijs);
      if (peildatum && l.eersteGezien === peildatum) nieuw++;
    });
    prijzen.sort(function (a, b) { return a - b; });
    var m = prijzen.length;
    var mediaan = m ? (m % 2 ? prijzen[(m - 1) / 2] : Math.round((prijzen[m / 2 - 1] + prijzen[m / 2]) / 2)) : null;
    return { mediaanPrijs: mediaan, nieuwVandaag: nieuw };
  }

  // Vertaalt het "bijgewerkt"-ISO-timestamp naar leesbare tekst voor de
  // hero-tegel. Een kale kloktijd ("03:12") viel in de tegel-rij naast
  // andere kale getallen (60.000+, EUR 15.350, 1.221) niet op als tijd --
  // relatieve tekst maakt in één oogopslag duidelijk hoe vers het aanbod is,
  // zonder dat iemand zelf moet uitrekenen wat een kloktijd t.o.v. nu
  // betekent. Pas bij >1 dag geleden valt dit terug op een datum+tijd,
  // omdat relatieve tekst dan juist onhandiger leest dan een vaste datum.
  function bijgewerktTekst(bijgewerktIso, nu) {
    if (!bijgewerktIso) return '';
    var d = new Date(bijgewerktIso);
    if (isNaN(d.getTime())) return '';
    nu = nu || new Date();
    var minuten = Math.round((nu - d) / 60000);
    if (minuten < 2) return 'zojuist';
    if (minuten < 60) return minuten + ' min geleden';
    if (d.toDateString() === nu.toDateString()) return Math.round(minuten / 60) + ' uur geleden';
    return d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' }) + ', ' +
      d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
  }

  // Lijn-iconen (24x24, stroke): één set voor de hele site, zodat iconen
  // overal dezelfde lijndikte en stijl hebben. CSS-klasse .lijn-ic.
  var ICOON_PADEN = {
    "kalender": "<rect x=\"3\" y=\"4\" width=\"18\" height=\"18\" rx=\"2\"/><path d=\"M16 2v4M8 2v4M3 10h18\"/>",
    "teller": "<path d=\"M3.3 19a10 10 0 1 1 17.4 0\"/><path d=\"M12 14l4-4\"/>",
    "brandstof": "<path d=\"M3 22h12M4 9h10M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18\"/><path d=\"M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0V9.8a2 2 0 0 0-.6-1.4L18 5\"/>",
    "versnelling": "<circle cx=\"5\" cy=\"6\" r=\"2\"/><circle cx=\"12\" cy=\"6\" r=\"2\"/><circle cx=\"19\" cy=\"6\" r=\"2\"/><circle cx=\"5\" cy=\"18\" r=\"2\"/><circle cx=\"12\" cy=\"18\" r=\"2\"/><path d=\"M5 8v8M12 8v8M19 8v4H5\"/>",
    "locatie": "<path d=\"M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z\"/><circle cx=\"12\" cy=\"10\" r=\"3\"/>",
    "auto": "<path d=\"M19 17h2v-4l-2-5a2 2 0 0 0-1.9-1.3H6.9A2 2 0 0 0 5 8l-2 5v4h2\"/><path d=\"M9 17h6\"/><circle cx=\"7\" cy=\"17\" r=\"2\"/><circle cx=\"17\" cy=\"17\" r=\"2\"/>",
    "accu": "<rect x=\"2\" y=\"7\" width=\"16\" height=\"10\" rx=\"2\"/><path d=\"M22 11v2M6 11v2M10 11v2\"/>",
    "grafiek": "<path d=\"M3 3v18h18\"/><path d=\"M8 17v-4M13 17V8M18 17v-7\"/>",
    "rekenen": "<rect x=\"4\" y=\"2\" width=\"16\" height=\"20\" rx=\"2\"/><path d=\"M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h8\"/>",
    "zoek": "<circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"m20 20-3.5-3.5\"/>",
    "inruil": "<path d=\"M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7\"/>",
    "bericht": "<path d=\"M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z\"/>",
    "weg": "<path d=\"M4 20 8 4M20 20 16 4M12 6v2M12 11v2M12 16v2\"/>",
    "schild": "<path d=\"M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z\"/>",
    "vinkje": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"m9 12 2 2 4-4\"/>",
    "let-op": "<path d=\"M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z\"/><path d=\"M12 9v4M12 17h.01\"/>",
    "eigenaars": "<circle cx=\"9\" cy=\"7\" r=\"4\"/><path d=\"M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M16 3.1a4 4 0 0 1 0 7.8M21 21v-2a4 4 0 0 0-3-3.9\"/>",
    "lijst": "<path d=\"M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01\"/>",
    "stijgend": "<path d=\"m22 7-8.5 8.5-5-5L2 17\"/><path d=\"M16 7h6v6\"/>",
    "dalend": "<path d=\"m22 17-8.5-8.5-5 5L2 7\"/><path d=\"M16 17h6v-6\"/>",
    "label": "<path d=\"M12 2H2v10l9.3 9.3a1 1 0 0 0 1.4 0l8.6-8.6a1 1 0 0 0 0-1.4z\"/><circle cx=\"7\" cy=\"7\" r=\"1.5\"/>",
    "kolommen": "<rect x=\"3\" y=\"3\" width=\"7\" height=\"18\" rx=\"1\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"18\" rx=\"1\"/>",
    "vraag": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01\"/>",
    "euro": "<path d=\"M4 10h12M4 14h9M19 6a7.7 7.7 0 0 0-5.2-2A7.9 7.9 0 0 0 6 12c0 4.4 3.5 8 7.8 8 2 0 3.8-.8 5.2-2\"/>"
  };
  function icoon(naam) {
    return ICOON_PADEN[naam] ? '<svg class="lijn-ic" viewBox="0 0 24 24" aria-hidden="true">' + ICOON_PADEN[naam] + '</svg>' : '';
  }

  // Dealscore als compacte meter: label, balk (gevuld tot de score) en getal,
  // in dezelfde kleurcodering als dealScoreKleur().
  function dealScoreMeterHtml(score) {
    var s = Math.max(0, Math.min(100, Math.round(score)));
    var k = dealScoreKleur(score);
    return '<span class="ds-lbl">Dealscore</span><span class="ds-bar"><span style="width:' + s + '%;background:' + k.fg + '"></span></span><span class="ds-num" style="color:' + k.fg + '">' + s + '</span>';
  }


  // Herleidt het carrosserietype naar één van de vier fallback-illustraties
  // (/img/fallback/<klasse>.webp) voor advertenties zonder (werkende) foto.
  // Het bronveld is rommelig: "SUV of Terreinwagen" naast "SUV / Terreinwagen",
  // "Stationwagon" naast "Stationwagen", modelnamen ("Golf Variant", "Q3")
  // en ~11% leeg. Eerst het carrosserieveld, daarna de titel als vangnet;
  // wat dan nog onbekend is valt op de neutrale sedan-silhouet ('sedan').
  var FALLBACK_KLASSEN = ['hatchback', 'suv', 'station', 'sedan'];
  function _klasseUitTekst(s) {
    if (!s) return null;
    s = String(s).toLowerCase();
    if (/\bsuv\b|terrein|crossover|pick-?up/.test(s)) return 'suv';
    if (/station|estate|\bavant\b|touring|variant|\bcombi\b|sports ?tourer|sportstourer|caravan|shooting brake|\bbreak\b|\bst\b|\bsw\b/.test(s)) return 'station';
    if (/hatchback|\b[35]-?(deurs|door)\b|sportback/.test(s)) return 'hatchback';
    if (/sedan|berline|limousine/.test(s)) return 'sedan';
    return null;
  }
  function carrosserieKlasse(a) {
    if (!a) return 'sedan';
    return _klasseUitTekst(a.carrosserie) || _klasseUitTekst(a.titel) || 'sedan';
  }

  // Merknamen van platforms die we NIET bij naam tonen (verzoek AutoScout24
  // Nederland B.V., dec 2026: AutoScout24, AutoTrack, AutoTrader en Gaspedaal
  // zijn hun merken). Het interne "bron"-veld blijft ongewijzigd (scraper,
  // dealer-detectie, health-checks); alleen wat de bezoeker ziet wordt
  // neutraal. Altijd via bronWeergave()/schoneTitel() renderen, nooit a.bron.
  var NEUTRALE_BRONNEN = ['autoscout24', 'autotrack', 'autotrader', 'gaspedaal'];
  var NEUTRAAL_LABEL = 'Autoplatform';
  function bronWeergave(bron) {
    var b = String(bron || '').trim();
    if (!b) return '';
    return NEUTRALE_BRONNEN.indexOf(b.toLowerCase()) !== -1 ? NEUTRAAL_LABEL : b;
  }
  // Sommige bron-titels eindigen op "| AutoTrack" e.d.: dat achtervoegsel weg.
  function schoneTitel(titel) {
    return String(titel || '')
      .replace(/\s*[|\-–—]\s*(autoscout24|autotrack|autotrader|gaspedaal)(\.nl)?\s*$/i, '')
      .trim();
  }

  return {
    bronWeergave: bronWeergave,
    schoneTitel: schoneTitel,
    NEUTRAAL_LABEL: NEUTRAAL_LABEL,
    isDealer: isDealer,
    carrosserieKlasse: carrosserieKlasse,
    FALLBACK_KLASSEN: FALLBACK_KLASSEN,
    marktKerncijfers: marktKerncijfers,
    bijgewerktTekst: bijgewerktTekst,
    icoon: icoon,
    dealScoreMeterHtml: dealScoreMeterHtml,
    slugifyMerk: slugifyMerk,
    dealScoreKleur: dealScoreKleur,
    DEAL_SCORE_GOED: DEAL_SCORE_GOED,
    DEAL_SCORE_DUUR: DEAL_SCORE_DUUR,
    URL_PARAM_NAAM: URL_PARAM_NAAM,
    resolveUrlParamNaam: resolveUrlParamNaam,
    schatInruilwaarde: schatInruilwaarde,
    berekenPrijsHistogram: berekenPrijsHistogram,
    berekenJaarVerdeling: berekenJaarVerdeling,
    berekenTopDeals: berekenTopDeals,
    berekenMerkenRanglijst: berekenMerkenRanglijst,
    modelMarktStats: modelMarktStats,
    berekenAlleModelStats: berekenAlleModelStats,
    vindVergelijkbareModellen: vindVergelijkbareModellen,
    berekenRegionaleTop: berekenRegionaleTop,
  };
});
