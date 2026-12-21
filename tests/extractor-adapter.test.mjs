import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {evaluate, legacy, current, priorityOf} from '../scripts/eval-extractor.js';
import {GOLD, REFERENCE_DATE} from './fixtures/extractor-gold.js';
import {extract, analyzeUncertainty, buildInterview} from '../assets/cmo-ds/cmo-clinical-extractor.js';
import {adapter, withCase} from '../assets/extractor/adapter.js';
import {CMO_EM_MODEL as MODEL} from '../assets/js/model.js';

const run = (t, o = {}) => extract(t, adapter, {referenceDate: REFERENCE_DATE, ...o});

test('banco sintético: ≥30 casos, conjuntos dev/eval separados, ids únicos', () => {
  assert.ok(GOLD.length >= 30); assert.equal(new Set(GOLD.map(c => c.id)).size, GOLD.length);
  assert.ok(GOLD.filter(c => c.set === 'dev').length >= 10 && GOLD.filter(c => c.set === 'eval').length >= 15);
});
for (const set of ['dev', 'eval']) test(`evaluación (${set}): sin firmes indebidas, sin errores de valor/puntuación y mejor sensibilidad que el extractor anterior`, () => {
  const cs = GOLD.filter(c => c.set === set), a = evaluate(legacy, cs).t, b = evaluate(current, cs).t;
  assert.equal(b.unsafe, 0); assert.equal(b.wrongValue, 0); assert.equal(b.scoring, 0); assert.equal(b.priorityDiff, 0);
  assert.ok(b.tp >= a.tp && b.fp <= a.fp);
});
test('regresión: el motor original calculatePriority da lo mismo para las respuestas de referencia (instantánea)', () => {
  const snap = JSON.parse(fs.readFileSync(new URL('./fixtures/calc-snapshot.json', import.meta.url), 'utf8'));
  for (const c of GOLD) { const r = priorityOf(Object.entries(c.gold).filter(([, g]) => g !== 'review')); assert.deepEqual(r && {total: r.total, priority: r.priority, automatic: r.automatic}, snap[c.id], c.id); }
});
test('las propuestas usan solo valores válidos del modelo', () => {
  for (const c of GOLD) for (const v of Object.values(run(c.text).variables)) for (const p of v.proposals) if (p.value != null && typeof p.value !== 'object') {
    const mv = MODEL.variables.find(x => x.id === v.id);
    assert.ok(mv.type === 'checkbox' ? ['yes', 'no'].includes(p.value) : mv.options.some(o => String(o.value) === String(p.value)), `${c.id}/${v.id}: ${p.value}`);
  }
});
test('«no fumador» no es tabaquismo y «15 años de evolución» no es la edad (falsos positivos del extractor anterior)', () => {
  assert.equal(run('Varón. No fumador.').variables.smoking.value, 'no');
  assert.notEqual(run('Mujer de 38 años con 15 años de evolución.').variables.age_under_16.value, 'yes');
});
test('negación con enumeración y adversativa; antecedentes familiares no se atribuyen al paciente', () => {
  assert.equal(run('No presenta depresión ni ansiedad, aunque sí epilepsia.').variables.neuro_psych_comorbidity.value, 'yes');
  assert.notEqual(run('Antecedentes familiares: madre con depresión.').variables.neuro_psych_comorbidity.status, 'green');
});
test('la ausencia de información nunca es «No»', () => {
  const r = run('Varón, 30 años.'); for (const id of ['smoking', 'polypharmacy', 'active_oncohematologic', 'cognitive_decline']) assert.notEqual(r.variables[id].status, 'green', id);
});
test('variables manuales o no evaluables nunca son verdes ni confirmables en bloque', () => {
  const r = run('Mala adherencia. Aislamiento social.'); for (const v of Object.values(r.variables)) if (['manual', 'not-evaluable'].includes(v.resolution)) { assert.notEqual(v.status, 'green', v.id); assert.equal(v.batchConfirmable, false, v.id); }
});
test('determinismo y fecha de referencia explícita', () => {
  const t = 'Mujer de 62 años con EMSP, diagnosticada en 2002.'; assert.deepEqual(run(t).variables, run(t).variables);
  const d = run(t).variables.diagnosis_over_20y; assert.equal(d.status, 'amber'); assert.equal(d.proposals[0].value, 'yes'); // derivada con la fecha de referencia: nunca verde
  assert.equal(run('Varón diagnosticado hace 22 años.').variables.diagnosis_over_20y.value, 'yes');
});
test('entrevista local y análisis de incertidumbre con el motor original', () => {
  const res = run('Mujer de 40 años. Epilepsia.'); const iv = buildInterview(res, adapter); assert.ok(iv.items.length > 0);
  const u = analyzeUncertainty(withCase(), Object.fromEntries(Object.values(res.variables).filter(v => v.status === 'green').map(v => [v.id, v.value])));
  assert.equal(typeof u.reliable, 'boolean'); if (!u.reliable) assert.ok(u.reason);
});
test('privacidad: sin red, almacenamiento persistente, consola ni telemetría en el adaptador', () => {
  const src = fs.readFileSync(new URL('../assets/extractor/adapter.js', import.meta.url), 'utf8');
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|console\.|new Date\(|Date\.now/.test(src));
});
test('los archivos del extractor anterior y del modelo no se han modificado', () => {
  const sha = f => crypto.createHash('sha256').update(fs.readFileSync(new URL(f, import.meta.url))).digest('hex');
  assert.ok(fs.readFileSync(new URL('./fixtures/model.sha256', import.meta.url), 'utf8').includes(sha('../assets/js/model.js')));
  assert.equal(sha('../assets/js/extraction-rules.js'), '7485f2b7b706dd698a6be42ee4c7bf1bff372994811eb3704cd86b15987a1b6d');
});
