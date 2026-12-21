// Adaptador CMO-EM para el CMO Clinical Extractor (núcleo común, DS 0.4.0).
// Propone respuestas con la codificación del formulario (checkbox: 'yes'/'no'; select: valor de opción). No asigna puntos:
// el único motor es calculatePriority() de model.js (sin cambios). Una variable sin dato queda pendiente; la ausencia de
// información NUNCA se propone como «No». Donde el modelo no define un criterio operativo se deja para entrevista [PENDIENTE].
import {CMO_EM_MODEL as MODEL, calculatePriority} from '../js/model.js';
import {evidenceOf, contextOf as coreContextOf, evalWindow} from '../cmo-ds/cmo-extractor-core.js';

export const ADAPTER_VERSION = '1.0.0';
const NUM_WORDS = {un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, ningun: 0, ninguno: 0, ninguna: 0, cero: 0};
const NUM = '(\\d+|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|cero|ningun|ninguno|ninguna)';
const toNumber = s => { if (s == null) return null; const k = String(s).trim(); if (k in NUM_WORDS) return NUM_WORDS[k]; const n = Number(k.replace(',', '.')); return Number.isFinite(n) ? n : null; };
const sentenceText = (doc, i) => { const s = doc.sentenceAt(i); return doc.t.slice(s.start, s.end); };
const fn = f => (m, doc, opts) => f(m, doc, opts, sentenceText(doc, m.index));
const rev = (reason, value = null) => ({review: true, value, reason});
const ok = (value, reason) => ({value, reason});

const IN_P = /(ultimo ano|ultimos (?:12|doce) meses|este ano|ultimo semestre|ultimos (?:6|seis|\d) meses|en el ultimo|durante el ano)/;
const OUT_P = /(hace (?:\d+|un|dos|tres|cuatro|cinco|diez) anos|en (?:19|20)\d\d|anos previos|anos anteriores|previamente|en el pasado)/;
/** Periodo respecto a los últimos 12 meses: expresiones relativas y, si hay fecha de referencia, fechas absolutas. */
function periodOf(doc, m, opts, s) {
  if (IN_P.test(s)) return 'in';
  const c = coreContextOf(doc, m.index, m.index + m[0].length, {referenceDate: opts.referenceDate});
  if (c.date) { const w = evalWindow(c.date, 12, opts.referenceDate); if (w === 'in' || w === 'out') return w; }
  return OUT_P.test(s) ? 'out' : 'unknown';
}

// Edad actual (compartida por age_under_16 / age_over_65). «15 años de evolución» no es una edad.
const AGE_RE = /(?:\bedad\s*(?:de|:|=)?\s*(\d{1,3})\b|\b(?:varon|mujer|hombre|paciente|nino|nina|chico|chica|senor|senora|adolescente)\s*,?\s*(?:de\s+)?(\d{1,3})\s*(?:anos|a)\b(?!\s*(?:de|desde|tras|despues))|\b(\d{1,3})\s*anos\s+de\s+edad\b|\b(\d{1,3})\s*(?:anos|a)\s*,?\s*(?:varon|mujer|hombre)\b)/;
const ageOf = m => toNumber(m.slice(1).find(Boolean));
const ageRule = (id, fnYes) => ({id, re: AGE_RE, ignoreNegation: true, description: 'Edad explícita',
  value: m => { const n = ageOf(m); if (n === null || n > 120) return rev('Edad fuera de rango plausible'); return ok(fnYes(n) ? 'yes' : 'no', `Edad ${n} años`); }});

const EDSS = '(\\d(?:[.,]\\d)?)';
const RULES = {
  pregnancy: [
    {id: 'pregnancy.1', ignoreNegation: true, description: 'Prueba de embarazo negativa', re: /\b(?:test|prueba) de embarazo negativ[oa]\b/, value: 'no'},
    {id: 'pregnancy.2', description: 'Embarazo o lactancia', re: /\b(?:embarazada|gestante|embarazo|lactancia|lactando|puerperio|posparto|postparto)\b/, value: 'yes'},
    {id: 'pregnancy.3', description: 'Deseo gestacional (el criterio exige «inminente, próximo año»)', re: /\b(?:deseo gestacional|planifica(?:ndo)? (?:un )?embarazo|busqueda de embarazo|desea (?:quedarse embarazada|embarazo))\b/,
      value: fn((m, doc, o, s) => /(inminente|proximo ano|proximos (?:12|doce) meses|a corto plazo|este ano)/.test(s) ? ok('yes', 'Deseo gestacional inminente') : rev('Deseo gestacional sin plazo: el modelo exige «inminente, en el próximo año»', 'yes'))}],
  age_under_16: [ageRule('age_under_16.1', n => n < 16)],
  age_over_65: [ageRule('age_over_65.1', n => n > 65)],
  onset_under_20: [{id: 'onset_under_20.1', ignoreNegation: true, description: 'Edad de debut', re: new RegExp('\\b(?:debut|inicio de (?:los )?sintomas|primer brote|primeros sintomas|comienzo)\\b[^.;\\d]{0,30}?(\\d{1,2})\\s*anos\\b'), value: m => ok(toNumber(m[1]) < 20 ? 'yes' : 'no', `Debut a los ${m[1]} años`)},
    {id: 'onset_under_20.2', ignoreNegation: true, description: 'Edad al diagnóstico: no equivale al debut', re: /\bdiagnosticad[oa] a los (\d{1,2})\b/, value: m => rev(`Diagnóstico a los ${m[1]} años: el modelo pide la edad de debut, no la del diagnóstico`)}],
  onset_over_40: [{id: 'onset_over_40.1', ignoreNegation: true, description: 'Edad de debut', re: new RegExp('\\b(?:debut|inicio de (?:los )?sintomas|primer brote|primeros sintomas|comienzo)\\b[^.;\\d]{0,30}?(\\d{1,2})\\s*anos\\b'), value: m => ok(toNumber(m[1]) > 40 ? 'yes' : 'no', `Debut a los ${m[1]} años`)}],
  male: [
    {id: 'male.1', description: 'Sexo masculino', re: /\b(?:varon|hombre|sexo masculino|paciente masculino)\b/, value: 'yes', whenNegated: 'review'},
    {id: 'male.2', description: 'Sexo femenino', re: /\b(?:mujer|sexo femenino|paciente femenina|embarazada|gestante)\b/, value: 'no', whenNegated: 'review'}],
  non_caucasian: [
    {id: 'non_caucasian.1', description: 'Etnia no caucásica explícita', re: /\b(?:etnia|raza) no caucasica\b|\bno caucasic[oa]\b/, ignoreNegation: true, value: 'yes'},
    {id: 'non_caucasian.2', description: 'Etnia caucásica explícita', re: /\b(?:etnia|raza) caucasica\b|\bpaciente caucasic[oa]\b/, value: 'no', whenNegated: 'review'},
    {id: 'non_caucasian.3', description: 'Origen geográfico: no equivale a etnia', re: /\b(?:origen|natural de|procedente de|nacid[oa] en) (?:africa|subsahariano|magreb|marruecos|latinoamerica|america latina|asia|china|india|filipinas)\b/, ignoreNegation: true, reviewOnly: true}],
  progressive_ms: [
    {id: 'progressive_ms.1', description: 'Fenotipo progresivo', re: /\b(?:esclerosis multiple )?(?:primaria progresiva|secundaria progresiva|empp|emsp|em progresiva|ppms|spms)\b/, value: 'yes', whenNegated: 'no'},
    {id: 'progressive_ms.2', description: 'Fenotipo remitente-recurrente', re: /\b(?:remitente[- ]recurrente|emrr|rrms|remitente recidivante)\b/, value: 'no', whenNegated: 'review'},
    {id: 'progressive_ms.3', description: 'Progresión sin fenotipo definido', re: /\b(?:progresion (?:de la )?enfermedad|forma progresiva|progresion independiente de brotes|pira)\b/, reviewOnly: true}],
  diagnosis_over_20y: [
    {id: 'diagnosis_over_20y.1', ignoreNegation: true, ignoreTemporal: true, description: 'Años de evolución explícitos', re: new RegExp('\\b(?:(mas de|menos de|>|<)\\s*)?' + NUM + '\\s*anos de evolucion\\b'),
      value: fn((m, doc, o, s) => { const n = toNumber(m[2]), op = m[1]; const fromDx = /diagnos/.test(s);
        let v = op === 'mas de' || op === '>' ? (n >= 20 ? 'yes' : null) : op === 'menos de' || op === '<' ? (n <= 20 ? 'no' : null) : n > 20 ? 'yes' : 'no';
        if (v === null) return rev(`«${m[0]}»: no permite decidir >20 años`);
        return fromDx || /^(?:mas de|>)/.test(op || '') ? ok(v, `${n} años de evolución`) : rev(`${n} años de evolución: el modelo cuenta desde el diagnóstico; verificar si es desde el debut`, v); })},
    {id: 'diagnosis_over_20y.3', ignoreNegation: true, ignoreTemporal: true, description: 'Tiempo desde el diagnóstico', re: new RegExp('\\bdiagnosticad[oa]\\s+(?:de [^.;]{0,40} )?hace\\s+' + NUM + '\\s+(anos|meses)\\b'),
      value: m => { const n = toNumber(m[1]); const y = m[2] === 'meses' ? n / 12 : n; return ok(y > 20 ? 'yes' : 'no', `Diagnóstico hace ${n} ${m[2] === 'meses' ? 'meses' : 'años'}`); }},
    {id: 'diagnosis_over_20y.2', ignoreNegation: true, ignoreTemporal: true, description: 'Año de diagnóstico (derivado con la fecha de referencia)', re: /\b(?:diagnosticad[oa] (?:de [^.;]{0,40} )?(?:en|el ano)|diagnostico (?:en|el ano))\s*((?:19|20)\d\d)\b/,
      value: (m, doc, o) => { if (!o.referenceDate) return rev('Año de diagnóstico sin fecha de referencia: no puede calcularse la evolución'); const n = Number(o.referenceDate.slice(0, 4)) - Number(m[1]); return rev(`Diagnóstico en ${m[1]}: ${n} años hasta la fecha de referencia (derivado, aproximado al año)`, n > 20 ? 'yes' : n < 20 ? 'no' : null); }}],
  delay_treatment_over_2y: [
    {id: 'delay_treatment_over_2y.1', ignoreNegation: true, ignoreTemporal: true, description: 'Demora entre síntomas e inicio de tratamiento', re: new RegExp('\\b(?:demora (?:terapeutica )?(?:de |mayor de |superior a )?|' + NUM + '\\s*(?:anos|meses) (?:entre|desde) (?:el )?(?:debut|inicio de sintomas|primeros sintomas|sintomas) (?:y|hasta) (?:el )?(?:inicio|tratamiento))' + NUM + '?\\s*(anos|meses)?'),
      value: fn((m, doc, o, s) => { const n = toNumber(m[1] ?? m[2]), u = m[3] || (/mes/.test(m[0]) ? 'meses' : 'anos'); if (n === null) return rev('Demora mencionada sin cifra'); const years = /mes/.test(u) ? n / 12 : n; return ok(years > 2 ? 'yes' : 'no', `Demora ${n} ${u}`); })},
    {id: 'delay_treatment_over_2y.2', ignoreNegation: true, description: 'Demora mencionada sin cifra', re: /\b(?:demora terapeutica|retraso (?:en el )?(?:inicio del )?tratamiento)\b/, reviewOnly: true}],
  relapses_mri: [],
  functional_decline: [
    {id: 'functional_decline.1', ignoreNegation: true, description: 'EDSS: cambio entre dos valores', re: new RegExp('\\bedss\\D{0,12}' + EDSS + '\\D{1,25}?(?:a|->|hasta)\\s*(?:edss\\s*)?' + EDSS),
      value: fn((m, doc, o, s) => { const a = toNumber(m[1]), b = toNumber(m[2]); if (a === null || b === null || a > 10 || b > 10) return rev('Valores de EDSS no plausibles'); const per = periodOf(doc, m, o, s); const d = b - a;
        const val = d >= 1 ? 'yes' : 'no'; return per === 'in' ? ok(val, `EDSS ${a} → ${b} (${d >= 0 ? '+' : ''}${d.toFixed(1)}) en el último año`) : rev(`EDSS ${a} → ${b}: periodo no especificado o fuera del último año`, per === 'out' ? null : val); })},
    {id: 'functional_decline.2', ignoreNegation: true, description: 'EDSS estable', re: /\b(?:edss estable|sin (?:cambios|progresion|aumento) (?:en |de |del )?(?:la )?edss|edss sin cambios)\b/,
      value: fn((m, doc, o, s) => periodOf(doc, m, o, s) === 'in' ? ok('no', 'EDSS estable en el último año') : rev('EDSS estable: periodo no especificado', 'no'))},
    {id: 'functional_decline.3', description: 'Deterioro funcional / aumento de EDSS', whenNegated: 'no', re: /\b(?:deterioro funcional|aumento (?:de(?:l)? )?edss|progresion (?:de(?:l)? )?edss|empeoramiento funcional|empeoramiento de(?:l)? edss)\b/,
      value: fn((m, doc, o, s) => periodOf(doc, m, o, s) === 'in' ? ok('yes', 'Deterioro funcional en el último año') : rev('Deterioro funcional: el modelo exige aumento ≥1 punto de EDSS en el último año; verificar', 'yes'))}],
  cognitive_decline: [
    {id: 'cognitive_decline.1', description: 'Deterioro/empeoramiento cognitivo', whenNegated: 'no', re: /\b(?:deterioro cognitivo|empeoramiento cognitivo|declive cognitivo|alteracion cognitiva|quejas cognitivas|alteraciones? de memoria)\b/,
      value: fn((m, doc, o, s) => /empeoramiento|progresi|ultimo ano|12 meses/.test(s) && periodOf(doc, m, o, s) !== 'out' ? ok('yes', 'Empeoramiento cognitivo') : rev('Deterioro cognitivo mencionado: el modelo puntúa el empeoramiento en el último año; verificar', 'yes'))}],
  neuro_psych_comorbidity: [{id: 'neuro_psych_comorbidity.1', description: 'Comorbilidad neurológica o psiquiátrica', whenNegated: 'review', whenResolved: 'review',
    re: /\b(?:depresion|trastorno depresivo|sindrome depresivo|ansiedad|trastorno de ansiedad|epilepsia|crisis epilepticas?|trastorno psicotico|psicosis|esquizofrenia|trastorno bipolar)\b/, value: 'yes'}],
  non_neuro_comorbidity: [{id: 'non_neuro_comorbidity.1', description: 'Comorbilidad no neurológica/no psiquiátrica', whenNegated: 'review', whenResolved: 'review',
    re: /\b(?:hta|hipertension arterial|diabetes(?: mellitus)?|dm ?[12]|dislipemia|dislipidemia|hipercolesterolemia|cardiopatia|insuficiencia cardiaca|fibrilacion auricular|epoc|asma|enfermedad renal cronica|\berc\b|hipotiroidismo|hipertiroidismo|enfermedad inflamatoria intestinal|crohn|colitis ulcerosa|artritis reumatoide|psoriasis|lupus|enfermedad celiaca|osteoporosis|obesidad|reflujo gastroesofagico|\berge\b|hepatopatia|cirrosis)\b/, value: 'yes'}],
  active_oncohematologic: [
    {id: 'active_oncohematologic.1', description: 'Proceso oncohematológico activo', whenNegated: 'no', re: /\b(?:oncohematologica activa|cancer activo|neoplasia activa|tumor activo|linfoma en tratamiento|leucemia en tratamiento|mieloma en tratamiento|en tratamiento (?:con )?quimioterapia|en quimioterapia)\b/, value: 'yes'},
    {id: 'active_oncohematologic.2', description: 'Proceso oncológico sin precisar actividad', ignoreNegation: true, re: /\b(?:cancer|neoplasia|linfoma|leucemia|mieloma|tumor maligno|carcinoma)\b/, reviewOnly: true}],
  multimorbidity: [{id: 'multimorbidity.1', description: 'Pluripatología / multimorbilidad', whenNegated: 'no', re: /\b(?:pluripatologia|pluripatologico|multimorbilidad|(?:2|dos) o mas comorbilidades|multiples comorbilidades)\b/, value: 'yes'}],
  disease_evolution: [],
  immune_footprint_prior: [{id: 'immune_footprint_prior.1', description: 'Trasplante de progenitores hematopoyéticos', ignoreTemporal: true, whenNegated: 'no', re: /\b(?:trasplante de progenitores hematopoyeticos|\btph\b|autotrasplante|trasplante autologo de medula)\b/, value: 'yes'}],
  current_immunosuppressants: [{id: 'current_immunosuppressants.1', description: 'Inmunosupresor sin especificar fármaco', re: /\b(?:inmunosupresor(?:es)?|inmunosupresion)\b/, reviewOnly: true}],
  adverse_events: [
    {id: 'adverse_events.1', description: 'Efectos adversos graves', whenNegated: 'review', re: /\befectos? adversos? graves?\b/, value: '3'},
    {id: 'adverse_events.2', description: 'Efectos adversos leves o moderados', whenNegated: 'review', re: /\befectos? adversos? (?:leves?|moderados?)\b/, value: '1'},
    {id: 'adverse_events.3', ignoreNegation: true, description: 'Sin efectos adversos / buena tolerancia', re: /\b(?:sin efectos? adversos?(?! (?:graves?|leves?|moderados?))|ningun efecto adverso|no (?:refiere|presenta) efectos? adversos?(?! (?:graves?|leves?|moderados?))|buena tolerancia|bien tolerad[oa])\b/, value: '0'},
    {id: 'adverse_events.4', description: 'Efectos adversos sin intensidad', ignoreNegation: true, re: /\befectos? adversos?\b(?! (?:graves?|leves?|moderados?))(?<!sin efectos? adversos?)/, reviewOnly: true}],
  non_adherence: [
    {id: 'non_adherence.1', description: 'Expresión de adherencia subóptima', whenNegated: 'no', re: /\b(?:(?:mala|baja|escasa|irregular|deficiente|subóptima|suboptima|pobre) adherencia|adherencia (?:subóptima|suboptima|insuficiente|baja|mala)|no adherente|falta de adherencia|incumplimiento(?: terapeutico)?|no cumplidor|olvidos (?:frecuentes|habituales)|abandono (?:del|de su) tratamiento)\b/, value: 'yes'},
    {id: 'non_adherence.2', description: 'Adherencia adecuada documentada', whenNegated: 'review', re: /\b(?:(?:buena|correcta|adecuada|optima) adherencia|adherencia (?:buena|correcta|adecuada|optima)|adherente al tratamiento|buen cumplimiento)\b/, value: 'no'}],
  polypharmacy: [
    {id: 'polypharmacy.1', ignoreNegation: true, description: 'Recuento declarado de medicamentos', re: new RegExp('\\b(?:(mas de)\\s+)?' + NUM + '\\s+(?:medicamentos|farmacos|medicaciones|principios activos)(?: cronic[oa]s)?\\b'),
      value: (m) => { const n = toNumber(m[2]); if (m[1]) return n >= 5 ? ok('yes', `Más de ${n} medicamentos`) : rev(`«${m[0]}»: no permite decidir >5`); return rev(`${n} medicamentos declarados: el modelo cuenta medicamentos crónicos (>5); verificar crónicos y duplicidades`, n > 5 ? 'yes' : 'no'); }},
    {id: 'polypharmacy.2', description: 'Término de polimedicación', whenNegated: 'review', re: /\b(?:polimedicad[oa]|polimedicacion|polifarmacia)\b/, value: rev('Polimedicación mencionada: el modelo exige >5 medicamentos crónicos; verificar', 'yes')}],
  high_risk_meds: [{id: 'high_risk_meds.1', description: 'Mención genérica de alto riesgo (ISMP)', whenNegated: 'review', re: /\b(?:medicamentos? de alto riesgo|lista ismp|alto riesgo ismp|ismp)\b/, value: rev('Mención de alto riesgo/ISMP sin fármaco concreto: verificar el medicamento', 'yes')}],
  treatment_changes: [
    {id: 'treatment_changes.1', ignoreNegation: true, ignoreTemporal: true, description: 'Cambio por ineficacia o seguridad',
      re: /\b(?:cambio|switch|se cambia|se cambio|se sustituye|se sustituyo|escalada|se suspende|se suspendio|se retira|se retiro)\b[^.;]{0,80}?\b(?:por|debido a|ante|motivo)\b[^.;]{0,25}?\b(?:ineficacia|fracaso|actividad(?: de la enfermedad)?|brotes?|progresion|seguridad|toxicidad|efectos adversos graves|leucopenia|hepatotoxicidad|lmp|anticuerpos jcv|embarazo)\b/, value: fn((m, doc, o, s) => { const p = periodOf(doc, m, o, s); return p === 'in' ? ok('3', 'Cambio por ineficacia o seguridad en el último año') : p === 'out' ? undefined : rev('Cambio por ineficacia/seguridad: fecha no determinable en el último año', '3'); })},
    {id: 'treatment_changes.2', ignoreNegation: true, ignoreTemporal: true, description: 'Cambio por preferencia o tolerancia',
      re: /\b(?:cambio|switch|se cambia|se cambio|se sustituye|se sustituyo)\b[^.;]{0,80}?\b(?:por|debido a|ante|motivo)\b[^.;]{0,25}?\b(?:preferencia|tolerancia|comodidad|intolerancia|efectos adversos leves|posologia|via de administracion)\b/, value: fn((m, doc, o, s) => { const p = periodOf(doc, m, o, s); return p === 'in' ? ok('1', 'Cambio por preferencia o tolerancia en el último año') : p === 'out' ? undefined : rev('Cambio por preferencia/tolerancia: fecha no determinable en el último año', '1'); })},
    {id: 'treatment_changes.3', ignoreNegation: true, ignoreTemporal: true, description: 'Sin cambios del tratamiento modificador', re: /\bsin cambios (?:en |de |del )?(?:el |la )?(?:tratamiento|medicacion|terapia)(?: modificador(?:a)?(?: de la enfermedad)?)?\b/,
      value: fn((m, doc, o, s) => periodOf(doc, m, o, s) === 'in' ? ok('0', 'Sin cambios en el último año') : rev('Sin cambios: periodo no especificado', '0'))}],
  smoking: [
    {id: 'smoking.1', ignoreNegation: true, description: 'No fumador o exfumador', re: /\b(?:ex-?\s?fumador(?:a)?|extabaquismo|ex tabaquismo|dejo de fumar|no fumador(?:a)?|nunca (?:ha )?fumad[oa]|nunca fumador(?:a)?|niega (?:habito )?tabaquic\w*|niega tabaquismo|no fuma)\b/, value: 'no'},
    {id: 'smoking.2', ignoreNegation: true, description: 'Exposición pasiva o vapeo: no es fumador activo', re: /\b(?:fumador(?:a)? pasiv[oa]|tabaquismo pasivo|vapea|cigarrillo electronico|vapeador)\b/, reviewOnly: true},
    {id: 'smoking.3', description: 'Fumador activo', whenNegated: 'no', re: /\b(?:fumador(?:a)? activ[oa]|tabaquismo activo|(?<!ex)(?<!ex-)(?<!ex )\bfumador(?:a)?\b|\bfuma\b|\bfumando\b|cigarrillos? (?:al|por) dia|cig\/dia|habito tabaquico)\b/, value: 'yes'}],
  socioeconomic: [
    {id: 'socioeconomic.1', description: 'Situación social desfavorable', whenNegated: 'review', re: /\b(?:aislamiento social|sin apoyo (?:familiar|social)|ausencia de apoyo (?:familiar|social)|inestabilidad financiera|dificultades economicas|sinhogarismo|sin hogar|dependencia funcional|riesgo de exclusion|desemplead[oa]|\ben paro\b|precariedad)\b/, value: 'yes'},
    {id: 'socioeconomic.2', ignoreNegation: true, description: 'Indicador indirecto: verificar situación socioeconómica', re: /\b(?:vive sol[oa]|trabajador(?:a)? social|trabajo social|cuidador principal|escaso apoyo)\b/, reviewOnly: true}],
  training_barrier: [
    {id: 'training_barrier.1', description: 'Barrera de formación o idioma', whenNegated: 'review', re: /\b(?:barrera idiomatica|baja alfabetizacion|analfabet\w*|dificultad(?:es)? para asimilar (?:las )?pautas|no habla (?:espanol|castellano)|desconocimiento del idioma)\b/, value: 'yes'},
    {id: 'training_barrier.2', ignoreNegation: true, description: 'Indicador indirecto: verificar formación', re: /\b(?:estudios primarios|sin estudios|nivel educativo bajo|dificultad(?:es)? de comprension)\b/, reviewOnly: true}]
};

// Clasificación de automatización. «manual»/«not-evaluable» nunca son verdes ni confirmables en bloque.
const MANUAL = new Set(['non_adherence', 'socioeconomic', 'training_barrier', 'high_risk_meds', 'non_neuro_comorbidity', 'neuro_psych_comorbidity']);
const DERIVABLE = new Set(['age_under_16', 'age_over_65', 'onset_under_20', 'onset_over_40', 'diagnosis_over_20y', 'delay_treatment_over_2y', 'relapses_mri', 'disease_evolution', 'multimorbidity', 'immune_footprint_prior', 'current_immunosuppressants', 'treatment_changes', 'polypharmacy']);
// [categoría de entrevista, pregunta, motivo]; la adherencia y la formación no tienen instrumento nombrado en el modelo.
const IV = {
  pregnancy: ['clinical', '¿Está embarazada, en lactancia o desea gestación inminente (próximo año)?', 'Criterio automático de prioridad 1.'],
  age_under_16: ['other', 'Confirme la edad actual.', 'Excluyentes: menor de 16 / mayor de 65.'], age_over_65: ['other', 'Confirme la edad actual.', 'Excluyentes: menor de 16 / mayor de 65.'],
  onset_under_20: ['other', '¿A qué edad comenzaron los síntomas (debut)?', 'Excluyentes: debut <20 / >40; el diagnóstico no equivale al debut.'], onset_over_40: ['other', '¿A qué edad comenzaron los síntomas (debut)?', 'Excluyentes: debut <20 / >40.'],
  male: ['other', 'Confirme el sexo registrado.', 'Variable demográfica.'], non_caucasian: ['other', 'Confirme la etnia según el registro; no se infiere del país de origen.', 'No inferir la etnia del lugar de nacimiento.'],
  progressive_ms: ['clinical', 'Confirme el fenotipo (remitente-recurrente, secundaria o primaria progresiva).', 'Fenotipo según neurología.'],
  diagnosis_over_20y: ['clinical', 'Confirme el año del diagnóstico.', 'Tiempo desde el diagnóstico.'], delay_treatment_over_2y: ['clinical', '¿Cuánto tiempo pasó entre los primeros síntomas y el inicio del tratamiento?', 'Demora terapéutica >2 años.'],
  relapses_mri: ['clinical', '¿Cuántos brotes y/o lesiones nuevas en RM hubo en el último año?', 'Actividad del último año.'], functional_decline: ['clinical', 'Compare el EDSS actual con el de hace un año.', 'Aumento ≥1 punto.'],
  cognitive_decline: ['function', '¿Ha notado empeoramiento cognitivo en el último año?', 'Empeoramiento cognitivo en la historia en el último año.'],
  neuro_psych_comorbidity: ['clinical', '¿Tiene ansiedad, depresión, epilepsia o trastorno psicótico?', 'Presencia actual.'], non_neuro_comorbidity: ['clinical', '¿Qué otras enfermedades crónicas tiene?', 'Cardiovasculares, digestivas, pulmonares, autoinmunes, endocrinas u otras.'],
  active_oncohematologic: ['clinical', '¿Tiene o ha tenido un proceso oncohematológico activo?', 'Solo el proceso activo puntúa.'], multimorbidity: ['clinical', 'Cuente las comorbilidades (≥2).', 'Pluripatología.'],
  disease_evolution: ['function', '¿Ha empeorado el control de esfínteres, la espasticidad o la fatiga?', 'Tres situaciones evaluadas por separado.'],
  immune_footprint_prior: ['clinical', '¿Ha recibido antes cladribina, alemtuzumab, trasplante de progenitores o anti-CD20?', 'Huella inmunológica previa.'], current_immunosuppressants: ['clinical', 'Confirme el tratamiento modificador actual.', 'Lista de fármacos del modelo.'],
  adverse_events: ['clinical', '¿Tiene efectos adversos? ¿Interfieren en su vida diaria o requirieron intervención?', 'Leves/moderados/graves según el modelo.'],
  non_adherence: ['adherence', 'Valore la adherencia al tratamiento con el método de su servicio [PENDIENTE: el modelo no nombra instrumento].', 'Sospecha de adherencia subóptima.'],
  polypharmacy: ['clinical', 'Cuente los medicamentos crónicos (>5).', 'Medicamentos, no principios activos.'], high_risk_meds: ['clinical', 'Revise si algún medicamento figura en la lista ISMP de alto riesgo [PENDIENTE: lista no incorporada].', 'Lista ISMP vigente.'],
  treatment_changes: ['clinical', '¿Se cambió el tratamiento modificador en el último año y por qué motivo?', 'Motivo del cambio.'],
  smoking: ['other', '¿Fuma actualmente?', 'Fumador activo.'], socioeconomic: ['socialSupport', '¿Tiene dificultades sociales o económicas, o falta de apoyo?', 'Juicio profesional/trabajo social.'], training_barrier: ['healthLiteracy', '¿Tiene dificultades con el idioma, la lectura o para entender las pautas?', 'Sin instrumento nombrado en el modelo [PENDIENTE].']
};
const WINDOW = {relapses_mri: 12, functional_decline: 12, cognitive_decline: 12, treatment_changes: 12};

export const variables = MODEL.variables.map(v => ({
  id: v.id, label: v.label, dimension: v.dimension, kind: v.type === 'select' ? 'select' : 'boolean',
  resolution: MANUAL.has(v.id) ? 'manual' : DERIVABLE.has(v.id) ? 'derivable' : 'extractable',
  interview: {category: IV[v.id][0], question: IV[v.id][1], why: IV[v.id][2]}, windowMonths: WINDOW[v.id], rules: RULES[v.id] || []
}));

// ---- Brotes y nuevas lesiones en RM (último año) → 0/1/2/3 ------------------------------------------------------------
function relapseProposals(doc, api, opts) {
  const t = doc.t, found = [];
  const add = (m, kind, n, zero) => {
    const c = coreContextOf(doc, m.index, m.index + m[0].length, {referenceDate: opts.referenceDate});
    if (c.family || c.uncertain || c.noInfo) return;
    const s = sentenceText(doc, m.index);
    found.push({m, kind, n, period: periodOf(doc, m, opts, s), zero});
  };
  for (const m of t.matchAll(new RegExp('\\b' + NUM + '\\s+(?:nuevos?\\s+)?(?:brotes?|recaidas?)\\b', 'g'))) add(m, 'brotes', toNumber(m[1]));
  for (const m of t.matchAll(new RegExp('\\b' + NUM + '\\s+(?:nuevas?\\s+)?lesion(?:es)?(?:\\s+nuevas?)?\\b(?:[^.;]{0,25}(?:rm|resonancia|t2|gadolinio|captante))?', 'g'))) add(m, 'lesiones', toNumber(m[1]));
  for (const m of t.matchAll(/\b(?:sin|ningun|ninguna|no (?:ha )?(?:presentado|tenido|referido))\s+(?:nuevos?\s+|nuevas?\s+)?(brotes?|recaidas?|lesiones?(?: nuevas?)?)/g)) add(m, /lesion/.test(m[1]) ? 'lesiones' : 'brotes', 0, true);
  for (const m of t.matchAll(/\b(?:neda|sin (?:actividad|evidencia de actividad) (?:clinica|radiologica|de (?:la )?enfermedad))\b/g)) add(m, 'neda', 0, true);
  if (!found.length) return [];
  const ev = x => evidenceOf(doc, x.m.index, x.m.index + x.m[0].length, null);
  const sup = found.map(x => ({text: ev(x).text, rule: `${x.n} ${x.kind} · periodo: ${{in: 'último año', out: 'fuera del último año', unknown: 'no especificado'}[x.period]}`}));
  const valid = found.filter(x => x.period === 'in');
  const mk = (value, review, reason, x) => api.derived('relapses_mri', {rule: 'relapses_mri.recuento', value, review, reason, derived: false, evidence: ev(x), supporting: sup});
  if (!valid.length) { const x = found.find(f => f.period !== 'out'); return x ? [mk(String(Math.min(x.n, 3)), true, 'Brotes/lesiones: periodo no especificado; el modelo evalúa el último año.', x)] : []; }
  const top = valid.reduce((a, b) => (b.n > a.n ? b : a));
  const kinds = new Set(valid.map(x => x.kind === 'neda' ? 'brotes' : x.kind));
  // El modelo cuenta «brotes y/o nuevas lesiones»: si brotes y lesiones difieren, no se decide cómo combinarlos.
  const distinct = new Set(valid.filter(x => x.kind !== 'neda').map(x => x.n));
  if (kinds.size > 1 && distinct.size > 1) return [mk(String(Math.min(top.n, 3)), true, `Brotes y lesiones con cifras distintas (${[...distinct].join(' / ')}): el modelo no precisa cómo combinarlos; se muestra el mayor.`, top)];
  if (top.kind === 'neda' || (top.zero && !valid.some(x => x.n > 0))) { const onlyOne = !kinds.has('brotes') || !kinds.has('lesiones'); return [mk('0', onlyOne && top.kind !== 'neda', onlyOne && top.kind !== 'neda' ? `Sin ${top.kind} en el último año; no consta el otro componente (brotes y/o lesiones en RM): confirmar.` : 'Sin actividad clínica ni radiológica en el último año.', top)]; }
  return [mk(String(Math.min(top.n, 3)), false, `${top.n} ${top.kind} en el último año.`, top)];
}

// ---- Indicadores de evolución (esfínteres, espasticidad, fatiga) → 0..3 -----------------------------------------------
const EVOL = {esfinteres: /\b(?:esfinter(?:es)?|incontinencia|urgencia miccional|vejiga neurogena|control vesical)\b/, espasticidad: /\bespasticidad\b/, fatiga: /\bfatiga\b/};
const WORSE = /(?:empeor|aument|agrav|progres|mayor|incremento)/;
function evolutionProposals(doc, api, opts) {
  const pos = [], neg = [];
  for (const [k, re] of Object.entries(EVOL)) for (const m of doc.t.matchAll(new RegExp(re.source, 'g'))) {
    const c = coreContextOf(doc, m.index, m.index + m[0].length, {referenceDate: opts.referenceDate});
    if (c.family || c.uncertain || c.noInfo) continue; const s = sentenceText(doc, m.index);
    if (c.negated && WORSE.test(s)) neg.push({k, m}); else if (!c.negated && WORSE.test(s) && !/sin (?:empeoramiento|cambios)/.test(s)) pos.push({k, m}); else if (/(?:estable|sin cambios)/.test(s)) neg.push({k, m});
  }
  const uniq = arr => [...new Map(arr.map(x => [x.k, x])).values()];
  const P = uniq(pos), N = uniq(neg).filter(x => !P.some(p => p.k === x.k));
  if (!P.length && !N.length) return [];
  const first = P[0] || N[0], ev = evidenceOf(doc, first.m.index, first.m.index + first.m[0].length, null);
  const sup = [...P.map(x => ({text: x.k, rule: 'empeoramiento documentado'})), ...N.map(x => ({text: x.k, rule: 'sin empeoramiento documentado'}))];
  const complete = P.length + N.length === 3;
  return [api.derived('disease_evolution', {rule: 'disease_evolution.recuento', value: String(P.length), review: !complete, derived: false, evidence: ev, supporting: sup,
    reason: complete ? `${P.length} de 3 situaciones con empeoramiento.` : `Documentadas ${P.length + N.length} de 3 situaciones (${P.length} con empeoramiento): el valor es un mínimo; completar las situaciones no mencionadas.`})];
}

// ---- Multimorbilidad derivada: ≥2 comorbilidades afirmadas distintas ---------------------------------------------------
function multimorbidityProposals(doc, api, opts) {
  const seen = new Map();
  for (const id of ['neuro_psych_comorbidity', 'non_neuro_comorbidity']) for (const m of doc.t.matchAll(new RegExp(RULES[id][0].re.source, 'g'))) {
    const c = coreContextOf(doc, m.index, m.index + m[0].length, {referenceDate: opts.referenceDate});
    if (!c.family && !c.negated && !c.uncertain && !c.noInfo && !c.resolved && !c.noInfo) seen.set(m[0].replace(/\s+/g, ' ').replace(/^dm ?\d?$|^diabetes.*/, 'diabetes'), m);
  }
  if (seen.size < 2) return [];
  const list = [...seen.entries()]; const ev = evidenceOf(doc, list[0][1].index, list[0][1].index + list[0][1][0].length, null);
  return [api.derived('multimorbidity', {rule: 'multimorbidity.recuento', value: 'yes', review: false, evidence: ev, reason: `${seen.size} comorbilidades distintas afirmadas: ${list.map(x => x[0]).join(', ')} (derivado).`, supporting: list.map(x => ({text: x[0], rule: 'comorbilidad'}))})];
}

const S1P = new Set(['fingolimod', 'siponimod', 'ozanimod', 'ponesimod']);
const ANTI_CD20 = new Set(['ocrelizumab', 'ofatumumab', 'ublituximab', 'rituximab']);
const HIGH_IMPACT = new Set(['teriflunomida', 'cladribina', 'natalizumab', 'alemtuzumab', ...S1P, ...ANTI_CD20]);
const FOOTPRINT = new Set(['cladribina', 'alemtuzumab', ...ANTI_CD20]);
const EM_LOW = new Set(['interferon beta', 'glatiramero', 'dimetilfumarato']);
const ISMP_SUBSET = /(anticoagul|antivitamina|ACOD|heparina|insulina|opioid|metotrexato|antiarritmico|glucosido)/i;

export const adapter = {
  id: 'cmo-em', name: 'CMO-EM Pro', version: ADAPTER_VERSION,
  vocabulary: ['embarazada', 'esclerosis', 'progresiva', 'deterioro', 'cognitivo', 'depresion', 'ansiedad', 'epilepsia', 'fumador', 'exfumador', 'tabaquismo', 'adherencia', 'polimedicado', 'pluripatologia', 'evolucion', 'diagnostico', 'tratamiento', 'espasticidad', 'incontinencia', 'ocrelizumab', 'natalizumab', 'fingolimod'],
  variables,
  derive({doc, opts}, api) { return [...relapseProposals(doc, api, opts), ...evolutionProposals(doc, api, opts), ...multimorbidityProposals(doc, api, opts)]; },
  fromMeds(meds, api, opts) {
    const out = [], ev = e => evidenceOf(api.doc, e.start, e.end, null);
    const active = meds.entries.filter(e => e.status === 'active'), prior = meds.entries.filter(e => e.status === 'previous' || e.status === 'suspended');
    const names = e => (e.principles || []).join(' + ');
    for (const e of prior) if ((e.principles || []).some(p => FOOTPRINT.has(p))) out.push(api.derived('immune_footprint_prior', {rule: 'immune_footprint_prior.farmaco-previo', value: 'yes', evidence: ev(e), reason: `${e.product}: tratamiento previo/suspendido con fármaco de huella inmunológica del modelo.`, derived: false}));
    const hi = active.filter(e => (e.principles || []).some(p => HIGH_IMPACT.has(p)));
    for (const e of hi) out.push(api.derived('current_immunosuppressants', {rule: 'current_immunosuppressants.farmaco-activo', value: 'yes', evidence: ev(e), reason: `${e.product}: tratamiento modificador actual incluido en la lista de la ayuda del modelo (teriflunomida, cladribina, moduladores S1P, natalizumab, alemtuzumab, anti-CD20).`, derived: false}));
    if (!hi.length) for (const e of active.filter(e => (e.principles || []).some(p => EM_LOW.has(p)))) out.push(api.derived('current_immunosuppressants', {rule: 'current_immunosuppressants.otro-modificador', value: 'no', review: true, evidence: ev(e), reason: `${e.product}: tratamiento modificador actual no incluido en la lista del modelo; no se descarta otro inmunosupresor no mencionado: confirmar.`}));
    const chronic = active.filter(e => e.regimen !== 'prn');
    const meds6 = new Set(chronic.map(e => (e.principles || []).slice().sort().join('+')));
    if (meds6.size > 5 && chronic.length) out.push(api.derived('polypharmacy', {rule: 'polypharmacy.lista', value: 'yes', evidence: ev(chronic[0]), reason: `${meds6.size} medicamentos crónicos distintos con estado activo (>5), contados como medicamentos (una asociación = 1).`, supporting: chronic.slice(0, 12).map(e => ({text: e.product, rule: 'medicamento crónico'}))}));
    for (const e of active.filter(e => ISMP_SUBSET.test(e.class || ''))) out.push(api.derived('high_risk_meds', {rule: 'high_risk_meds.clase', value: 'yes', review: true, evidence: ev(e), reason: `${e.product} (${e.class}): posible medicamento de alto riesgo; la lista ISMP vigente no está incorporada [PENDIENTE: verificación].`}));
    void opts; void names; return out;
  },
  uncertainty: null
};

/** Incertidumbre con el motor ORIGINAL calculatePriority(). Con muchas pendientes devuelve reliable:false. */
export function withCase() {
  const domain = Object.fromEntries(MODEL.variables.map(v => [v.id, v.type === 'select' ? v.options.map(o => String(o.value)) : ['yes', 'no']]));
  const toState = values => { const s = {}; for (const v of MODEL.variables) { const a = values[v.id]; if (v.type === 'checkbox') { if (a === 'yes') s[v.id] = true; } else if (a !== undefined) s[v.id] = a; } return s; };
  return {...adapter, uncertainty: {domain, levelOrder: ['3', '2', '1'],
    constraints: values => !(values.age_under_16 === 'yes' && values.age_over_65 === 'yes') && !(values.onset_under_20 === 'yes' && values.onset_over_40 === 'yes'),
    evaluate: values => { const r = calculatePriority(toState(values)); return {score: r.total, level: r.priority}; }}};
}
