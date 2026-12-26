// Rebuilds src/data/towns.json (US and Canada, population 1,000+) from GeoNames, CC BY 4.0.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const all = createRequire(import.meta.url)('all-the-cities');
const CA = { '01': 'AB', '02': 'BC', '03': 'MB', '04': 'NB', '05': 'NL', '07': 'NS', '08': 'ON', '09': 'PE', 10: 'QC', 11: 'SK', 12: 'YT', 13: 'NT', 14: 'NU' };
const rows = all
  .filter((c) => ['US', 'CA'].includes(c.country) && c.population >= 1000)
  .map((c) => [c.name, c.country === 'CA' ? CA[c.adminCode] ?? '' : c.adminCode, +c.loc.coordinates[1].toFixed(3), +c.loc.coordinates[0].toFixed(3), c.population])
  .sort((a, b) => a[2] - b[2]);
writeFileSync(new URL('../src/data/towns.json', import.meta.url), JSON.stringify(rows));
console.log(rows.length, 'towns');
