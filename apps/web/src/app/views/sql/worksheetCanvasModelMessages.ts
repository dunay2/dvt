/** Canvas conversion messages describe the actual proposal and publication outcomes. */
export const worksheetCanvasModelMessages = {
  en: {
    name: 'Model name',
    refresh: 'Refresh context and prepare again',
    prepare: 'Prepare Flow Model',
    confirm: 'Confirm Flow Model',
    retry: 'Retry confirmation',
    busy: 'Working…',
    confirmation: 'Confirm this Model in the current Flow.',
    columns: 'Proposed columns',
    context: 'Select a PostgreSQL connection and an editable Flow before preparing a Model.',
    stale: 'The worksheet, Flow or workspace changed. Prepare a new proposal before confirming.',
    denied: 'You do not have permission to create this Flow Model.',
    unavailable:
      'The SQL or its inputs could not be represented as a Flow Model. Check its relations, columns and supported SQL operations.',
    contract: 'The proposal could not be verified. Nothing was saved.',
    invalid: 'This SQL cannot produce a complete Flow Model.',
    dbtRequirement: 'For dbt, select an editable project or close this dialog to keep editing SQL.',
    useDbt: 'Use dbt for this SQL',
    created: 'Created Flow Model',
    openModel: 'Open model',
    keepSql: 'Stay in SQL',
    conflict: 'The Flow changed before this save. Refresh it and prepare a new proposal.',
    unknown:
      'The save could not be confirmed. Retry this same confirmation to recover its outcome before creating another Model.',
    authority: 'This destination no longer has editable Flow authority.',
    unsupported: 'The current Flow format could not be saved.',
  },
  es: {
    name: 'Nombre del modelo',
    refresh: 'Actualizar contexto y volver a preparar',
    prepare: 'Preparar modelo de Flow',
    confirm: 'Confirmar modelo de Flow',
    retry: 'Reintentar confirmación',
    busy: 'Procesando…',
    confirmation: 'Confirma este modelo en el Flow actual.',
    columns: 'Columnas propuestas',
    context: 'Selecciona una conexión PostgreSQL y un Flow editable antes de preparar un modelo.',
    stale:
      'La consulta, el Flow o el espacio de trabajo cambiaron. Prepara otra propuesta antes de confirmar.',
    denied: 'No tienes permiso para crear este modelo de Flow.',
    unavailable:
      'No se pudo representar el SQL o sus entradas como modelo de Flow. Revisa las relaciones, columnas y operaciones SQL admitidas.',
    contract: 'No se pudo verificar la propuesta. No se guardó ningún cambio.',
    invalid: 'Este SQL no puede producir un modelo de Flow completo.',
    dbtRequirement:
      'Para usar dbt, selecciona un proyecto editable o cierra este diálogo para seguir en SQL.',
    useDbt: 'Usar dbt con este SQL',
    created: 'Modelo de Flow creado',
    openModel: 'Abrir modelo',
    keepSql: 'Seguir en SQL',
    conflict: 'El Flow cambió antes de guardar. Actualízalo y prepara otra propuesta.',
    unknown:
      'No se pudo confirmar el guardado. Reintenta esta misma confirmación para recuperar su resultado antes de crear otro modelo.',
    authority: 'Este destino ya no tiene autoridad editable de Flow.',
    unsupported: 'No se pudo guardar el formato actual de Flow.',
  },
} as const;
