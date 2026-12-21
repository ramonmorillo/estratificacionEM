// Banco sintético de 34 casos (TOTALMENTE FICTICIOS; ningún dato procede de historias reales) con referencia manual.
// 'dev' (12) se usó para ajustar el adaptador; 'eval' (22) se redactó antes de ejecutar el adaptador sobre ellos.
// Codificación como en el formulario: 'yes'/'no' (casillas) o valor de opción (selects); 'review' = debe quedar para revisión
// (dudoso, derivado, de juicio profesional o solo familiar); ausente = sin información en el texto. La referencia se fijó
// por criterio clínico y por las definiciones de model.js, no por la salida del extractor. No es validación clínica externa.
const c = (set, id, title, text, gold) => ({id, set, title, text, gold});
const P = (age, sex) => ({age_under_16: age < 16 ? 'yes' : 'no', age_over_65: age > 65 ? 'yes' : 'no', ...(sex ? {male: sex === 'M' ? 'yes' : 'no'} : {})});
export const REFERENCE_DATE = '2026-12-21'; // fecha fija de la evaluación (nunca el reloj)
export const GOLD = [
  c('dev', 'D01', 'Negación con enumeración y adversativa', 'Mujer de 40 años. No presenta depresión ni ansiedad, aunque sí epilepsia.', {...P(40, 'F'), neuro_psych_comorbidity: 'yes'}),
  c('dev', 'D02', 'No fumador', 'Varón de 50 años. No fumador.', {...P(50, 'M'), smoking: 'no'}),
  c('dev', 'D03', 'Exfumadora', 'Mujer de 47 años, exfumadora desde hace 5 años.', {...P(47, 'F'), smoking: 'no'}),
  c('dev', 'D04', '«15 años de evolución» no es la edad', 'Mujer de 38 años con 15 años de evolución.', {...P(38, 'F'), diagnosis_over_20y: 'review'}),
  c('dev', 'D05', 'Fenotipo progresivo', 'Varón de 70 años con EMSP.', {...P(70, 'M'), progressive_ms: 'yes'}),
  c('dev', 'D06', 'Menor de 16 años y EMRR', 'Varón de 15 años con EMRR.', {...P(15, 'M'), progressive_ms: 'no'}),
  c('dev', 'D07', 'Solo antecedentes familiares', 'Mujer de 30 años. Antecedentes familiares: madre con esclerosis múltiple primaria progresiva y padre con depresión.', {...P(30, 'F'), progressive_ms: 'review', neuro_psych_comorbidity: 'review'}),
  c('dev', 'D08', 'Brotes en el último año', 'Mujer de 33 años. 2 brotes en el último año.', {...P(33, 'F'), relapses_mri: '2'}),
  c('dev', 'D09', 'Brotes antiguos (fuera de la ventana)', 'Varón de 41 años. 3 brotes hace 5 años.', P(41, 'M')),
  c('dev', 'D10', 'Aumento de EDSS en el último año', 'Mujer de 52 años. EDSS 3.0 a 4.0 en el último año.', {...P(52, 'F'), functional_decline: 'yes'}),
  c('dev', 'D11', 'Cambio de tratamiento por ineficacia', 'Mujer de 36 años. Cambio de tratamiento por ineficacia hace 4 meses.', {...P(36, 'F'), treatment_changes: '3'}),
  c('dev', 'D12', 'Efectos adversos graves negados', 'Varón de 44 años. Sin efectos adversos graves.', {...P(44, 'M'), adverse_events: 'review'}),

  c('eval', 'E01', 'Informe completo', 'Mujer de 62 años con EMSP, diagnosticada en 2002. Debut a los 25 años. 1 brote en el último año. EDSS 5.0 a 6.0 en el último año. Deterioro cognitivo con empeoramiento. Depresión y epilepsia. HTA y diabetes. En tratamiento con siponimod. Previamente tratada con rituximab, suspendido. Efectos adversos moderados. Mala adherencia. Toma 7 medicamentos crónicos. Fumadora activa. Aislamiento social.',
    {...P(62, 'F'), progressive_ms: 'yes', diagnosis_over_20y: 'yes', onset_under_20: 'no', onset_over_40: 'no', relapses_mri: '1', functional_decline: 'yes', cognitive_decline: 'yes', neuro_psych_comorbidity: 'yes', non_neuro_comorbidity: 'yes', multimorbidity: 'yes', current_immunosuppressants: 'yes', immune_footprint_prior: 'yes', adverse_events: '1', non_adherence: 'yes', polypharmacy: 'yes', smoking: 'yes', socioeconomic: 'yes'}),
  c('eval', 'E02', 'Informe mínimo', 'Varón, 30 años.', P(30, 'M')),
  c('eval', 'E03', 'Embarazo', 'Embarazada de 14 semanas. Mujer de 29 años.', {...P(29, 'F'), pregnancy: 'yes'}),
  c('eval', 'E04', 'Deseo gestacional sin plazo', 'Mujer de 31 años con deseo gestacional.', {...P(31, 'F'), pregnancy: 'review'}),
  c('eval', 'E05', 'Deseo gestacional inminente', 'Mujer de 28 años. Deseo gestacional en el próximo año.', {...P(28, 'F'), pregnancy: 'yes'}),
  c('eval', 'E06', 'Prueba de embarazo negativa', 'Mujer de 35 años. Test de embarazo negativo.', {...P(35, 'F'), pregnancy: 'no'}),
  c('eval', 'E07', 'Edad de debut', 'Varón de 45 años. Debut a los 18 años.', {...P(45, 'M'), onset_under_20: 'yes', onset_over_40: 'no'}),
  c('eval', 'E08', 'Edad al diagnóstico no es edad de debut', 'Mujer de 50 años. Diagnosticada a los 45 años.', {...P(50, 'F'), onset_under_20: 'review'}),
  c('eval', 'E09', 'Etnia explícita', 'Varón de 33 años, etnia no caucásica.', {...P(33, 'M'), non_caucasian: 'yes'}),
  c('eval', 'E10', 'Origen geográfico no equivale a etnia', 'Mujer de 40 años, natural de Marruecos.', {...P(40, 'F'), non_caucasian: 'review'}),
  c('eval', 'E11', 'Cáncer activo descartado', 'Varón de 58 años. Cáncer activo descartado.', {...P(58, 'M'), active_oncohematologic: 'no'}),
  c('eval', 'E12', 'Antecedente oncohematológico', 'Mujer de 66 años. Antecedente de linfoma hace 10 años.', {...P(66, 'F'), active_oncohematologic: 'review'}),
  c('eval', 'E13', 'Buena adherencia', 'Varón de 39 años. Buena adherencia.', {...P(39, 'M'), non_adherence: 'no'}),
  c('eval', 'E14', 'Polimedicación por recuento', 'Mujer de 70 años. Toma 8 medicamentos crónicos.', {...P(70, 'F'), polypharmacy: 'yes'}),
  c('eval', 'E15', 'Medicamentos de alto riesgo', 'Varón de 61 años. Insulina glargina y acenocumarol.', {...P(61, 'M'), high_risk_meds: 'yes'}),
  c('eval', 'E16', 'Modificador actual de baja potencia', 'Mujer de 44 años en tratamiento con interferón beta.', {...P(44, 'F'), current_immunosuppressants: 'no'}),
  c('eval', 'E17', 'Indicadores de evolución completos', 'Varón de 55 años. Empeoramiento de la espasticidad y de la fatiga. Sin empeoramiento del control de esfínteres.', {...P(55, 'M'), disease_evolution: '2'}),
  c('eval', 'E18', 'Indicadores de evolución parciales', 'Mujer de 49 años. Empeoramiento de la fatiga.', {...P(49, 'F'), disease_evolution: 'review'}),
  c('eval', 'E19', 'Informe largo con apartados', 'ANTECEDENTES FAMILIARES: madre con diabetes.\nANTECEDENTES PERSONALES: Varón de 68 años con EMRR. HTA, dislipemia y ansiedad.\nTRATAMIENTO: dimetilfumarato, enalapril, atorvastatina, lorazepam, omeprazol, metformina. Sin cambios en el tratamiento durante el último año.\nEVOLUCIÓN: sin brotes ni lesiones nuevas en el último año. Ex fumador. No refiere efectos adversos.',
    {...P(68, 'M'), progressive_ms: 'no', non_neuro_comorbidity: 'yes', neuro_psych_comorbidity: 'yes', multimorbidity: 'yes', current_immunosuppressants: 'no', treatment_changes: '0', relapses_mri: '0', smoking: 'no', adverse_events: '0', polypharmacy: 'yes'}),
  c('eval', 'E20', 'Contradicción tabáquica', 'Fumador activo. Más adelante refiere que no fuma desde hace años.', {smoking: 'review'}),
  c('eval', 'E21', 'Cambio por preferencia', 'Mujer de 32 años. Cambio de tratamiento por preferencia del paciente hace 2 meses.', {...P(32, 'F'), treatment_changes: '1'}),
  c('eval', 'E22', 'Sin deterioro cognitivo', 'Varón de 60 años. Sin deterioro cognitivo.', {...P(60, 'M'), cognitive_decline: 'no'})
];
