import { add, divide, multiply, parseRational, subtract, toDecimal } from './rational.js';
import { AMBIGUOUS, CATEGORIES, UNITS } from './units.js';

export { CATEGORIES } from './units.js';

/**
 * @typedef {import('./units.js').Unit} Unit
 * @typedef {object} Result
 * @property {string} text the converted value in decimal
 * @property {number} value the same as a JavaScript number, which holds about 16 digits
 * @property {boolean} exact false when `text` had to be rounded
 * @property {string} from symbol of the source unit
 * @property {string} to symbol of the target unit
 * @property {string} category
 */

/** Longest unit name accepted. */
export const MAX_UNIT_LENGTH = 64;
/** Most significant digits that can be requested. */
export const MAX_DIGITS = 30;
/** An exact result is written out in full when it has at most this many significant digits. */
const EXACT_DIGITS = 21;
/** Any other result is rounded to this many. */
const ROUNDED_DIGITS = 15;

/** A unit that is unknown, ambiguous, or does not fit the other one. */
export class UnitError extends Error {
  /** @param {string} message @param {string[]} [suggestions] symbols the caller may have meant */
  constructor(message, suggestions = []) {
    super(message);
    this.name = 'UnitError';
    this.suggestions = suggestions;
  }
}

/** Evens out ways of typing a unit: "US gallon", "m²", "m^2", "µm". @param {string} text */
const normalize = (text) =>
  text
    .trim()
    .replace(/[µμ]/g, 'u')
    .replace(/\^?²|\^2/g, '2')
    .replace(/\^?³|\^3/g, '3')
    .replace(/[ _]/g, '-');

/** @type {Map<string, Unit>} symbols and names exactly as written */
const EXACT = new Map();
/** @type {Map<string, Unit>} names in lower case, with plurals */
const NAMES = new Map();
for (const unit of UNITS) {
  for (const name of [unit.symbol, ...unit.names]) {
    EXACT.set(name, unit);
    // Short names such as "ml" and symbols such as "mrad" stay case-sensitive, because case can
    // change the size. Hyphenated symbols such as "us-gal" are words, not prefixed symbols.
    if (name === unit.symbol ? !name.includes('-') : name.length < 4) continue;
    NAMES.set(name.toLowerCase(), unit);
    NAMES.set(`${name.toLowerCase()}s`, unit);
  }
}

/** Edits needed to turn one short string into another. @param {string} a @param {string} b */
function distance(a, b) {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const replaced = (previous[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1);
      row.push(Math.min(replaced, (previous[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1));
    }
    previous = row;
  }
  return previous[b.length] ?? 0;
}

/** @param {string} text normalized @returns {string[]} up to three symbols, closest first */
function suggest(text) {
  const wanted = text.toLowerCase();
  const allowed = wanted.length <= 3 ? 1 : 2;
  /** @type {Map<string, number>} */
  const best = new Map();
  for (const [name, unit] of [...EXACT, ...NAMES]) {
    const score = distance(wanted, name.toLowerCase());
    // A one-letter name is one edit away from anything short, which would be no help.
    if (score > allowed || (score > 0 && score >= Math.min(name.length, wanted.length))) continue;
    best.set(unit.symbol, Math.min(score, best.get(unit.symbol) ?? score));
  }
  const closest = Math.min(3, ...best.values());
  return [...best]
    .filter(([, score]) => score === closest)
    .slice(0, 3)
    .map(([symbol]) => symbol);
}

/**
 * Finds a unit by symbol or name. Symbols are case-sensitive; longer names are not.
 * @param {string} text
 * @returns {Unit}
 */
export function findUnit(text) {
  if (typeof text !== 'string') throw new TypeError('A unit must be a string');
  if (text.length > MAX_UNIT_LENGTH) {
    throw new UnitError(`Unit name is longer than ${MAX_UNIT_LENGTH} characters`);
  }
  const key = normalize(text);
  const lower = key.toLowerCase();
  const unit = EXACT.get(key) ?? NAMES.get(lower);
  if (unit) return unit;

  const shown = JSON.stringify(text);
  const singular = lower.replace(/s$/, '');
  const choices = AMBIGUOUS.get(key) ?? AMBIGUOUS.get(lower) ?? AMBIGUOUS.get(singular);
  if (choices) throw new UnitError(`Unit ${shown} is ambiguous; use ${choices}`);
  const suggestions = suggest(key);
  const hint = suggestions.length > 0 ? `; did you mean ${suggestions.join(', ')}?` : '';
  throw new UnitError(`Unknown unit ${shown}${hint}`, suggestions);
}

/**
 * Numbers keep the 15 digits a double can always hold, which drops noise such as the end of
 * 0.30000000000000004. Whole numbers are exact up to 2^53. Strings are never altered.
 * @param {number | string} value
 */
function read(value) {
  if (typeof value === 'string') return parseRational(value.trim());
  if (typeof value !== 'number') throw new TypeError('A value must be a number or a string');
  if (!Number.isFinite(value)) throw new RangeError('Value must be finite');
  return parseRational(Number.isSafeInteger(value) ? String(value) : value.toPrecision(15));
}

/**
 * Converts exactly, then rounds only what is shown.
 * @param {number | string} value pass a string to keep more than 15 digits
 * @param {string} from
 * @param {string} to
 * @param {{ digits?: number }} [options] `digits` rounds to that many significant digits
 * @returns {Result}
 */
export function convert(value, from, to, { digits } = {}) {
  if (digits !== undefined && !(Number.isInteger(digits) && digits >= 1 && digits <= MAX_DIGITS)) {
    throw new RangeError(`Digits must be a whole number from 1 to ${MAX_DIGITS}`);
  }
  const amount = read(value);
  const source = findUnit(from);
  const target = findUnit(to);
  if (source.category !== target.category) {
    throw new UnitError(
      `Cannot convert ${source.category} (${source.symbol}) to ${target.category} (${target.symbol})`,
    );
  }
  const base = multiply(add(amount, source.offset), source.factor);
  if (source.category === 'temperature' && base.n < 0n) {
    throw new RangeError('Temperature is below absolute zero (0 K, -273.15 C, -459.67 F)');
  }
  const result = subtract(divide(base, target.factor), target.offset);

  // Pi cancels out between two units that both use it. Otherwise the result is irrational.
  const rational = source.pi === target.pi || result.n === 0n;
  let decimal = toDecimal(result, digits ?? (rational ? EXACT_DIGITS : ROUNDED_DIGITS));
  if (digits === undefined && !decimal.exact) decimal = toDecimal(result, ROUNDED_DIGITS);
  return {
    text: decimal.text,
    value: Number(digits === undefined ? toDecimal(result, 17).text : decimal.text),
    exact: decimal.exact && rational,
    from: source.symbol,
    to: target.symbol,
    category: source.category,
  };
}

/**
 * @param {string} [category]
 * @returns {{ symbol: string, names: string[], category: string }[]}
 */
export function listUnits(category) {
  if (category !== undefined && !CATEGORIES.includes(category)) {
    throw new RangeError(`Category must be one of: ${CATEGORIES.join(', ')}`);
  }
  return UNITS.filter((unit) => category === undefined || unit.category === category).map(
    ({ symbol, names, category: group }) => ({ symbol, names: [...names], category: group }),
  );
}
