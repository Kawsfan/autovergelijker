// Haalt de volledige advertentieset (listings-lean-N.json, kolomvorm) op en
// parseert die buiten de main thread. JSON.parse van één chunk van ~8MB kost op
// een telefoon al snel een paar honderd ms; op de main thread liet dat typen in
// het zoekveld haperen (zie window._laadVolledig in js/04-core.js).
//
// De rijen gaan in porties terug, zodat ook het deserialiseren van de berichten
// aan de main-thread-kant in kleine taken gebeurt. Volgorde blijft gelijk aan
// de bestanden (chunk 0, 1, ...), want ontdubbelen is volgordeafhankelijk.
//
// Berichten naar de pagina:
//   { type: 'rijen', fields: [...], rows: [[...], ...] }
//   { type: 'klaar', totaal: <number> }
//   { type: 'fout', bericht: <string> }
'use strict';
var PORTIE = 500;

function haal(i) {
  return fetch('/data/listings-lean-' + i + '.json').then(function (r) {
    if (!r.ok) throw new Error('listings-lean-' + i + '.json: HTTP ' + r.status);
    return r.json();
  });
}

function stuur(chunk) {
  var rows = chunk.rows || [];
  for (var i = 0; i < rows.length; i += PORTIE) {
    self.postMessage({ type: 'rijen', fields: chunk.fields, rows: rows.slice(i, i + PORTIE) });
  }
}

self.onmessage = function () {
  haal(0).then(function (eerste) {
    var totalChunks = eerste.totalChunks || 1;
    var overige = [];
    for (var i = 1; i < totalChunks; i++) overige.push(haal(i));
    stuur(eerste);
    var totaal = eerste.totaal;
    eerste = null;
    // Parallel ophalen, maar wel op volgorde doorsturen.
    return overige.reduce(function (p, f) {
      return p.then(function () { return f.then(stuur); });
    }, Promise.resolve()).then(function () {
      self.postMessage({ type: 'klaar', totaal: totaal });
    });
  }).catch(function (e) {
    self.postMessage({ type: 'fout', bericht: String((e && e.message) || e) });
  });
};
