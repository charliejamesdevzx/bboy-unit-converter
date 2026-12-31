import { divide, multiply, parseRational } from './rational.js';

/**
 * @typedef {import('./rational.js').Rational} Rational
 * @typedef {object} Unit
 * @property {string} symbol matched exactly, because "Mb" and "MB" differ
 * @property {string[]} names other spellings; those with three letters or more ignore case
 * @property {string} category
 * @property {Rational} factor how many base units one of these is
 * @property {Rational} offset added, in this unit, before multiplying (temperature only)
 * @property {boolean} pi whether the true factor is `factor` divided by pi, or multiplied by it
 * @typedef {[symbol: string, names: string, times: string, over?: string, extra?: { offset?: string, pi?: boolean }]} Row
 */

/** Fifty decimals: far more than the thirty digits that can be asked for. */
const PI = '3.14159265358979323846264338327950288419716939937510';

// Sources, cited by tag below.
//   [SI]  BIPM, The International System of Units (SI Brochure), 9th edition.
//   [811] NIST Special Publication 811 (2008), appendix B. Exact factors are the ones in bold.
//   [44]  NIST Handbook 44, appendix C, for US customary measures.
//   [WMA] UK Units of Measurement Regulations 1995, for imperial measures.
//   [IAU] IAU 2012 resolution B2 (astronomical unit) and IAU 2015 resolution B2 (parsec).
//   [IEC] IEC 80000-13, for binary prefixes.
//
// Every row is: symbol, other names, factor, divisor. Factors separated by spaces are multiplied.
/** @type {Record<string, Row[]>} */
const TABLE = {
  // Base: metre.
  length: [
    ['nm', 'nanometre nanometer', '1e-9'],
    ['um', 'micrometre micrometer micron', '1e-6'],
    ['mm', 'millimetre millimeter', '1e-3'],
    ['cm', 'centimetre centimeter', '1e-2'],
    ['dm', 'decimetre decimeter', '1e-1'],
    ['m', 'metre meter', '1'],
    ['km', 'kilometre kilometer', '1e3'],
    ['in', 'inch inches', '0.0254'], // International yard and pound agreement, 1959 [811]
    ['ft', 'foot feet', '0.0254 12'],
    ['yd', 'yard', '0.0254 36'],
    ['mi', 'mile', '0.0254 63360'],
    ['us-survey-ft', 'us-survey-foot us-survey-feet', '1200', '3937'], // [811], retired in 2022
    ['nmi', 'nautical-mile', '1852'], // [SI]
    ['au', 'astronomical-unit', '149597870700'], // [IAU]
    ['ly', 'light-year', '299792458 86400 365.25'], // speed of light times a Julian year
    ['pc', 'parsec', '149597870700 648000', PI, { pi: true }], // [IAU]
  ],
  // Base: kilogram.
  mass: [
    ['ug', 'microgram mcg', '1e-9'],
    ['mg', 'milligram', '1e-6'],
    ['g', 'gram gramme', '1e-3'],
    ['kg', 'kilogram kilogramme kilo', '1'],
    ['t', 'tonne metric-ton', '1e3'], // [SI]
    ['gr', 'grain', '0.45359237', '7000'],
    ['oz', 'ounce', '0.45359237', '16'],
    ['lb', 'pound lbs', '0.45359237'], // avoirdupois pound, 1959 agreement [811]
    ['st', 'stone', '0.45359237 14'],
    ['short-ton', 'us-ton', '0.45359237 2000'],
    ['long-ton', 'imperial-ton imp-ton', '0.45359237 2240'],
    ['ozt', 'troy-ounce', '0.45359237 480', '7000'], // 480 grains [811]
  ],
  // Base: kelvin. Kelvin = (value + offset) * factor.
  temperature: [
    ['K', 'kelvin', '1'],
    ['C', 'celsius degC °C centigrade', '1', '1', { offset: '273.15' }], // [SI]
    ['F', 'fahrenheit degF °F', '5', '9', { offset: '459.67' }], // [811]
    ['R', 'rankine degR °R', '5', '9'],
  ],
  // Base: square metre.
  area: [
    ['mm2', 'square-millimetre square-millimeter', '1e-6'],
    ['cm2', 'square-centimetre square-centimeter', '1e-4'],
    ['m2', 'square-metre square-meter sqm', '1'],
    ['ha', 'hectare', '1e4'], // [SI]
    ['km2', 'square-kilometre square-kilometer', '1e6'],
    ['in2', 'square-inch square-inches sqin', '0.0254 0.0254'],
    ['ft2', 'square-foot square-feet sqft', '0.3048 0.3048'],
    ['yd2', 'square-yard sqyd', '0.9144 0.9144'],
    ['ac', 'acre', '0.9144 0.9144 4840'], // international yard, not US survey
    ['mi2', 'square-mile sqmi', '1609.344 1609.344'],
  ],
  // Base: cubic metre.
  volume: [
    ['mm3', 'cubic-millimetre cubic-millimeter', '1e-9'],
    ['mL', 'ml millilitre milliliter cm3 cc cubic-centimetre cubic-centimeter', '1e-6'],
    ['cL', 'cl centilitre centiliter', '1e-5'],
    ['dL', 'dl decilitre deciliter', '1e-4'],
    ['L', 'l litre liter dm3', '1e-3'], // [SI]
    ['m3', 'cubic-metre cubic-meter', '1'],
    ['in3', 'cubic-inch cubic-inches', '0.0254 0.0254 0.0254'],
    ['ft3', 'cubic-foot cubic-feet', '0.3048 0.3048 0.3048'],
    ['yd3', 'cubic-yard', '0.9144 0.9144 0.9144'],
    // The US liquid gallon is 231 cubic inches [44].
    ['us-tsp', 'us-teaspoon', '231 0.0254 0.0254 0.0254', '768'],
    ['us-tbsp', 'us-tablespoon', '231 0.0254 0.0254 0.0254', '256'],
    ['us-floz', 'us-fluid-ounce us-fl-oz', '231 0.0254 0.0254 0.0254', '128'],
    ['us-cup', '', '231 0.0254 0.0254 0.0254', '16'],
    ['us-pt', 'us-pint', '231 0.0254 0.0254 0.0254', '8'],
    ['us-qt', 'us-quart', '231 0.0254 0.0254 0.0254', '4'],
    ['us-gal', 'us-gallon', '231 0.0254 0.0254 0.0254'],
    ['bbl', 'oil-barrel', '231 0.0254 0.0254 0.0254 42'], // 42 US gallons [811]
    // The imperial gallon is 4.54609 litres [WMA].
    ['imp-floz', 'imp-fluid-ounce imperial-fluid-ounce imp-fl-oz', '0.00454609', '160'],
    ['imp-pt', 'imp-pint imperial-pint', '0.00454609', '8'],
    ['imp-qt', 'imp-quart imperial-quart', '0.00454609', '4'],
    ['imp-gal', 'imp-gallon imperial-gallon', '0.00454609'],
  ],
  // Base: metre per second.
  speed: [
    ['m/s', 'mps metre-per-second metres-per-second meter-per-second meters-per-second', '1'],
    [
      'km/h',
      'kph kmh kilometre-per-hour kilometres-per-hour kilometer-per-hour kilometers-per-hour',
      '1000',
      '3600',
    ],
    ['ft/s', 'fps foot-per-second feet-per-second', '0.3048'],
    ['mph', 'mi/h mile-per-hour miles-per-hour', '1609.344', '3600'],
    ['kn', 'knot kt', '1852', '3600'], // [SI]
    ['c', 'speed-of-light', '299792458'], // exact by the definition of the metre [SI]
  ],
  // Base: second.
  time: [
    ['ns', 'nanosecond', '1e-9'],
    ['us', 'microsecond', '1e-6'],
    ['ms', 'millisecond', '1e-3'],
    ['s', 'second sec', '1'],
    ['min', 'minute', '60'],
    ['h', 'hour hr', '3600'],
    ['d', 'day', '86400'],
    ['wk', 'week', '604800'],
  ],
  // Base: bit. A byte is 8 bits.
  data: [
    ['b', 'bit', '1'],
    ['kb', 'kilobit kbit', '1e3'], // powers of 1000 [SI]
    ['Mb', 'megabit Mbit', '1e6'],
    ['Gb', 'gigabit Gbit', '1e9'],
    ['Tb', 'terabit Tbit', '1e12'],
    ['Pb', 'petabit Pbit', '1e15'],
    ['Kib', 'kibibit Kibit', '1024'], // powers of 1024 [IEC]
    ['Mib', 'mebibit Mibit', '1048576'],
    ['Gib', 'gibibit Gibit', '1073741824'],
    ['Tib', 'tebibit Tibit', '1099511627776'],
    ['Pib', 'pebibit Pibit', '1125899906842624'],
    ['B', 'byte', '8'],
    ['kB', 'kilobyte', '8e3'],
    ['MB', 'megabyte', '8e6'],
    ['GB', 'gigabyte', '8e9'],
    ['TB', 'terabyte', '8e12'],
    ['PB', 'petabyte', '8e15'],
    ['EB', 'exabyte', '8e18'],
    ['KiB', 'kibibyte', '8 1024'],
    ['MiB', 'mebibyte', '8 1048576'],
    ['GiB', 'gibibyte', '8 1073741824'],
    ['TiB', 'tebibyte', '8 1099511627776'],
    ['PiB', 'pebibyte', '8 1125899906842624'],
    ['EiB', 'exbibyte', '8 1152921504606846976'],
  ],
  // Base: pascal.
  pressure: [
    ['Pa', 'pascal', '1'],
    ['hPa', 'hectopascal', '1e2'],
    ['kPa', 'kilopascal', '1e3'],
    ['MPa', 'megapascal', '1e6'],
    ['mbar', 'millibar', '1e2'],
    ['bar', '', '1e5'], // [811]
    ['atm', 'atmosphere', '101325'], // standard atmosphere [811]
    ['Torr', 'torr', '101325', '760'], // [811]
    ['mmHg', '', '13.5951 9.80665'], // conventional mercury density and gravity [811]
    ['inHg', '', '13.5951 9.80665 25.4'],
    ['psi', '', '0.45359237 9.80665', '0.0254 0.0254'], // pound-force per square inch [811]
  ],
  // Base: joule.
  energy: [
    ['J', 'joule', '1'],
    ['kJ', 'kilojoule', '1e3'],
    ['MJ', 'megajoule', '1e6'],
    ['GJ', 'gigajoule', '1e9'],
    ['Wh', 'watt-hour', '3600'],
    ['kWh', 'kilowatt-hour', '3.6e6'],
    ['MWh', 'megawatt-hour', '3.6e9'],
    ['cal', '', '4.184'], // thermochemical calorie [811]
    ['kcal', 'kilocalorie', '4184'],
    ['BTU', 'Btu', '4.1868 453.59237 5', '9'], // International Table Btu [811]
    ['ft-lbf', 'foot-pound', '0.3048 0.45359237 9.80665'], // [811]
    ['erg', '', '1e-7'], // [811]
    ['eV', 'electronvolt', '1.602176634e-19'], // exact since 2019 [SI]
  ],
  // Base: watt.
  power: [
    ['mW', 'milliwatt', '1e-3'],
    ['W', 'watt', '1'],
    ['kW', 'kilowatt', '1e3'],
    ['MW', 'megawatt', '1e6'],
    ['GW', 'gigawatt', '1e9'],
    ['hp', 'horsepower mechanical-horsepower', '550 0.3048 0.45359237 9.80665'], // 550 ft-lbf/s [811]
    ['PS', 'metric-horsepower', '75 9.80665'], // 75 kgf m/s [811]
    ['BTU/h', 'Btu/h', '4.1868 453.59237 5', '9 3600'],
  ],
  // Base: degree, so that only the radian needs pi.
  angle: [
    ['deg', 'degree °', '1'],
    ['arcmin', 'arcminute', '1', '60'], // [SI]
    ['arcsec', 'arcsecond', '1', '3600'],
    ['rad', 'radian', '180', PI, { pi: true }], // [SI]
    ['mrad', 'milliradian', '0.18', PI, { pi: true }],
    ['grad', 'gradian gon', '0.9'], // 400 to a turn [811]
    ['turn', 'turns revolution rev', '360'],
  ],
};

/** @param {string} list numbers separated by spaces */
const product = (list) => list.split(' ').map(parseRational).reduce(multiply);

/** @type {readonly Unit[]} */
export const UNITS = Object.entries(TABLE).flatMap(([category, rows]) =>
  rows.map(([symbol, names, times, over = '1', { offset = '0', pi = false } = {}]) => ({
    symbol,
    names: names.split(' ').filter(Boolean),
    category,
    factor: divide(product(times), product(over)),
    offset: parseRational(offset),
    pi,
  })),
);

/** @type {readonly string[]} */
export const CATEGORIES = Object.keys(TABLE);

/**
 * Names in everyday use that mean more than one unit, with what to write instead. Guessing would
 * be wrong by up to a factor of a thousand.
 * @type {ReadonlyMap<string, string>}
 */
export const AMBIGUOUS = new Map([
  ['ton', 'short-ton (2000 lb), long-ton (2240 lb) or t (1000 kg)'],
  ['gal', 'us-gal or imp-gal'],
  ['gallon', 'us-gal or imp-gal'],
  ['qt', 'us-qt or imp-qt'],
  ['quart', 'us-qt or imp-qt'],
  ['pt', 'us-pt or imp-pt'],
  ['pint', 'us-pt or imp-pt'],
  ['cup', 'us-cup, or a volume in mL'],
  ['tbsp', 'us-tbsp, or a volume in mL'],
  ['tablespoon', 'us-tbsp, or a volume in mL'],
  ['tsp', 'us-tsp, or a volume in mL'],
  ['teaspoon', 'us-tsp, or a volume in mL'],
  ['floz', 'us-floz or imp-floz (or oz for mass)'],
  ['fl-oz', 'us-floz or imp-floz (or oz for mass)'],
  ['fluid-ounce', 'us-floz or imp-floz (or oz for mass)'],
  ['KB', 'kB (1000 bytes) or KiB (1024 bytes)'],
  ['Kb', 'kb (1000 bits) or Kib (1024 bits)'],
  ['Cal', 'cal or kcal (the food calorie)'],
  ['calorie', 'cal or kcal (the food calorie)'],
  ['month', 'd, because months differ in length'],
  ['year', 'd, because years differ in length'],
]);
