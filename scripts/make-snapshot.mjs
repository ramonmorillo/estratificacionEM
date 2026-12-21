// Genera tests/fixtures/calc-snapshot.json con el motor ORIGINAL (calculatePriority) para las respuestas de referencia.
import fs from 'node:fs';
import {GOLD} from '../tests/fixtures/extractor-gold.js';
import {priorityOf} from './eval-extractor.js';
const snap = {};
for (const c of GOLD) { const r = priorityOf(Object.entries(c.gold).filter(([, g]) => g !== 'review')); snap[c.id] = r ? {total: r.total, priority: r.priority, automatic: r.automatic} : null; }
fs.writeFileSync(new URL('../tests/fixtures/calc-snapshot.json', import.meta.url), JSON.stringify(snap, null, 1) + '\n');
