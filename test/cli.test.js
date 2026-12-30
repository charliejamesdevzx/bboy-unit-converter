import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../bin/cli.js', import.meta.url));

/** @param {string[]} args */
const run = (...args) =>
  spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', timeout: 10_000 });

test('converts and marks rounded results', () => {
  assert.equal(run('convert', '6', 'ft', 'm').stdout, '6 ft = 1.8288 m\n');
  assert.equal(run('convert', '1', 'm', 'ft').stdout, '1 m ≈ 3.28083989501312 ft\n');
  assert.equal(run('convert', '1', 'm', 'ft', '--digits', '4').stdout, '1 m ≈ 3.281 ft\n');
  assert.equal(run('convert', '5', 'km', 'mi', '-q', '--digits', '3').stdout, '3.11\n');
});

test('accepts negative values without an option separator', () => {
  assert.equal(run('convert', '-40', 'C', 'F').stdout, '-40 C = -40 F\n');
  assert.equal(run('convert', '-.5', 'm', 'cm').stdout, '-.5 m = -50 cm\n');
  assert.equal(run('convert', '--', '-1', 'm', 'cm').stdout, '-1 m = -100 cm\n');
});

test('lists units', () => {
  assert.match(run('list', 'data').stdout, /^data\n {2}b {13}bit\n/);
  assert.equal(run('list').stdout.split('\n\n').length, 12);
});

test('errors exit with 2 and explain themselves', () => {
  assert.match(run('convert', '1', 'kg', 'm').stderr, /Cannot convert mass \(kg\) to length/);
  assert.match(run('convert', '1', 'metrs', 'ft').stderr, /did you mean m\?/);
  const mistakes = [
    [],
    ['explode'],
    ['convert', '1', 'm'],
    ['convert', '1', 'm', 'ft', 'extra'],
    ['convert', 'x', 'm', 'ft'],
    ['convert', '1', 'kg', 'm'],
    ['convert', '-300', 'C', 'K'],
    ['convert', '1', 'm', 'ft', '--digits', '0'],
    ['convert', '1', 'm', 'ft', '--digits', '-5'],
    ['convert', '1', 'm', 'ft', '--nope'],
    ['list', 'colors'],
    ['list', '--quiet'],
  ];
  for (const args of mistakes) {
    const result = run(...args);
    assert.equal(result.status, 2, args.join(' '));
    assert.equal(result.stdout, '');
  }
  assert.equal(run('--help').status, 0);
});
