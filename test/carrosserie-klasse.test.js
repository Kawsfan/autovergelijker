// Unit-tests voor CarkijkerCore.carrosserieKlasse: mapt het rommelige
// carrosserieveld (en de titel als vangnet) naar één van de vier
// fallback-illustraties in /img/fallback/.
const test = require('node:test');
const assert = require('node:assert');
const { carrosserieKlasse, FALLBACK_KLASSEN } = require('../lib/carkijker-core');

test('bekende carrosseriewaarden uit de bronnen', () => {
  const gevallen = {
    'SUV of Terreinwagen': 'suv',
    'SUV / Terreinwagen': 'suv',
    'Pick-up': 'suv',
    'Stationwagon': 'station',
    'Stationwagen': 'station',
    'Golf Variant': 'station',
    'Astra Sports Tourer': 'station',
    'Leon ST': 'station',
    'Avant': 'station',
    'Hatchback': 'hatchback',
    'Hatchback 5-deurs': 'hatchback',
    '3-deurs': 'hatchback',
    'Sedan': 'sedan',
  };
  for (const [carrosserie, verwacht] of Object.entries(gevallen)) {
    assert.strictEqual(carrosserieKlasse({ carrosserie, titel: '' }), verwacht, carrosserie);
  }
});

test('lege carrosserie valt terug op de titel', () => {
  assert.strictEqual(carrosserieKlasse({ carrosserie: '', titel: 'Volvo V60 2.0 Stationwagen' }), 'station');
  assert.strictEqual(carrosserieKlasse({ carrosserie: null, titel: 'Kia Sportage SUV 1.6' }), 'suv');
});

test('onbekend, leeg of ontbrekend wordt sedan', () => {
  assert.strictEqual(carrosserieKlasse({ carrosserie: 'MPV', titel: 'Opel Zafira' }), 'sedan');
  assert.strictEqual(carrosserieKlasse({}), 'sedan');
  assert.strictEqual(carrosserieKlasse(null), 'sedan');
});

test('uitkomst is altijd een bestaande fallback-klasse', () => {
  for (const c of ['Cabriolet', 'Coupé', 'Bedrijfswagens', 'Overig', 'Niro EV', '']) {
    assert.ok(FALLBACK_KLASSEN.includes(carrosserieKlasse({ carrosserie: c })), c);
  }
});
