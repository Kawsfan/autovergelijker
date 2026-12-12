
// === Performance + UX helpers ===
// Typen in een zoekveld: pas zoeken als er even niet getypt wordt. Met 50ms
// draaide zoekNu() (filter + sortering + render over ~50k advertenties) vrijwel
// na elke toetsaanslag; 150ms valt binnen een normaal typritme en voelt nog direct.
var _dZoekTimer, _ZOEK_DEBOUNCE_MS = 150;
function _dZoek() {
  clearTimeout(_dZoekTimer);
  // Sync to sticky bar input
  var si = document.getElementById('stickyZoekInput');
  var zi = document.getElementById('zoekInput');
  if (si && zi) si.value = zi.value;
  _dZoekTimer = setTimeout(function(){ if(typeof zoekNu==='function') zoekNu(); }, _ZOEK_DEBOUNCE_MS);
}
function _syncStickyZoek(val) {
  var zi = document.getElementById('zoekInput');
  if (zi) zi.value = val;
  clearTimeout(_dZoekTimer);
  _dZoekTimer = setTimeout(function(){ if(typeof zoekNu==='function') zoekNu(); }, _ZOEK_DEBOUNCE_MS);
  // Update chips
  if (typeof _updateChips === 'function') _updateChips();
}
// Keep sticky input in sync when filters change
window.addEventListener('load', function() {
  var zi = document.getElementById('zoekInput');
  var si = document.getElementById('stickyZoekInput');
  // Wie het zoekveld aanraakt gaat zoeken: de volledige dataset dan alvast
  // ophalen, zodat die er (meestal) al is vóór de eerste letter verwerkt wordt
  // i.p.v. midden in het typen binnen te komen.
  [zi, si].forEach(function(el){
    if (el) el.addEventListener('focus', function(){ if (window._laadVolledig) window._laadVolledig(); }, { passive: true });
  });
  if (zi && si) {
    // Sync sticky → main on focus (show current value)
    si.addEventListener('focus', function() { si.value = zi.value; });
    // Clicking sticky area: just focus the input
    document.getElementById('mobileStickySearch') && (document.getElementById('mobileStickySearch').onclick = null);
  }
  // Also debounce the filter selects that directly call zoekNu
  ['merkFilter','modelInput','brandstofFilter','carrosserieFilter','jaarMin','jaarMax','prijsMin','prijsMax','kmMin','kmMax'].forEach(function(id){
    var el = document.getElementById(id);
    if (el) el.addEventListener('change', function(){ clearTimeout(_dZoekTimer); _dZoekTimer = setTimeout(function(){ if(typeof zoekNu==='function')zoekNu(); },30); });
  });
});
