import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATEGORIES, convert, findUnit, listUnits, UnitError } from '../src/index.js';
import { parseRational, toDecimal } from '../src/rational.js';
import { UNITS } from '../src/units.js';

test('exact definitions give exact results', () => {
  const expected = /** @type {const} */ ([
    // Values as published in NIST SP 811 appendix B and the SI Brochure.
    ['1', 'in', 'cm', '2.54'],
    ['1', 'ft', 'm', '0.3048'],
    ['1', 'yd', 'm', '0.9144'],
    ['1', 'mi', 'm', '1609.344'],
    ['1', 'nmi', 'm', '1852'],
    ['1', 'ly', 'm', '9460730472580800'],
    ['1', 'lb', 'kg', '0.45359237'],
    ['1', 'oz', 'g', '28.349523125'],
    ['1', 'ozt', 'g', '31.1034768'],
    ['1', 'gr', 'mg', '64.79891'],
    ['1', 'st', 'kg', '6.35029318'],
    ['1', 'short-ton', 'kg', '907.18474'],
    ['1', 'long-ton', 'kg', '1016.0469088'],
    ['1', 't', 'kg', '1000'],
    ['1', 'ac', 'm2', '4046.8564224'],
    ['1', 'mi2', 'ac', '640'],
    ['1', 'mi2', 'km2', '2.589988110336'],
    ['1', 'us-gal', 'L', '3.785411784'],
    ['1', 'imp-gal', 'L', '4.54609'],
    ['1', 'us-floz', 'mL', '29.5735295625'],
    ['1', 'imp-floz', 'mL', '28.4130625'],
    ['1', 'us-cup', 'mL', '236.5882365'],
    ['1', 'us-gal', 'us-tsp', '768'],
    ['1', 'us-tbsp', 'us-tsp', '3'],
    ['1', 'bbl', 'L', '158.987294928'],
    ['1', 'ft3', 'in3', '1728'],
    ['1', 'mph', 'km/h', '1.609344'],
    ['1', 'kn', 'km/h', '1.852'],
    ['1', 'wk', 'h', '168'],
    ['1', 'atm', 'Torr', '760'],
    ['1', 'mmHg', 'Pa', '133.322387415'],
    ['1', 'inHg', 'Pa', '3386.388640341'],
    ['1', 'kWh', 'MJ', '3.6'],
    ['1', 'BTU', 'J', '1055.05585262'],
    ['1', 'ft-lbf', 'J', '1.3558179483314004'],
    ['1', 'eV', 'J', '1.602176634e-19'],
    ['1', 'hp', 'W', '745.69987158227022'],
    ['1', 'PS', 'W', '735.49875'],
    ['1', 'turn', 'deg', '360'],
    ['1', 'deg', 'arcsec', '3600'],
    ['100', 'grad', 'deg', '90'],
  ]);
  for (const [value, from, to, text] of expected) {
    const result = convert(value, from, to);
    assert.deepEqual([result.text, result.exact], [text, true], `${value} ${from} to ${to}`);
    assert.equal(result.value, Number(text));
  }
});

test('rounded results match published values', () => {
  const expected = /** @type {const} */ ([
    ['1', 'psi', 'Pa', 6894.757293168],
    ['1', 'BTU/h', 'W', 0.29307107017],
    ['1', 'pc', 'm', 3.085677581491367e16],
    ['1', 'us-survey-ft', 'm', 0.304800609601],
    ['180', 'deg', 'rad', Math.PI],
    ['1', 'rad', 'arcsec', 206264.80624709636],
    ['1', 'c', 'mph', 670616629.3843951],
  ]);
  for (const [value, from, to, number] of expected) {
    const result = convert(value, from, to);
    assert.equal(result.exact, false, `${from} to ${to}`);
    assert.ok(Math.abs(result.value / number - 1) < 1e-11, `${from} to ${to}: ${result.text}`);
  }
  assert.equal(convert(1, 'rad', 'mrad').exact, true);
  assert.equal(convert(0, 'deg', 'rad').exact, true);
});

test('converts temperatures by their fixed points', () => {
  const points = /** @type {const} */ ([
    ['0', '32', '273.15', '491.67'],
    ['100', '212', '373.15', '671.67'],
    ['-40', '-40', '233.15', '419.67'],
    ['-273.15', '-459.67', '0', '0'],
  ]);
  for (const [c, f, k, r] of points) {
    const row = /** @type {const} */ ([
      ['C', c],
      ['F', f],
      ['K', k],
      ['R', r],
    ]);
    for (const [from, value] of row) {
      for (const [to, text] of row) assert.equal(convert(value, from, to).text, text);
    }
  }
  assert.equal(convert('98.6', '°F', '°C').text, '37');
});

test('rejects temperatures below absolute zero, however slightly', () => {
  for (const [value, unit] of /** @type {const} */ ([
    ['-273.150000000000000000001', 'C'],
    ['-459.68', 'F'],
    ['-1e-300', 'K'],
    ['-1', 'R'],
  ])) {
    assert.throws(() => convert(value, unit, 'K'), RangeError);
  }
  assert.equal(convert(-5, 'm', 'cm').text, '-500');
});

test('keeps bits and bytes, and SI and binary prefixes, apart', () => {
  assert.equal(convert(1, 'B', 'b').text, '8');
  assert.equal(convert(1, 'MB', 'Mb').text, '8');
  assert.equal(convert(1, 'Mb', 'kB').text, '125');
  assert.equal(convert(1, 'kB', 'B').text, '1000');
  assert.equal(convert(1, 'KiB', 'B').text, '1024');
  assert.equal(convert(1, 'TB', 'GiB').value, 1e12 / 2 ** 30);
  assert.equal(convert(1, 'EiB', 'B').text, String(2n ** 60n));
  assert.equal(convert(1, 'mebibyte', 'KiB').text, '1024');
  assert.throws(() => convert(1, 'KB', 'B'), /ambiguous; use kB .* or KiB/);
  assert.deepEqual([findUnit('mW').symbol, findUnit('MW').symbol], ['mW', 'MW']);
  assert.throws(() => findUnit('mb'), /did you mean Mb, MB\?/);
  assert.throws(() => findUnit('Mrad'), UnitError);
});

test('hides floating point noise but not real precision', () => {
  assert.equal(convert(0.1 + 0.2, 'm', 'm').text, '0.3');
  assert.equal(convert(1.1, 'km', 'm').text, '1100');
  assert.equal(convert('0.30000000000000004', 'm', 'm').text, '0.30000000000000004');
  assert.equal(convert('12345678901234567.89', 'm', 'mm').text, '12345678901234567890');
  assert.equal(convert(Number.MAX_SAFE_INTEGER, 'm', 'mm').text, '9007199254740991000');
  assert.equal(convert(1, 'm', 'ft').text, '3.28083989501312');
  assert.equal(convert(1, 'm', 'ft', { digits: 30 }).text, '3.28083989501312335958005249344');
  const pi = convert(180, 'deg', 'rad', { digits: 30 }).text;
  assert.equal(pi, '3.14159265358979323846264338328');
  assert.deepEqual(
    [convert('9.996', 'm', 'm', { digits: 3 }), convert('2.5', 'm', 'm', { digits: 1 })].map(
      ({ text, exact }) => [text, exact],
    ),
    [
      ['10', false],
      ['3', false],
    ],
  );
  for (const digits of [0, 31, 1.5, Number.NaN]) {
    assert.throws(() => convert(1, 'm', 'ft', { digits }), RangeError);
  }
});

test('decimal output agrees with JavaScript number formatting', () => {
  for (let i = 0; i < 3000; i++) {
    // A fixed pseudo-random sequence over many magnitudes, positive and negative.
    const digits = (i * 7919 * 104729) % 1_000_003;
    const value = (i % 2 ? -1 : 1) * Number(`${digits}e${(i % 61) - 30}`);
    assert.equal(toDecimal(parseRational(String(value)), 17).text, String(value));
  }
});

test('converting there and back returns the original value', () => {
  for (const from of UNITS) {
    for (const to of UNITS.filter((unit) => unit.category === from.category)) {
      const there = convert('123.456', from.symbol, to.symbol, { digits: 30 }).text;
      const back = convert(there, to.symbol, from.symbol, { digits: 20 }).text;
      assert.equal(back, '123.456', `${from.symbol} and ${to.symbol}`);
    }
  }
});

test('every spelling belongs to one unit', () => {
  /** @type {Map<string, string>} */
  const seen = new Map();
  for (const unit of UNITS) {
    for (const name of [unit.symbol, ...unit.names]) {
      assert.equal(seen.has(name), false, `${name} is listed twice`);
      seen.set(name, unit.symbol);
      assert.equal(findUnit(name), unit, name);
    }
    for (const name of unit.names.filter((item) => item.length >= 4)) {
      assert.equal(findUnit(`${name}s`.toUpperCase()), unit, name);
    }
  }
});

test('accepts common ways of typing a unit', () => {
  const spellings = {
    um: ['µm', 'μm', 'micron', 'Micrometres'],
    m2: ['m²', 'm^2', 'square metres', 'Square_Meters'],
    m3: ['m³', 'm^3'],
    'us-gal': ['US gallons', 'us gal'],
    ft: ['foot', 'Feet'],
    'short-ton': ['Short tons'],
  };
  for (const [symbol, names] of Object.entries(spellings)) {
    for (const name of names) assert.equal(findUnit(name).symbol, symbol, name);
  }
});

test('explains unknown, ambiguous and mismatched units', () => {
  assert.throws(() => convert(1, 'kg', 'm'), /Cannot convert mass \(kg\) to length \(m\)/);
  assert.throws(() => findUnit('kilometrs'), /did you mean km\?/);
  assert.throws(() => findUnit('Farenheit'), /did you mean F\?/);
  for (const name of ['ton', 'Tons', 'gallon', 'pints', 'cup', 'Calories', 'year']) {
    assert.throws(() => findUnit(name), /ambiguous/, name);
  }
  for (const name of ['', '__proto__', 'constructor', 'xyzzyplugh', 'a'.repeat(1_000_000)]) {
    assert.throws(() => findUnit(name), UnitError);
  }
  assert.throws(() => findUnit('xyzzyplugh'), { message: 'Unknown unit "xyzzyplugh"' });
});

test('rejects malformed and oversized numbers', () => {
  const invalid = ['', ' ', '.', '-', '1.', '1,5', '1 2', '0x10', 'NaN', 'Infinity', '1e', '--1'];
  invalid.push('1e401', '1e9999999999', '9'.repeat(101), '１');
  for (const text of invalid) assert.throws(() => convert(text, 'm', 'm'), RangeError, text);
  for (const value of [Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => convert(value, 'm', 'm'), RangeError);
  }
  // @ts-expect-error deliberately the wrong type
  assert.throws(() => convert(null, 'm', 'm'), TypeError);
  assert.equal(convert('+1.5E+2', 'm', 'm').text, '150');
  assert.equal(convert('-.5', 'm', 'm').text, '-0.5');
  assert.equal(convert('-0', 'm', 'm').text, '0');
  assert.equal(convert('1e400', 'm', 'nm').text, '1e+409');
});

test('lists units by category', () => {
  assert.deepEqual(new Set(listUnits().map((unit) => unit.category)), new Set(CATEGORIES));
  assert.deepEqual(
    listUnits('temperature').map((unit) => unit.symbol),
    ['K', 'C', 'F', 'R'],
  );
  assert.throws(() => listUnits('constructor'), RangeError);
});

test('speeds can be spelled out', () => {
  /** @type {[string, string][]} */
  const cases = [
    ['metres per second', 'm/s'],
    ['meter per second', 'm/s'],
    ['Kilometres per hour', 'km/h'],
    ['kilometer-per-hour', 'km/h'],
    ['feet per second', 'ft/s'],
    ['foot per second', 'ft/s'],
    ['miles per hour', 'mph'],
    ['mile per hour', 'mph'],
  ];
  for (const [name, symbol] of cases) assert.equal(findUnit(name).symbol, symbol, name);
  assert.equal(convert('60', 'miles per hour', 'kilometres per hour').text, '96.56064');
  assert.throws(() => findUnit('miles per second'), UnitError);
});
