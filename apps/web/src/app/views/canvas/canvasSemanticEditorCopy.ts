/** Owned concern: provide concise localized copy for the Model editor, not semantic policy. */
import { SubstraitAnalysisError } from '@dvt/substrait-analysis';
import {
  TRANSFORM_DEPENDENCY_REJECTION,
  TransformDependencyError,
} from './TransformDependencyError';

const en = {
  centerSelection: 'Center selection',
  arrangeCards: 'Arrange cards',
  connections: {
    insert: 'Insert operation',
    outputOnly:
      'Aggregate and Window change the result columns. Insert them on the connection to Output.',
    missingFields:
      'The producer has no usable fields. Check its configuration and connection before inserting this operation.',
    confirm: 'Insert',
    undo: 'Undo insertion',
    cancel: 'Cancel',
    excluded: 'operation excluded',
    excludedMany: 'operations excluded',
    rejected: 'This connection cannot be changed. Check its inputs and the current revision.',
    density: 'Compact operation cards',
    detail: 'Show operation details',
    editSort: 'Edit sort order',
  },
  joinRecovery: {
    compactJoins: 'Compact all JOIN inputs',
    expandJoins: 'Expand all JOIN inputs',
    compactInputs: 'Compact JOIN inputs',
    expandInputs: 'Show JOIN inputs on the Flow',
    showProblem: 'Show JOIN problem',
    reviewUnconditional: 'Review always-true JOIN condition',
    unconditional:
      'This INNER JOIN matches every left row with every right row. Edit the condition to specify how the inputs should match.',
    disconnect: 'Disconnect',
    disconnectLeft: 'Disconnect left input',
    disconnectRight: 'Disconnect right input',
    connectMissing: 'Connect another card’s output port to the missing JOIN input.',
    compareColumns: 'Compare columns',
    incompatiblePair:
      '{left} and {right} cannot be compared in this JOIN. Use the same key with a supported type on both sides.',
    unknownType: 'unknown type',
    action: 'Reconfigure JOIN',
    initialAction: 'Configure condition',
    initialHint: 'Configure the condition that matches rows from these inputs.',
    hint: 'The inputs changed. Configure a new condition for the current inputs. The saved configuration is kept until you apply; Cancel restores it.',
    failed:
      'The JOIN could not be reconfigured. Check that both inputs are available, use the same connection and have compatible fields.',
  },
  stagedAnalysis: {
    'choose-join-fields': 'Select the left and right columns to use in the JOIN condition.',
    'incompatible-fields':
      'The editor found no comparable columns in these inputs. Use the same key with a supported type on both sides or connect a different input with a compatible key. You can save the draft with this JOIN still pending.',
    'invalid-inputs':
      'An input has an invalid definition. Review its output before configuring this JOIN.',
    'missing-input':
      'This operation has an unavailable input. Reconnect its Source or Model before editing.',
    'mixed-connections':
      'These inputs use different execution connections. Use inputs from the same connection.',
    'missing-connection':
      'The execution connection is unavailable for this operation. Check its inputs.',
  },
  joinFormula: {
    edit: 'Edit formula',
    previewSql: 'PostgreSQL condition',
    projectingSql: 'Projecting the condition…',
    sqlUnavailable: 'This condition has no PostgreSQL projection.',
    castValueWarning:
      'Values with invalid format or outside the target range will fail at execution.',
    save: 'Save condition',
    cancel: 'Cancel',
    hint: 'Use L and R input fields. The complete condition must return a boolean.',
    invalid: 'Invalid condition. Check field names, argument types and supported scalar functions.',
    booleanRequired: 'The JOIN condition must return true, false or NULL, not a value to output.',
    failed: 'The condition could not be saved. Check input availability and model changes.',
  },
  back: 'Back to Flow',
  editor: 'Semantic editor',
  sql: 'SQL',
  finishEditingForSql: 'Finish editing to generate SQL.',
  data: 'Data',
  dataForNode: 'Data from {node}',
  nextOperation: 'Next operation',
  expressionTree: 'Tree',
  properties: 'Properties',
  output: 'Output',
  addOutputField: 'Add field',
  removeOutputField: 'Remove field',
  sourceOutputUnavailable:
    'This field has no independent direct Model output. Use the operation Output.',
  fieldSelectionRejected: 'Cannot change this selection. Check the field and its dependencies.',
  fieldSelectionDependencies: 'Affected fields or operations',
  reorderOutput: 'Reorder output field',
  reorderOutputHint: 'Drag or press Alt+Up/Down to reorder output fields.',
  inspectionOnly: 'Read-only inspection.',
  operatorRestrictions: {
    filterPredicate:
      'To edit a filter here, compare a single field with a literal of the same type or a lossless integer cast. Edit other conditions in the model SQL.',
    windowShape:
      'This editor supports a single ROW_NUMBER, RANK or DENSE_RANK with its default frame. Check the expression in the tree.',
    windowOrder:
      'Editing a ranking window requires one sort key bound to a field. Review all keys in the expression tree.',
    windowPartitions:
      'Use distinct fields as partition keys. Review the current partition in the expression tree.',
    groupingKeys:
      'Edit one set of direct grouping columns here. Use the model SQL for grouping expressions or totals.',
    groupingMeasure:
      'Editing requires one COUNT(*) or SUM of a numeric field without DISTINCT or a measure filter. Keep other measures in the model SQL.',
    noComparableField: 'This input has no available text, integer or decimal fields to compare.',
  },
  operationData: 'Data',
  selectOperation: 'Open an operation to preview its output.',
  viewData: 'View data',
  previewAction: 'View sample',
  openEditor: 'Double-click to open the semantic editor',
  openEditorAction: 'Open semantic editor',
  model: 'Relational transformation',
  applied: 'Applied version',
  draft: 'Unsaved changes',
  preview: 'Preview data',
  refresh: 'Refresh preview',
  dataQueriedAtLabel: 'Queried at',
  dataBoundedLiveTemplate:
    'Up to {limit} rows · First page only. The source may have changed since this query.',
  previewHint: 'Explore the applied model without publishing a result.',
  previewEmpty: 'Run a preview to explore this model’s rows.',
  operationPreviewEmpty: 'Preview the output of this operation.',
  operationPreviewUnapplied: 'Preview requires a configured and saved operation.',
  operationPreviewOutsideOutputPlan:
    'This operation is not part of the model’s output plan. Only operations included in that plan can currently be previewed.',
  operationPreviewFailed:
    'Preview unavailable for this operation. Check its inputs and the supported PostgreSQL profile.',
  operationPreviewFullJoin:
    'PostgreSQL could not plan this FULL OUTER JOIN (0A000). A comparison such as < alone cannot match both sides. Edit the join condition and add a compatible equality between the inputs.',
  operationPreviewInvalidText:
    'PostgreSQL could not interpret a value as the requested type. Check the conversions in this operation.',
  empty: 'The query returned no rows.',
  loading: 'Loading preview…',
  unavailable: 'Data preview is not available in this workspace.',
  failed: 'The preview could not be loaded. Check the model inputs and try again.',
  saveFailed: 'The applied changes could not be saved. Preview has not run.',
  applyRejected: 'The model rejected these changes. Review the operation and try again.',
  applyNodeUnavailable: 'This model is no longer available. Your local changes were preserved.',
  stale: 'Out of date',
  staleHint: 'The model has changed. Refresh to see the applied version.',
  revision: 'Revision',
  sqlHint: 'Read-only SQL generated from the applied model.',
  sqlError: 'SQL is not available for this composition. Check its inputs and supported operations.',
  noModel: 'Connect a source and compose an operation to start.',
  leaveTitle: 'Keep your changes?',
  leaveDescription:
    'Save your changes to resume editing this model later. You can save an unfinished model.',
  apply: 'Save and continue',
  discard: 'Discard changes',
  stay: 'Keep editing',
  resources: 'Resources',
  noMatches: 'No matching sources.',
  noCompatibleJoinFields: 'No compatible fields for this selection.',
  edit: 'Edit',
  selectedFieldsOnly: 'Selected fields only',
  editConditions: 'Edit conditions',
  expand: 'Details',
  collapse: 'Hide details',
  focus: 'Focus',
  exitFocus: 'Back to tree',
  conditions: 'conditions',
  pending: 'Sources available to add',
  queryInProgress: 'Preparing a preview of the applied version…',
  pendingPreview: 'Connected sources are still outside this model’s relational tree:',
  pendingPreviewHint:
    'Include them in a composition and apply it, or remove their Flow connections if they are not needed.',
  missingPreview: 'The relational tree references disconnected sources:',
  missingPreviewHint: 'Reconnect these sources or update the composition before requesting data.',
  reviewInputs: 'Review inputs',
  operations: 'Operations',
  crossJoinWarning:
    'CROSS combines every row on L with every row on R. Cardinality remains unknown until preview.',
  removeCard: 'Delete card',
  cardRemoval: {
    missingInput: 'Missing input',
    title: 'Delete “{name}”?',
    dependents:
      '{cards} will lose an input. Other cards and their configuration will be preserved.',
    output:
      'The model output will be disconnected. Other cards and their configuration will be preserved.',
    preserve: 'Other cards and their configuration will be preserved.',
    cancel: 'Cancel',
    confirm: 'Delete',
    dismiss: 'Close',
    errors: {
      card_unavailable: 'This card is no longer available. The graph has not changed.',
      card_removal_stale: 'The graph changed. Select the card again to review its removal.',
      card_removal_read_only: 'Editing is no longer available. The graph has not changed.',
    },
  },
  removeDependents: 'Also remove dependent operations?',
  removeDependentsHint: 'These operations cannot remain valid after this removal:',
  closeEditor: 'Close semantic editor',
  semanticEditorUnavailable: 'This item has no semantic editor.',
  modelTabLimit: 'Close a model tab to open another. The limit is {limit}.',
  workspaceTabs: 'Workspace navigation',
  removalDependency:
    'Another operation depends on this card. Review its conditions, grouping or window before removing it.',
  removalUnavailable: 'This card cannot be removed from the current composition.',
  removalUnsupportedType:
    'The current single-source projection cannot preserve this input’s field types. The tree has not changed.',
  replaceOperation: 'Replace the current composition?',
  replaceProjectionHint:
    'The current profile cannot use a filtered projection as a JOIN or UNION input. Replacing it rebuilds the composition from the selected sources and removes its projection, filters and windows. Cancel keeps the current tree unchanged.',
  replaceOperationHint:
    'Changing the operation replaces this local composition. Cancel restores the applied version.',
  derivedOutput: {
    availableFields: 'Available fields',
    inputFields: 'Input fields',
    calculatedFields: 'Calculated fields',
    functions: 'Functions',
    search: 'Search fields or functions…',
    noMatches: 'No matching items.',
    loadingEditor: 'Loading formula editor…',
    completionHint: 'Ctrl+Space · suggestions',
    expandEditor: 'Widen formula editor',
    restoreEditorWidth: 'Restore formula editor width',
    unsupportedFieldTypes: 'Fields with unsupported types',
    constantsAndOperators: 'Constants and operators',
    emptyText: 'Empty text',
    resultType: 'Result type',
    dependencies: 'Uses',
    noDependencies: 'Constant · no field dependencies',
    localValidation: 'Expression validated locally. Preview checks the data separately.',
    add: 'Add derived field',
    formulaLabel: 'Formula',
    formulaHint:
      'Insert or drag fields, wrap a selection in a function, or write a formula. Use Output for passthrough fields.',
    formulaInvalid: 'Complete a compatible formula before saving.',
    update: 'Save changes',
    functionLabel: 'Function',
    operandsLabel: 'Arguments',
    addOperand: 'Add argument',
    removeOperand: 'Remove argument {index}',
    moveOperandUp: 'Move argument {index} up',
    moveOperandDown: 'Move argument {index} down',
    previewLabel: 'Expression',
    aliasLabel: 'Output name',
    aliasRequired: 'Enter an output name to add the field.',
    applyHint: 'Save this field first, then apply the model changes.',
    aliasInvalid: 'Use a valid semantic field name.',
    aliasConflict: 'That output name already exists.',
    cancel: 'Cancel',
    save: 'Add field',
    failed: 'The field could not be saved. Check the formula, field names and compatible types.',
    thisField: 'this field',
    stale: 'The model changed. Reopen the field before retrying. Your formula has been kept.',
    rejections: {
      [TRANSFORM_DEPENDENCY_REJECTION.cycle]:
        'This formula creates a dependency cycle involving {fields}. Remove the circular reference.',
      [TRANSFORM_DEPENDENCY_REJECTION.typeConflict]:
        'This change makes {fields} incompatible. Adjust the dependent formulas or keep a compatible type.',
      [TRANSFORM_DEPENDENCY_REJECTION.referenced]:
        'The calculated fields {fields} still depend on this definition. Remove those references before deleting it.',
      [TRANSFORM_DEPENDENCY_REJECTION.unavailable]:
        'The field {fields} is unavailable. Restore it or choose an available field.',
      [TRANSFORM_DEPENDENCY_REJECTION.ambiguous]:
        'The name {fields} matches more than one field. Rename the conflicting fields.',
    },
  },
};
const es: typeof en = {
  centerSelection: 'Centrar selección',
  arrangeCards: 'Reorganizar tarjetas',
  connections: {
    insert: 'Insertar operación',
    outputOnly:
      'Agrupar y Ventana cambian las columnas del resultado. Insértalas en la conexión a Salida.',
    missingFields:
      'La entrada no tiene campos disponibles. Revisa su configuración y conexión antes de insertar esta operación.',
    confirm: 'Insertar',
    undo: 'Deshacer inserción',
    cancel: 'Cancelar',
    excluded: 'operación excluida',
    excludedMany: 'operaciones excluidas',
    rejected: 'No se puede cambiar esta conexión. Comprueba las entradas y la revisión actual.',
    density: 'Compactar tarjetas de operaciones',
    detail: 'Mostrar detalles de operaciones',
    editSort: 'Editar ordenación',
  },
  joinRecovery: {
    compactJoins: 'Compactar entradas de todos los JOIN',
    expandJoins: 'Desplegar entradas de todos los JOIN',
    compactInputs: 'Compactar entradas del JOIN',
    expandInputs: 'Mostrar entradas del JOIN en el Flow',
    showProblem: 'Ver problema del JOIN',
    reviewUnconditional: 'Revisar condición del JOIN siempre verdadera',
    unconditional:
      'Este INNER JOIN combina cada fila izquierda con todas las filas derechas. Edita la condición para indicar qué filas deben coincidir.',
    disconnect: 'Desconectar',
    disconnectLeft: 'Desconectar la entrada izquierda',
    disconnectRight: 'Desconectar la entrada derecha',
    connectMissing: 'Conecta el puerto de salida de otra tarjeta a la entrada que falta.',
    compareColumns: 'Comparar columnas',
    incompatiblePair:
      '{left} y {right} no se pueden comparar en este JOIN. Usa la misma clave con un tipo admitido en ambos lados.',
    unknownType: 'tipo desconocido',
    action: 'Reconfigurar JOIN',
    initialAction: 'Configurar condición',
    initialHint: 'Configura la condición que relaciona las filas de ambas entradas.',
    hint: 'Las entradas cambiaron. Configura una condición nueva para las entradas actuales. La configuración guardada se conserva hasta aplicar; Cancelar la recupera.',
    failed:
      'No se pudo reconfigurar el JOIN. Comprueba que ambas entradas estén disponibles, usen la misma conexión y tengan campos compatibles.',
  },
  stagedAnalysis: {
    'choose-join-fields': 'Elige las columnas izquierda y derecha para la condición del JOIN.',
    'incompatible-fields':
      'El editor no encuentra columnas que pueda comparar entre estas entradas. Usa la misma clave con un tipo admitido en ambos lados o conecta otra fuente con una clave compatible. Puedes guardar el borrador con el JOIN pendiente.',
    'invalid-inputs':
      'Una entrada tiene una definición no válida. Revisa su salida antes de configurar el JOIN.',
    'missing-input':
      'Esta operación tiene una entrada no disponible. Reconecta su origen o modelo antes de editar.',
    'mixed-connections':
      'Estas entradas usan conexiones de ejecución distintas. Usa entradas de la misma conexión.',
    'missing-connection':
      'La conexión de ejecución no está disponible para esta operación. Revisa sus entradas.',
  },
  joinFormula: {
    edit: 'Editar fórmula',
    previewSql: 'Condición en PostgreSQL',
    projectingSql: 'Proyectando la condición…',
    sqlUnavailable: 'La condición no tiene una proyección para PostgreSQL.',
    castValueWarning: 'Los valores con formato inválido o fuera de rango fallarán al ejecutar.',
    save: 'Guardar condición',
    cancel: 'Cancelar',
    hint: 'Usa campos de las entradas L y R. La condición completa debe devolver un booleano.',
    invalid:
      'Condición no válida. Revisa los campos, los tipos de argumentos y las funciones escalares admitidas.',
    booleanRequired:
      'La condición del JOIN debe devolver verdadero, falso o NULL, no un valor de salida.',
    failed:
      'No se pudo guardar la condición. Revisa la disponibilidad de las entradas y los cambios del modelo.',
  },
  back: 'Volver al Flow',
  editor: 'Editor semántico',
  sql: 'SQL',
  finishEditingForSql: 'Termina la edición para generar SQL.',
  data: 'Datos',
  dataForNode: 'Datos de {node}',
  nextOperation: 'Siguiente operación',
  expressionTree: 'Árbol',
  properties: 'Propiedades',
  output: 'Salida',
  addOutputField: 'Añadir campo',
  removeOutputField: 'Quitar campo',
  sourceOutputUnavailable:
    'Este campo no tiene una salida directa independiente en el Modelo. Usa el Output de la operación.',
  fieldSelectionRejected: 'No se puede cambiar la selección. Revisa el campo y sus dependencias.',
  fieldSelectionDependencies: 'Campos u operaciones afectados',
  reorderOutput: 'Reordenar campo de salida',
  reorderOutputHint: 'Arrastra o pulsa Alt+Arriba/Abajo para reordenar los campos de salida.',
  inspectionOnly: 'Inspección de solo lectura.',
  operatorRestrictions: {
    filterPredicate:
      'Para editar aquí, compara un campo con un literal del mismo tipo o una conversión exacta de un entero. Edita las demás condiciones en el SQL del modelo.',
    windowShape:
      'Puedes editar una sola función ROW_NUMBER, RANK o DENSE_RANK con su marco predeterminado. Consulta la expresión en el árbol.',
    windowOrder:
      'Esta edición requiere una única columna de ordenación. Consulta todas las claves en el árbol de expresiones.',
    windowPartitions:
      'La partición requiere columnas distintas. Consulta la partición actual en el árbol de expresiones.',
    groupingKeys:
      'Aquí puedes editar un grupo de columnas directas. Para expresiones de agrupación o totales, abre el código del modelo.',
    groupingMeasure:
      'La edición admite una medida COUNT(*) o SUM de un campo numérico sin DISTINCT ni filtro de medida. Edita las demás medidas en el código del modelo.',
    noComparableField:
      'Esta entrada no tiene campos disponibles de texto, enteros o decimales para comparar.',
  },
  operationData: 'Datos',
  selectOperation: 'Abre una operación para previsualizar su salida.',
  viewData: 'Ver datos',
  previewAction: 'Ver muestra',
  openEditor: 'Haz doble clic para abrir el editor semántico',
  openEditorAction: 'Abrir editor semántico',
  model: 'Transformación relacional',
  applied: 'Versión aplicada',
  draft: 'Cambios sin guardar',
  preview: 'Vista previa de datos',
  refresh: 'Actualizar vista previa',
  dataQueriedAtLabel: 'Consultado a las',
  dataBoundedLiveTemplate:
    'Hasta {limit} filas · Solo primera página. El origen puede haber cambiado desde esta consulta.',
  previewHint: 'Explora el modelo aplicado sin publicar un resultado.',
  previewEmpty: 'Ejecuta una vista previa para explorar las filas del modelo.',
  operationPreviewEmpty: 'Previsualiza la salida de esta operación.',
  operationPreviewUnapplied: 'Para ver los datos, la operación debe estar configurada y guardada.',
  operationPreviewOutsideOutputPlan:
    'Esta operación no forma parte del plan de salida del modelo. Actualmente solo pueden previsualizarse las operaciones incluidas en ese plan.',
  operationPreviewFailed:
    'Vista previa no disponible para esta operación. Comprueba sus entradas y el perfil PostgreSQL admitido.',
  operationPreviewFullJoin:
    'PostgreSQL no puede ejecutar este FULL OUTER JOIN (0A000). Una desigualdad como < por sí sola no basta. Edita la condición del JOIN y añade una igualdad compatible entre las dos entradas.',
  operationPreviewInvalidText:
    'PostgreSQL no puede convertir un valor al tipo solicitado. Revisa las conversiones de esta operación.',
  empty: 'La consulta no ha devuelto filas.',
  loading: 'Cargando vista previa…',
  unavailable: 'La vista previa de datos no está disponible en este espacio.',
  failed:
    'No se ha podido cargar la vista previa. Comprueba las entradas del modelo y vuelve a intentarlo.',
  saveFailed:
    'No se han podido guardar los cambios aplicados. No se ha consultado la vista previa.',
  applyRejected: 'El modelo ha rechazado estos cambios. Revisa la operación e inténtalo de nuevo.',
  applyNodeUnavailable: 'Este modelo ya no está disponible. Se han conservado tus cambios locales.',
  stale: 'Obsoleto',
  staleHint: 'El modelo ha cambiado. Actualiza para ver la versión aplicada.',
  revision: 'Revisión',
  sqlHint: 'SQL de solo lectura generado a partir del modelo aplicado.',
  sqlError:
    'El SQL no está disponible para esta composición. Comprueba sus entradas y operaciones admitidas.',
  noModel: 'Conecta una fuente y compón una operación para empezar.',
  leaveTitle: '¿Qué hacemos con tus cambios?',
  leaveDescription:
    'Guarda tus cambios para retomar la edición más tarde. Puedes guardar el modelo aunque esté incompleto.',
  apply: 'Guardar y continuar',
  discard: 'Descartar cambios',
  stay: 'Seguir editando',
  resources: 'Recursos',
  noMatches: 'No hay fuentes que coincidan.',
  noCompatibleJoinFields: 'No hay campos compatibles con esta selección.',
  edit: 'Editar',
  selectedFieldsOnly: 'Solo seleccionados',
  editConditions: 'Editar condiciones',
  expand: 'Detalles',
  collapse: 'Ocultar detalles',
  focus: 'Focus',
  exitFocus: 'Volver al árbol',
  conditions: 'condiciones',
  pending: 'Fuentes disponibles para añadir',
  queryInProgress: 'Preparando la vista previa de la versión aplicada…',
  pendingPreview: 'Hay fuentes conectadas que aún no forman parte del árbol relacional:',
  pendingPreviewHint:
    'Inclúyelas en una composición y aplícala, o retira sus conexiones del Flow si no las necesitas.',
  missingPreview: 'El árbol relacional hace referencia a fuentes desconectadas:',
  missingPreviewHint:
    'Reconecta estas fuentes o actualiza la composición antes de consultar datos.',
  reviewInputs: 'Revisar entradas',
  operations: 'Operaciones',
  crossJoinWarning:
    'CROSS combina cada fila de L con cada fila de R. La cardinalidad no se conoce hasta previsualizar.',
  removeCard: 'Eliminar tarjeta',
  cardRemoval: {
    missingInput: 'Falta una entrada',
    title: '¿Eliminar «{name}»?',
    dependents:
      '{cards} perderá una entrada. Las demás tarjetas y su configuración se conservarán.',
    output:
      'La salida del modelo quedará desconectada. Las demás tarjetas y su configuración se conservarán.',
    preserve: 'Las demás tarjetas y su configuración se conservarán.',
    cancel: 'Cancelar',
    confirm: 'Eliminar',
    dismiss: 'Cerrar',
    errors: {
      card_unavailable: 'Esta tarjeta ya no está disponible. El grafo no se ha modificado.',
      card_removal_stale:
        'El grafo ha cambiado. Selecciona de nuevo la tarjeta para revisar su retirada.',
      card_removal_read_only: 'La edición ya no está disponible. El grafo no se ha modificado.',
    },
  },
  removeDependents: '¿Retirar también las operaciones dependientes?',
  removeDependentsHint: 'Estas operaciones no pueden seguir siendo válidas tras la retirada:',
  closeEditor: 'Cerrar editor semántico',
  semanticEditorUnavailable: 'Este elemento no tiene editor semántico.',
  modelTabLimit: 'Cierra una pestaña de modelo para abrir otra. El límite es {limit}.',
  workspaceTabs: 'Navegación del espacio de trabajo',
  removalDependency:
    'Otra operación depende de esta tarjeta. Revisa sus condiciones, agrupación o ventana antes de retirarla.',
  removalUnavailable: 'No se puede retirar esta tarjeta de la composición actual.',
  removalUnsupportedType:
    'La proyección actual de una sola fuente no puede conservar los tipos de esta entrada. El árbol no se ha modificado.',
  replaceOperation: '¿Reemplazar la composición actual?',
  replaceProjectionHint:
    'El perfil actual no admite una proyección filtrada como entrada de JOIN o UNION. Al sustituirla se reconstruye la composición con las fuentes seleccionadas y se retiran su proyección, filtros y ventanas. Cancelar mantiene el árbol actual intacto.',
  replaceOperationHint:
    'Cambiar la operación reemplaza esta composición local. Cancelar recupera la versión aplicada.',
  derivedOutput: {
    availableFields: 'Campos disponibles',
    inputFields: 'Campos de entrada',
    calculatedFields: 'Campos calculados',
    functions: 'Funciones',
    search: 'Buscar campos o funciones…',
    noMatches: 'Sin coincidencias.',
    loadingEditor: 'Cargando editor de fórmulas…',
    completionHint: 'Ctrl+Espacio · sugerencias',
    expandEditor: 'Ensanchar el editor de fórmulas',
    restoreEditorWidth: 'Restaurar el ancho del editor de fórmulas',
    unsupportedFieldTypes: 'Campos con tipo no admitido',
    constantsAndOperators: 'Constantes y operadores',
    emptyText: 'Texto vacío',
    resultType: 'Tipo de resultado',
    dependencies: 'Utiliza',
    noDependencies: 'Constante · sin dependencias de campos',
    localValidation: 'Expresión validada localmente. Preview comprueba los datos por separado.',
    add: 'Añadir campo derivado',
    formulaLabel: 'Fórmula',
    formulaHint:
      'Inserta o arrastra campos, aplica una función a la selección o escribe una fórmula. Usa Output para pasar campos sin calcular.',
    formulaInvalid: 'Completa una fórmula compatible antes de guardar.',
    update: 'Guardar cambios',
    functionLabel: 'Función',
    operandsLabel: 'Argumentos',
    addOperand: 'Añadir argumento',
    removeOperand: 'Retirar argumento {index}',
    moveOperandUp: 'Subir argumento {index}',
    moveOperandDown: 'Bajar argumento {index}',
    previewLabel: 'Expresión',
    aliasLabel: 'Nombre de salida',
    aliasRequired: 'Escribe un nombre de salida para añadir el campo.',
    applyHint: 'Guarda este campo y después aplica los cambios del modelo.',
    aliasInvalid: 'Usa un nombre de campo semántico válido.',
    aliasConflict: 'Ese nombre de salida ya existe.',
    cancel: 'Cancelar',
    save: 'Añadir campo',
    failed:
      'No se ha podido guardar el campo. Comprueba la fórmula, los nombres y la compatibilidad de tipos.',
    thisField: 'este campo',
    stale:
      'El modelo ha cambiado. Reabre el campo antes de reintentar. Se ha conservado tu fórmula.',
    rejections: {
      [TRANSFORM_DEPENDENCY_REJECTION.cycle]:
        'Esta fórmula crea un ciclo de dependencias entre {fields}. Retira la referencia circular.',
      [TRANSFORM_DEPENDENCY_REJECTION.typeConflict]:
        'Este cambio hace incompatibles los campos {fields}. Ajusta las fórmulas dependientes o conserva un tipo compatible.',
      [TRANSFORM_DEPENDENCY_REJECTION.referenced]:
        'Los campos calculados {fields} aún dependen de esta definición. Retira esas referencias antes de eliminarla.',
      [TRANSFORM_DEPENDENCY_REJECTION.unavailable]:
        'El campo {fields} no está disponible. Restáuralo o elige un campo disponible.',
      [TRANSFORM_DEPENDENCY_REJECTION.ambiguous]:
        'El nombre {fields} coincide con varios campos. Cambia los nombres en conflicto.',
    },
  },
};
export type CanvasSemanticEditorCopy = typeof en;
export function resolveCanvasSemanticEditorCopy(language: string): CanvasSemanticEditorCopy {
  return language === 'es' ? es : en;
}

export function formatCanvasTransformDependencyError(
  error: unknown,
  copy: Pick<CanvasSemanticEditorCopy, 'derivedOutput'>
): string | null {
  if (error instanceof TransformDependencyError)
    return copy.derivedOutput.rejections[error.code].replace(
      '{fields}',
      error.fields.join(', ') || copy.derivedOutput.thisField
    );
  if (error instanceof SubstraitAnalysisError && error.code === 'stale_document')
    return copy.derivedOutput.stale;
  return null;
}
