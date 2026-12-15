/** Model SQL interaction copy is catalog data, independent from language branching. */
import type { ApplicationLanguage } from '../../../stores/applicationLanguageStore';

const en = {
  title: 'SQL',
  open: 'Open Model SQL',
  dockBelow: 'Dock Model SQL below',
  dockRight: 'Dock Model SQL to the right',
  edit: 'Edit SQL',
  executionSql: 'Database execution SQL',
  importedSql: 'Imported SQL',
  compareSql: 'Compare with imported SQL',
  savedSql: 'Saved Model SQL',
  close: 'Collapse SQL panel',
  editor: 'Model SQL source',
  validate: 'Validate',
  execute: 'Execute',
  generate: 'Generate Model',
  refresh: 'Refresh inputs',
  validateHint: 'Review and compile SQL without changing the model',
  executeHint: 'Query rows without changing the Model (Ctrl+Enter)',
  generateHint: 'Apply this SQL to the semantic Model through the existing draft command',
  loading: 'Preparing SQL editor…',
  working: 'Working…',
  inputsUnavailable: 'Inputs unavailable',
  ready: 'Ready',
  modified: 'SQL draft',
  valid: 'Valid',
  inputs: 'Inputs',
  noInputs: 'Connect a Source or Model on the canvas to prepare SQL inputs.',
  tooLong:
    'SQL exceeds the supported source length. Your text is kept; shorten it before continuing.',
  conflict: 'Apply or discard the pending semantic edits before generating a Model from SQL.',
  applyFailed:
    'The Model rejected this proposal. Review dependent outputs and the diagnostics; your SQL is kept.',
  discard: 'Discard SQL changes',
  cancel: 'Cancel request',
  unknown: 'Unknown',
  diagnostics: 'SQL diagnostics',
  unknownColumn: 'Unknown column. Check its name and table alias.',
  orderField: 'Use a field or an output alias in ORDER BY.',
  orderAlias: 'Use ORDER BY {alias} for this expression.',
  unsupportedTitle: 'Conversion unavailable in Canvas',
  constructs: {
    cte_reference:
      'Canvas currently supports one reference to each CTE. Check where this CTE is used again.',
    comparison:
      'This comparison is not supported in Canvas. Keep the original operator to preserve NULL handling.',
    predicate_operand:
      'Canvas supports direct fields, literals or casts in this comparison. Calculate the expression in an earlier step.',
  },
  details: 'Technical details',
  copyDetails: 'Copy details',
  copied: 'Copied',
  copyFailed: 'Could not copy. Select the details below.',
  location: 'Line {line}, column {column}',
  failureCode: 'SQL error {code}',
  failureReasons: {
    connection_mismatch: 'The prepared inputs do not share the selected connection.',
    query_failed:
      'PostgreSQL could not execute the query. Use the request ID to inspect the server log.',
    full_join_predicate_unsupported:
      'PostgreSQL could not plan this FULL OUTER JOIN. Add a compatible equality between the inputs.',
    invalid_text_representation:
      'PostgreSQL could not interpret a value as the requested type. Check the conversions in the query.',
    input_unavailable: 'A required input is unavailable. Check its publication and connection.',
    invalid_model: 'The SQL cannot be represented by this Model. Review its diagnostics.',
    selection_unavailable: 'The selected operation is unavailable in this Model.',
    projection_unsupported:
      'An operation in the Model cannot be executed by the selected database.',
    stale_context: 'The Model or its inputs changed. Refresh inputs and retry.',
    canvas_changed: 'The Canvas changed after this query was prepared. Refresh inputs and retry.',
  },
  unavailableInput: {
    source_connection:
      'The connection for Source “{name}” is unavailable. Check its connection and refresh inputs.',
    source_columns:
      'The columns for Source “{name}” could not be prepared. Check its schema and refresh inputs.',
    model_publication:
      'Model “{name}” is unavailable. Check that it is published, then refresh inputs.',
  },
  contextRequired: 'Refresh inputs before continuing.',
  data: 'SQL results',
  failure: {
    unavailable:
      'The SQL query is unavailable. Check the Model, published inputs and connection, then retry.',
    stale: 'The saved Model or its inputs changed. Refresh inputs; your SQL has been kept.',
    denied: 'You do not have access to this Model or the metadata required for its inputs.',
    contract: 'The server response does not match this SQL request. No result was applied.',
  },
  dataHint: 'Rows from this SQL draft; the semantic Model has not been changed by Execute.',
  staleDataTitle: 'Previous results',
  staleData: 'These rows are from a previous execution. Execute to refresh them.',
};
export type ModelSqlCopy = typeof en;
const es: ModelSqlCopy = {
  title: 'SQL',
  open: 'Abrir SQL del modelo',
  dockBelow: 'Acoplar SQL del modelo debajo',
  dockRight: 'Acoplar SQL del modelo a la derecha',
  edit: 'Editar SQL',
  executionSql: 'SQL de ejecución en la base de datos',
  importedSql: 'SQL importado',
  compareSql: 'Comparar con el SQL importado',
  savedSql: 'SQL guardado del modelo',
  close: 'Plegar panel SQL',
  editor: 'SQL del modelo',
  validate: 'Compilar',
  execute: 'Ejecutar',
  generate: 'Generar modelo',
  refresh: 'Actualizar entradas',
  validateHint: 'Revisar y compilar el SQL sin cambiar el modelo',
  executeHint: 'Consultar filas sin cambiar el modelo (Ctrl+Intro)',
  generateHint: 'Aplicar este SQL al modelo semántico mediante el comando de borrador existente',
  loading: 'Preparando editor SQL…',
  working: 'Procesando…',
  inputsUnavailable: 'Entradas no disponibles',
  ready: 'Preparado',
  modified: 'Borrador SQL',
  valid: 'Válido',
  inputs: 'Entradas',
  noInputs: 'Conecta una fuente o un modelo en el canvas para preparar las entradas SQL.',
  tooLong: 'El SQL supera la longitud admitida. Se conserva tu texto; redúcelo antes de continuar.',
  conflict:
    'Aplica o descarta los cambios semánticos pendientes antes de generar el modelo desde SQL.',
  applyFailed:
    'El modelo ha rechazado la propuesta. Revisa sus salidas dependientes y los diagnósticos; se conserva tu SQL.',
  discard: 'Descartar cambios SQL',
  cancel: 'Cancelar solicitud',
  unknown: 'Desconocido',
  diagnostics: 'Diagnósticos SQL',
  unknownColumn: 'Columna desconocida. Revisa el nombre y el alias de la tabla.',
  orderField: 'Usa un campo o un alias de salida en ORDER BY.',
  orderAlias: 'Para esta expresión puedes usar ORDER BY {alias}.',
  unsupportedTitle: 'Conversión no disponible en Canvas',
  constructs: {
    cte_reference: 'Canvas admite una referencia por CTE. Revisa dónde se vuelve a usar esta CTE.',
    comparison:
      'Canvas no admite esta comparación. Conserva el operador original para respetar los valores nulos.',
    predicate_operand:
      'Canvas admite campos directos, literales o conversiones de tipo en esta comparación. Calcula la expresión en un paso anterior.',
  },
  details: 'Detalles técnicos',
  copyDetails: 'Copiar detalles',
  copied: 'Copiado',
  copyFailed: 'No se pudo copiar. Selecciona los detalles de abajo.',
  location: 'Línea {line}, columna {column}',
  failureCode: 'Error SQL {code}',
  failureReasons: {
    connection_mismatch: 'Las entradas preparadas no comparten la conexión seleccionada.',
    query_failed:
      'PostgreSQL no ha podido ejecutar la consulta. Usa el identificador de solicitud para consultar el registro del servidor.',
    full_join_predicate_unsupported:
      'PostgreSQL no puede ejecutar este FULL OUTER JOIN. Añade una igualdad compatible entre las dos entradas.',
    invalid_text_representation:
      'PostgreSQL no puede convertir un valor al tipo solicitado. Revisa las conversiones de la consulta.',
    input_unavailable:
      'Una entrada necesaria no está disponible. Comprueba su publicación y conexión.',
    invalid_model: 'El SQL no se puede representar con este modelo. Revisa sus diagnósticos.',
    selection_unavailable: 'La operación seleccionada no está disponible en este modelo.',
    projection_unsupported:
      'Una operación del modelo no se puede ejecutar en la base de datos seleccionada.',
    stale_context:
      'Han cambiado el modelo o sus entradas. Actualiza las entradas y vuelve a intentarlo.',
    canvas_changed:
      'El Canvas cambió después de preparar la consulta. Actualiza las entradas y vuelve a intentarlo.',
  },
  unavailableInput: {
    source_connection:
      'La conexión de la fuente «{name}» no está disponible. Comprueba la conexión y actualiza las entradas.',
    source_columns:
      'No se pudieron preparar las columnas de la fuente «{name}». Comprueba su esquema y actualiza las entradas.',
    model_publication:
      'El modelo «{name}» no está disponible. Comprueba que esté publicado y actualiza las entradas.',
  },
  contextRequired: 'Actualiza las entradas antes de continuar.',
  data: 'Resultados SQL',
  failure: {
    unavailable:
      'La consulta SQL no está disponible. Revisa el modelo, las entradas publicadas y la conexión e inténtalo de nuevo.',
    stale:
      'Han cambiado el modelo guardado o sus entradas. Actualiza las entradas; se conserva tu SQL.',
    denied: 'No tienes acceso al modelo o a los metadatos necesarios de sus entradas.',
    contract:
      'La respuesta del servidor no corresponde a este SQL. No se ha aplicado ningún resultado.',
  },
  dataHint: 'Filas de este borrador SQL; Ejecutar no modifica el modelo semántico.',
  staleDataTitle: 'Resultados anteriores',
  staleData: 'Estas filas son de una ejecución anterior. Ejecuta para actualizarlas.',
};
const catalog: Record<ApplicationLanguage, ModelSqlCopy> = { en, es };
export const resolveModelSqlCopy = (language: ApplicationLanguage) => catalog[language];
