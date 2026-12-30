# bboy-unit-converter

Convert units from the command line or JavaScript, using exact definitions. Everything runs locally and there are no runtime dependencies.

It covers length, mass, temperature, area, volume, speed, time, data, pressure, energy, power and angle. The arithmetic uses whole-number fractions rather than floating point, so results are exact until the final rounding, and the output says whether any rounding happened.

## Install

Requires Node.js 22 or later.

```bash
npm install --global github:charliejamesdevzx/bboy-unit-converter#v1.0.0
```

## Command line

```console
$ bboy-unit-converter convert 6 ft m
6 ft = 1.8288 m

$ bboy-unit-converter convert -40 C F
-40 C = -40 F

$ bboy-unit-converter convert 1 GiB MB
1 GiB = 1073.741824 MB

$ bboy-unit-converter convert 1 m ft
1 m ≈ 3.28083989501312 ft

$ bboy-unit-converter convert 5 km mi --digits 3 --quiet
3.11

$ bboy-unit-converter list angle
angle
  deg           degree, °
  arcmin        arcminute
  arcsec        arcsecond
  rad           radian
  mrad          milliradian
  grad          gradian, gon
  turn          turns, revolution, rev
```

`=` marks an exact result and `≈` a rounded one. `list` without a category shows every unit.

Exit codes are `0` for success and `2` for a usage error or a conversion that cannot be done.

## Units with more than one meaning

Symbols are case-sensitive, because `Mb` is a megabit and `MB` a megabyte. Names of four letters or more, such as `Metres`, are not.

A name that means different things in different places is refused, with the alternatives:

```console
$ bboy-unit-converter convert 1 gal L
Error: Unit "gal" is ambiguous; use us-gal or imp-gal

$ bboy-unit-converter convert 1 KB B
Error: Unit "KB" is ambiguous; use kB (1000 bytes) or KiB (1024 bytes)

$ bboy-unit-converter convert 1 metrs ft
Error: Unknown unit "metrs"; did you mean m?
```

Some units have several definitions and only one is offered here:

| Unit          | Definition used                                                    |
| ------------- | ------------------------------------------------------------------ |
| `hp`          | Mechanical, 550 foot-pounds per second. Metric horsepower is `PS`. |
| `cal`, `kcal` | Thermochemical, 4.184 J                                            |
| `BTU`         | International Table, 1055.05585262 J                               |
| `ac`          | From the international foot, not the US survey foot                |
| `oz`, `lb`    | Avoirdupois. The troy ounce is `ozt`.                              |

## Library

```js
import { convert, listUnits } from 'bboy-unit-converter';

convert(1, 'mi', 'km').value; // 1.609344
convert('0.1', 'us-gal', 'mL').text; // '378.5411784'
convert(1, 'm', 'ft', { digits: 4 }); // { text: '3.281', value: 3.281, exact: false, … }
convert(1, 'kg', 'm'); // throws UnitError
listUnits('mass'); // [{ symbol, names, category }, …]
```

## Limits

- An exact result is written in full up to 21 significant digits. Anything else is rounded to 15, or to `--digits` (1 to 30).
- A JavaScript number is read to 15 significant digits, unless it is a safe integer. Pass a string to keep more.
- Temperatures are points on a scale, not differences, and below absolute zero they are refused. Negative values of other quantities are allowed.
- Input numbers are limited to 100 characters and exponents of ±400.
- Compound units such as `kg/m3`, unit arithmetic, months, years and currencies are not supported.

See [SECURITY.md](SECURITY.md) to report a vulnerability and [CONTRIBUTING.md](CONTRIBUTING.md) to contribute.

## License

[MIT](LICENSE)
