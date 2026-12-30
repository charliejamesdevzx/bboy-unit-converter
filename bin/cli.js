#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { CATEGORIES, convert, listUnits } from '../src/index.js';

const HELP = `Usage:
  bboy-unit-converter convert <value> <from> <to> [--digits <n>] [--quiet]
  bboy-unit-converter list [category]

Unit symbols are case-sensitive: Mb is megabit, MB is megabyte.

  --digits <1-30>   Round to this many significant digits
  -q, --quiet       Print only the converted number
  -h, --help        Show this help

Categories: ${CATEGORIES.slice(0, 6).join(', ')},
  ${CATEGORIES.slice(6).join(', ')}

"=" marks an exact result and "≈" a rounded one.
Exit codes: 0 success, 2 usage error or impossible conversion`;

/** @param {string} message @param {number} code */
function stop(message, code) {
  console.error(message);
  process.exitCode = code;
}

function main() {
  // A leading space stops parseArgs from reading a negative number such as -40 as an option.
  const args = process.argv.slice(2).map((arg) => (/^-[\d.]/.test(arg) ? ` ${arg}` : arg));
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      digits: { type: 'string' },
      quiet: { type: 'boolean', short: 'q' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) return console.log(HELP);
  const [command, ...rest] = positionals;

  if (command === 'list' && rest.length <= 1) {
    if (values.digits !== undefined || values.quiet) throw new Error('list takes no options');
    let group = '';
    for (const { symbol, names, category } of listUnits(rest[0])) {
      if (category !== group) console.log(`${group ? '\n' : ''}${category}`);
      group = category;
      console.log(`  ${symbol.padEnd(14)}${names.join(', ')}`.trimEnd());
    }
    return;
  }

  const [value, from, to, ...extra] = rest;
  if (command !== 'convert' || !value || !from || !to || extra.length > 0) return stop(HELP, 2);
  if (values.digits !== undefined && !/^\d{1,2}$/.test(values.digits)) {
    throw new Error('--digits must be a whole number');
  }
  const digits = values.digits === undefined ? undefined : Number(values.digits);
  const result = convert(value, from, to, { digits });
  if (values.quiet) return console.log(result.text);
  const sign = result.exact ? '=' : '≈';
  console.log(`${value.trim()} ${result.from} ${sign} ${result.text} ${result.to}`);
}

try {
  main();
} catch (error) {
  stop(`Error: ${error instanceof Error ? error.message : String(error)}`, 2);
}
