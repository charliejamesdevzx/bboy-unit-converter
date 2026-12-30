/**
 * Exact fractions. Doing the arithmetic in whole numbers means there is no floating point noise
 * to hide: anything a result loses is lost in the final rounding, and reported.
 *
 * @typedef {{ n: bigint, d: bigint }} Rational a fraction n/d, with d always positive
 */

/** Longest number text accepted. */
export const MAX_NUMBER_LENGTH = 100;
/** Largest power of ten accepted in a number such as 1e300. */
export const MAX_EXPONENT = 400;

const NUMBER = /^([+-]?)(\d+)?(?:\.(\d+))?(?:[eE]([+-]?\d{1,3}))?$/;

/**
 * @param {string} text a decimal number, optionally with an exponent
 * @returns {Rational}
 */
export function parseRational(text) {
  const shown = JSON.stringify(text.slice(0, 40));
  if (text.length > MAX_NUMBER_LENGTH) {
    throw new RangeError(`Number ${shown} is longer than ${MAX_NUMBER_LENGTH} characters`);
  }
  const match = NUMBER.exec(text);
  const [, sign, whole = '', fraction = '', power = '0'] = match ?? [];
  if (!match || whole + fraction === '') throw new RangeError(`${shown} is not a decimal number`);
  if (Math.abs(Number(power)) > MAX_EXPONENT) {
    throw new RangeError(`Exponent of ${shown} is beyond ${MAX_EXPONENT}`);
  }
  const digits = BigInt(whole + fraction) * (sign === '-' ? -1n : 1n);
  const exponent = Number(power) - fraction.length;
  return exponent < 0
    ? { n: digits, d: 10n ** BigInt(-exponent) }
    : { n: digits * 10n ** BigInt(exponent), d: 1n };
}

/** @param {Rational} a @param {Rational} b @returns {Rational} */
export const add = (a, b) => ({ n: a.n * b.d + b.n * a.d, d: a.d * b.d });
/** @param {Rational} a @param {Rational} b @returns {Rational} */
export const subtract = (a, b) => ({ n: a.n * b.d - b.n * a.d, d: a.d * b.d });
/** @param {Rational} a @param {Rational} b @returns {Rational} */
export const multiply = (a, b) => ({ n: a.n * b.n, d: a.d * b.d });
/** @param {Rational} a @param {Rational} b a positive fraction @returns {Rational} */
export const divide = (a, b) => ({ n: a.n * b.d, d: a.d * b.n });

/**
 * Rounds to a number of significant digits, with halves going away from zero.
 * @param {Rational} value
 * @param {number} count
 * @returns {{ text: string, exact: boolean }} `exact` means rounding changed nothing
 */
export function toDecimal({ n, d }, count) {
  if (n === 0n) return { text: '0', exact: true };
  const size = n < 0n ? -n : n;
  // The position of the first digit is this or one less.
  let exponent = size.toString().length - d.toString().length;
  const atLeast =
    exponent < 0 ? size * 10n ** BigInt(-exponent) >= d : size >= d * 10n ** BigInt(exponent);
  if (!atLeast) exponent--;

  const shift = count - 1 - exponent;
  const top = shift > 0 ? size * 10n ** BigInt(shift) : size;
  const bottom = shift < 0 ? d * 10n ** BigInt(-shift) : d;
  const rest = top % bottom;
  let digits = (top / bottom + (rest * 2n >= bottom ? 1n : 0n)).toString();
  // Rounding 9.99 up gives 10.0, one digit longer.
  if (digits.length > count) exponent++;
  digits = digits.replace(/0+$/, '');

  const sign = n < 0n ? '-' : '';
  return { text: sign + place(digits, exponent), exact: rest === 0n };
}

/**
 * Writes digits as plain or scientific notation, switching where JavaScript numbers do.
 * @param {string} digits without trailing zeros
 * @param {number} exponent power of ten of the first digit
 */
function place(digits, exponent) {
  if (exponent > 20 || exponent < -6) {
    const fraction = digits.length > 1 ? `.${digits.slice(1)}` : '';
    return `${digits[0]}${fraction}e${exponent < 0 ? '-' : '+'}${Math.abs(exponent)}`;
  }
  if (exponent < 0) return `0.${'0'.repeat(-exponent - 1)}${digits}`;
  const whole = digits.slice(0, exponent + 1).padEnd(exponent + 1, '0');
  const fraction = digits.slice(exponent + 1);
  return fraction ? `${whole}.${fraction}` : whole;
}
