import type { CanvasViewCopy } from './canvasCopy.types';

export const canvasViewExecutionCopyEs = {
  planPermissionDeniedMessage: 'No tienes permisos para crear Execution Previews',
  planUnableToCreateMessage: 'No se ha podido crear el Execution Preview',
  planGraphModelSqlDivergenceMessageTemplate:
    'Código de proyecto contiene una edición más reciente en {path}. El Preview se ha detenido sin sobrescribirla. Continúa desde un proyecto DBT con autoridad de archivos o restaura la revisión generada por el Flow.',
  planGraphAuthorityRefusedMessage:
    'La previsualización se detuvo porque este Flow no tiene autoridad graph-draft exclusiva. Abre el proyecto con autoridad de ficheros o resuelve el conflicto de autoridad del Flow.',
  planGraphDbtCompilationFailedMessage:
    'La previsualización se detuvo porque la compilación nativa de DBT no validó los modelos generados. Revisa el SQL del modelo y la configuración del destino.',
  previewProvenanceTransformPathRequiredMessage:
    'Para ver la vista previa de este Flow, selecciona un único modelo final o su salida y comprueba que sus fuentes estén conectadas.',
  runNoPlanMessage: 'Prepara una vista previa antes de ejecutar.',
  runPreviewStaleMessage: 'El lienzo ha cambiado. Prepara otra vista previa antes de ejecutar.',
  runPlanRefUnavailableMessage:
    'La referencia del Execution Preview no esta disponible para este modo',
  runPersistedPreviewRequiredMessage:
    'El arranque del run requiere un Execution Preview persistido y vinculado a la referencia de Execution Preview actual. Previsualiza la ejecucion otra vez primero.',
  runFailedMessage: 'No se ha podido arrancar el run',
  canvasExecutionUnavailableMessage:
    'Execution Preview y el arranque de run no estan disponibles para este tipo de Flow.',
  dbtPythonUnsupportedMessageTemplate:
    'PostgreSQL no puede ejecutar el modelo Python «{model}». Elige una rama que no dependa de él o convierte el modelo a SQL.',
  dbtExplicitSelectionRequiresExecutableResourceMessage:
    'La selección incluye elementos que no se pueden ejecutar. Abre Problemas para revisar la selección antes de crear la vista previa.',
  planCreatedMessage: 'Vista previa de ejecución creada',
  planPreviewTitle: 'Vista previa de ejecución',
  planPreviewReadOnlyLabel: 'Solo lectura',
  planPreviewDescription: 'Revisa la vista previa inmutable antes de iniciar una ejecución.',
  planPreviewNotEstimatedValue: 'Sin estimar',
  planPreviewIdentityTitle: 'Identidad de la vista previa',
  planPreviewIdentityCaption: 'Identificadores inmutables de la vista previa persistida.',
  planPreviewIdLabel: 'ID de vista previa',
  planPreviewVersionLabel: 'Versión',
  planPreviewRefLabel: 'Referencia de vista previa',
  planPreviewGeneratedLabel: 'Generada',
  planPreviewEstimatedCostLabel: 'Coste estimado',
  dbtExecutionConnectionMissing:
    'Ninguna conexión de este espacio coincide con el destino dbt {target}. Registra la conexión PostgreSQL de ese perfil en Conexiones.',
  dbtExecutionConnectionAmbiguous:
    'Varias conexiones coinciden con el destino dbt {target}. Pide al administrador del entorno que indique la conexión de ese perfil.',
  dbtExecutionConnectionInvalid:
    'No se pudo verificar la conexión {connection} para el destino dbt {target}. Revisa el perfil y la conexión de este entorno.',
  dbtUnitTestTitle: 'Prueba unitaria',
  dbtUnitInputs: 'Entradas',
  dbtUnitExpectedRows: 'Filas esperadas',
  dbtUnitPreview:
    'Ejecuta solo esta prueba para comprobar el modelo con datos de ejemplo sin publicarlo.',
  planPreviewExecutionTargetTitle: 'Destino de ejecución',
  planPreviewExecutionTargetCaption: 'Configuración de ejecución que se usará al iniciar.',
  planPreviewExecutorLabel: 'Ejecutor',
  planPreviewNotReportedValue: 'Sin informar',
  planPreviewAdapterLabel: 'Adaptador',
  planPreviewUnknownValue: 'Desconocido',
  planPreviewTargetLabel: 'Destino',
  planPreviewConnectionLabel: 'Conexión',
  planPreviewResolutionSourceLabel: 'Resuelto por',
  planPreviewEnvironmentDefaultValue: 'Predeterminado del entorno',
  planPreviewCapabilitiesLabel: 'Capacidades',
  planPreviewSummaryTitle: 'Resumen de la vista previa persistida',
  planPreviewSummaryCaption:
    'Tamaño del grafo y alcance de tablas guardados en la vista previa de ejecución.',
  planPreviewNodesLabel: 'Nodos',
  planPreviewStepsLabel: 'Pasos',
  planPreviewSourceTablesLabel: 'Tablas de origen',
  planPreviewSinkTablesLabel: 'Tablas de destino',
  planPreviewUnavailableValue: 'No disponible',
  planPreviewPersistenceTitle: 'Evidencia de persistencia',
  planPreviewPersistenceCaption:
    'Prueba de que esta vista previa está respaldada por un registro canónico.',
  planPreviewRecordLabel: 'Registro de vista previa',
  planPreviewCanonicalShaLabel: 'SHA canónico de la vista previa',
  planPreviewSelectionTitle: 'Selección de ejecución',
  planPreviewSelectionCaption:
    'Raíces solicitadas y dependencias incluidas por la política de cierre gobernada.',
  planPreviewSelectionModeLabel: 'Modo de selección',
  planPreviewSelectionExplicitValue: 'Explícita',
  planPreviewSelectionWorkspaceDefaultValue: 'Predeterminada del espacio de trabajo',
  planPreviewRequestedResourcesLabel: 'Recursos solicitados',
  planPreviewIncludedDependenciesLabel: 'Dependencias incluidas',
  planPreviewNoneValue: 'Ninguna',
  planPreviewAuthorizedScopeLabel: 'Alcance de ejecución autorizado',
  planPreviewProvenanceTitle: 'Procedencia',
  planPreviewDbtProvenanceCaption:
    'Revisión autoritativa del proyecto dbt y destino de ejecución controlado por el servidor.',
  planPreviewDvtProvenanceCaption:
    'Autoridad protegida del Flow usada para derivar la carga ejecutable.',
  planPreviewRepositoryProvenanceCaption:
    'Artefactos del repositorio usados para generar la vista previa.',
  planPreviewCanvasLabel: 'Flow',
  planPreviewProjectRootLabel: 'Raíz del proyecto',
  planPreviewDbtVersionLabel: 'Versión de dbt',
  planPreviewProjectRevisionLabel: 'Revisión del proyecto',
  planPreviewAnalysisRevisionLabel: 'Revisión del análisis',
  planPreviewSelectedResourcesLabel: 'Recursos seleccionados',
  planPreviewGraphArtifactLabel: 'Artefacto del grafo',
  planPreviewSqlArtifactLabel: 'Artefacto SQL',
  planPreviewExecutionStepsTitle: 'Pasos de ejecución',
  planPreviewExecutionStepsCaption:
    'Orden de los pasos y políticas que se enviarán al motor de ejecución.',
  planPreviewStepLabel: 'Paso',
  planPreviewNodeSuffix: 'nodo',
  planPreviewNodesSuffix: 'nodos',
  planPreviewTimeoutLabel: 'Tiempo límite',
  planPreviewRetriesLabel: 'Reintentos',
  planPreviewConcurrencyLabel: 'Concurrencia',
  planPreviewWarehouseLabel: 'Almacén',
  planPreviewStartRunAction: 'Iniciar ejecución',
  planPreviewRecoverRunAction: 'Recuperar ejecución',
  planPreviewSelectionRejectedTitle: 'No se pudo crear la vista previa de ejecución',
  planPreviewAffectedModelLabel: 'Modelo afectado',
  planPreviewReviewMaterialization: 'Revisar materialización',
  planPreviewAffectedModelMessageTemplate: 'Modelo «{name}». {message}',
  planPreviewTechnicalDetailsLabel: 'Detalles técnicos',
  planPreviewPlanInvalidTitle: 'Vista previa de ejecución no ejecutable',
  planPreviewPlanInvalidDescription:
    'La vista previa persistida no ha superado la validación del motor de ejecución.',
  planPreviewUnknownCodeMessage:
    'La vista previa de ejecución ha sido rechazada. Revisa el código técnico.',
  planPreviewCodeLabel: 'Código técnico',
  planPreviewCauseLabel: 'Causa',
  planPreviewReasonLabel: 'Motivo',
  planPreviewCloseLabel: 'Cerrar',
  planPreviewDecisionsTitle: 'Decisiones de ejecución',
  planPreviewDecisionsCaption:
    'Decisiones del planificador persistidas con esta vista previa inmutable.',
  planPreviewDecisionSubjectLabel: 'Sujeto',
  planPreviewDecisionStatusLabel: 'Decisión',
  planPreviewDecisionReasonLabel: 'Motivo del planificador',
  planPreviewDecisionIncludedLabel: 'Alcance incluido',
  planPreviewDecisionExcludedLabel: 'Alcance excluido',
  planPreviewDecisionRunLabel: 'Ejecutar',
  planPreviewDecisionSkipLabel: 'Omitir',
  planPreviewDecisionPartialLabel: 'Parcial',
  planPreviewDecisionSelectedRootReason: 'Raíz de ejecución seleccionada explícitamente.',
  planPreviewDecisionSelectedClosureReason:
    'Dependencia incluida por el cierre de ejecución seleccionado.',
  planPreviewDecisionOutsideClosureReason: 'Fuera del cierre de ejecución seleccionado.',
  planPreviewDecisionBoundedSelectionReason:
    'El alcance de ejecución seleccionado incluye solo una parte del grafo.',
  runStartedMessage: 'Ejecución iniciada',
  runStartingMessage: 'Iniciando ejecución…',
  runReceiptUnavailableMessage:
    'No llegó el recibo. Recupera esta solicitud para encontrar su ejecución.',
  planStatusPreviewRequiredMessage:
    'Prepara la vista previa para confirmar el destino antes de ejecutar.',
  planStatusPreviewNotAlignedMessage:
    'Execution Preview no esta alineado con la referencia de Execution Preview activa. Previsualiza la ejecucion otra vez antes de arrancar.',
  planStatusPreviewNotPersistedMessage:
    'Execution Preview no esta persistido. Previsualiza la ejecucion para crear un preview persistido.',
  planStatusPreviewReadyMessage: 'La vista previa actual está lista para iniciar.',
  operationalDrawerTitle: 'Operaciones del Flow',
  operationalDrawerSemanticTopologyMismatchTitle: 'Composición semántica pendiente',
  operationalDrawerSemanticTopologyMismatchMessage:
    '{transformName} tiene {connectedInputCount} entradas conectadas que ya no coinciden con su semántica guardada. Define la nueva composición para sustituirla.',
  operationalDrawerProblemsAriaLabel: 'Problemas del Flow',
  operationalDrawerNoProblemsMessage: 'No hay problemas actuales en el Flow.',
  operationalDrawerPreviewAction: 'Preparar vista previa',
  operationalDrawerDataAriaLabel: 'Muestra de datos del origen',
  operationalDrawerDataIdleMessage: 'Pulsa «Ver muestra» en una tarjeta para consultar sus datos.',
  operationalDrawerDataLoadingTemplate: 'Cargando una muestra de datos de {nodeName}…',
  operationalDrawerDataEmptyTemplate: '{nodeName} no ha devuelto filas.',
  operationalDrawerDataConnectionNotFoundTemplate:
    'La conexión gobernada de {nodeName} ya no está disponible.',
  operationalDrawerDataSourceObjectNotFoundTemplate:
    'El objeto de origen de {nodeName} ya no está disponible.',
  operationalDrawerDataUnavailableTemplate: 'No se ha podido leer la muestra de {nodeName}.',
  operationalDrawerDataUnknownErrorTemplate: 'No se ha podido cargar la muestra de {nodeName}.',
  operationalDrawerDataCaptionTemplate: 'Muestra de datos de {nodeName}',
  operationalDrawerDataNullValue: 'NULO',
  operationalDrawerDataRefreshAction: 'Actualizar',
  operationalDrawerDataQueriedAtLabel: 'Consultado a las',
  operationalDrawerDataBoundedLiveTemplate:
    'Hasta {limit} filas · Solo la primera página · Sin orden de filas garantizado. El origen puede haber cambiado desde esta consulta.',
  operationalDrawerTabsAriaLabel: 'Cajón operativo del Flow',
  operationalDrawerInfoSeverity: 'Información',
  operationalDrawerWarningSeverity: 'Advertencia',
  operationalDrawerErrorSeverity: 'Error',
  operationalDrawerPlanIntegrityBlocker: 'Vista previa',
  operationalDrawerCapabilityMismatchBlocker: 'Capacidad incompatible',
  operationalDrawerAuthorizationDeniedBlocker: 'Autorización denegada',
  operationalDrawerDraftSavingBlocker: 'Guardando cambios',
  operationalDrawerDraftUnavailableBlocker: 'Borrador no disponible',
  planStatusRunAuthorizationDeniedMessage:
    'No tienes permiso para ejecutar en este espacio de trabajo.',
  planStatusDraftSavingMessage:
    'Esperando a que termine el guardado de los cambios antes de ejecutar.',
  planStatusDraftUnavailableMessage: 'Resuelve el estado del borrador del Flow antes de ejecutar.',
  selectionRecoveryTitle: 'Qué se va a ejecutar',
  selectionRecoveryReadyStatus: 'lista',
  selectionRecoveryBlockedStatus: 'bloqueada',
  selectionRecoveryRequestedRootsLabel: 'Nodos seleccionados',
  selectionRecoveryUnavailableRootsLabel: 'Nodos que ya no están disponibles',
  selectionRecoveryNonExecutableRootsLabel: 'Nodos que no se pueden ejecutar',
  selectionRecoveryDerivedDependenciesLabel: 'Dependencias incluidas',
  selectionRecoveryAdmittedScopeLabel: 'Nodos que se ejecutarán',
  selectionRecoveryLastPreviewRevisionLabel: 'Última vista previa',
  selectionRecoveryEmptyValue: 'Ninguno',
  selectionRecoveryDiscardUnavailableAction: 'Quitar nodos no disponibles',
  selectionRecoveryUseWorkspaceScopeAction: 'Ejecutar todo el flujo',
  selectionRecoveryRefreshAnalysisAction: 'Volver a comprobar',
  selectionRecoveryRefreshingAnalysisAction: 'Comprobando la selección...',
  selectionRecoveryRefreshFailureMessage: 'No se pudo volver a comprobar la selección.',
  selectionRecoveryProblemSummary: 'No se puede crear la vista previa con la selección actual.',
  selectionRecoveryProblemDetail:
    'Selecciona un modelo, una prueba o una instantánea, o ejecuta todo el flujo. Los orígenes aportan datos, pero no se ejecutan por sí solos.',
  selectionRecoveryBlockerLabel: 'Selección para ejecutar',
  selectionRecoveryDiscardReceiptTemplate:
    'Nodos no disponibles retirados: {affected}. Nodos seleccionados conservados: {retained}.',
  selectionRecoveryWorkspaceReceiptTemplate:
    'Nodos seleccionados sustituidos: {affected} por todo el flujo.',
  selectionRecoveryRefreshReceiptTemplate:
    'Nodos seleccionados conservados: {retained}. Selección comprobada de nuevo.',
} satisfies Partial<CanvasViewCopy>;
