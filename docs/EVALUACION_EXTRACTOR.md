# Evaluación del CMO Clinical Extractor en CMO-EM Pro (diciembre de 2026)

> **Aviso.** Banco **sintético** redactado por el equipo de desarrollo (34 casos ficticios; ninguna historia real). Mide la mecánica del extractor, **no** su validez clínica. La validación clínica con casos reales desidentificados está **[PENDIENTE: protocolo y revisión por farmacéutico/neurólogo]**.

## Alcance y garantías
- Se añade `assets/extractor/adapter.js` (28 variables, declarativo) sobre el núcleo común DS 0.4.0 (`assets/cmo-ds/`).
- **No se modifica** `assets/js/model.js` (pesos, puntos de corte, criterio automático de embarazo) ni `assets/js/extraction-rules.js` (extractor v1.1.0, conservado como línea base). Ambos están protegidos por prueba (hash).
- Toda extracción es una **propuesta pendiente de validación profesional**. Solo los resultados verdes con evidencia explícita se pueden confirmar en bloque; derivados, manuales y no evaluables nunca son verdes.
- Local, sin red, sin almacenamiento persistente ni registro del texto; la fecha de referencia se pasa como parámetro (nunca `new Date()`).

## Cobertura por variable (resumen)
| Resolución | Variables |
|---|---|
| Extraíble | embarazo/lactancia/deseo gestacional, edad <16 y >65, debut <20 y >40, sexo, etnia no caucásica, fenotipo progresivo, demora diagnóstica, deterioro funcional (pares EDSS), deterioro cognitivo, neuro-psiquiátricas/no neurológicas, oncohematológica activa, eventos adversos, cambios de tratamiento (periodo 12 meses), tabaquismo |
| Derivable (máx. ámbar) | brotes/RM (0–3), evolución de la enfermedad, multimorbilidad, huella inmunológica previa, inmunosupresores actuales, polimedicación, diagnóstico >20 años por año de diagnóstico |
| Solo manual / entrevista | no adherencia, factores socioeconómicos, barrera formativa, medicamentos de alto riesgo (ISMP) |

## Resultados (`npm run eval:extractor`)
| Conjunto | Versión | Sensibilidad | VPP | F1 | FN | FP | Firmes correctas/esperadas | Firmes indebidas | Valor erróneo | Errores puntuación | Prioridad sobreestimada | ms/caso |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Dev (12) | extractor anterior v1.1.0 | 33,3 % (16/48) | 94,1 % | 49,2 | 32 | 1 | 10/44 | 4 | 3 | 7 | 0 | 0,26 |
| Dev (12) | CMO Clinical Extractor | 100,0 % (48/48) | 100,0 % | 100,0 | 0 | 0 | 43/44 | 0 | 0 | 0 | 0 | 4,85 |
| Eval (22) | extractor anterior v1.1.0 | 28,2 % (31/110) | 100,0 % | 44,0 | 79 | 0 | 25/104 | 2 | 4 | 5 | 2 | 0,05 |
| Eval (22) | CMO Clinical Extractor | 100,0 % (110/110) | 100,0 % | 100,0 | 0 | 0 | 87/104 | 0 | 0 | 0 | 0 | 1,17 |
| Total (34) | extractor anterior v1.1.0 | 29,7 % (47/158) | 97,9 % | 45,6 | 111 | 1 | 35/148 | 6 | 7 | 12 | 2 | 0,04 |
| Total (34) | CMO Clinical Extractor | 100,0 % (158/158) | 100,0 % | 100,0 | 0 | 0 | 130/148 | 0 | 0 | 0 | 0 | 0,84 |

Definiciones: la referencia codifica cada variable como valor, `review` (dudoso, derivado, solo familiar) o sin información. «Firme» = verde con valor; ámbar/rojo = revisión; gris = sin información. Los tiempos (ms/caso) incluyen la compilación inicial de expresiones en el primer caso y no son una medida de rendimiento.

## Lectura crítica (interpretación, no dato)
1. **El 100 % de sensibilidad/VPP no debe leerse como rendimiento esperado en práctica real.** La referencia del banco fue redactada por el mismo equipo que escribió el adaptador, con conocimiento de sus reglas; el conjunto *eval* se redactó antes de ejecutar el adaptador sobre él y no se corrigió la referencia tras la primera ejecución, pero no es ciego. El texto real tendrá abreviaturas, formatos y negaciones no previstos.
2. **Lo que sí es robusto:** 0 propuestas firmes indebidas, 0 errores de puntuación y 0 sobreestimación de prioridad *en este banco*, frente a 6 firmes indebidas, 12 errores de puntuación y 2 sobreestimaciones del extractor anterior. Corrige falsos positivos documentados: «no fumador» → tabaquismo, «15 años de evolución» → edad <16.
3. **Coste de la prudencia:** 130/148 variables con valor esperado se proponen en verde; las 18 restantes quedan en ámbar (derivadas o con información parcial) y requieren confirmación. Es una decisión deliberada.

## Supuestos del adaptador a validar clínicamente
- **Diagnóstico >20 años:** se deriva del año de diagnóstico con la fecha de referencia (ámbar). «Años de evolución» se toma como tiempo desde el diagnóstico; el modelo no lo define con más precisión **[PENDIENTE: confirmar definición]**.
- **Demora terapéutica >2 años** y **cambios de tratamiento:** periodo de 12 meses aplicado según la ayuda del modelo; sin fechas, revisión.
- **Brotes/RM y evolución:** el recuento se limita al último año; con indicadores parciales solo se propone el mínimo, siempre en revisión.
- **Inmunosupresores actuales:** lista tomada de la ayuda del modelo; un modificador de baja potencia propone «No» en ámbar (no se descarta otro inmunosupresor no mencionado).
- **Medicamentos de alto riesgo:** el modelo no incorpora la lista ISMP vigente; solo se señalan clases candidatas en ámbar **[PENDIENTE: lista ISMP y revisión por farmacéutico]**.
- Diccionario de fármacos: **[PENDIENTE: revisión por farmacéutico de hospital]**.
- No se inventa ningún instrumento de entrevista: donde el modelo no nombra uno se indica **[PENDIENTE: el modelo no nombra instrumento]**.

## Limitaciones
- Texto libre en español peninsular; no se evalúan otros idiomas, tablas pegadas ni OCR.
- Sin integración aún en la interfaz (`app.js` sigue llamando al extractor anterior): el panel «Extracción asistida de información clínica» queda **[PENDIENTE]**.
- Tests: `npm test` (34/34: 21 previas + 13 nuevas). Sin validación clínica externa.

## Reproducir
```bash
npm test
npm run eval:extractor      # añadir -v para ver los errores por caso
node scripts/make-snapshot.mjs   # solo si cambia el banco de referencia
```

## Interfaz: panel «Extracción asistida de información clínica»
Integrado con el componente común del DS (`src/cmo-ds/cmo-extractor-panel.js` + `.css`, clases `.cmo-xp*`, sin `!important`) sobre el adaptador de esta herramienta. Sustituye el análisis por palabras clave de la interfaz (`extraction-rules.js`, congelado y conservado solo como referencia de regresión con su hash) por el adaptador `assets/extractor/adapter.js`. Confirmar/corregir escribe la respuesta con `setAnswer(…,'assisted')` (el motor `calculatePriority` y el modelo no cambian); deshacer restaura el grupo excluyente completo.
- Confirmar / corregir / rechazar / deshacer / limpiar; icono + texto de estado (✔ ⚠ ✖ ○, sin porcentajes); evidencia con la expresión localizada; «Pregunta sugerida» por variable no firme; entrevista farmacéutica sugerida (reglas locales); análisis de incertidumbre con el algoritmo ORIGINAL (si no es fiable, lo dice).
- Nunca sobrescribe un dato manual sin confirmación explícita; la confirmación en bloque solo incorpora propuestas explícitas ya revisadas; manuales y derivadas nunca son confirmables en bloque.
- El texto pegado se borra al analizar y no se guarda; el contenido dinámico se escapa. **[PENDIENTE]** evaluación de usabilidad con farmacéuticos.
