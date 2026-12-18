import type { CanvasViewCopy } from './canvasCopy.types';

export const canvasViewRouteCopyEs = {
  dbtFileProject: 'Proyecto dbt gestionado por archivos',
  dbtFileLoading: 'Analizando el proyecto dbt',
  dbtFileLoadingMessage: 'Leyendo los archivos y preparando el grafo de dbt.',
  dbtFileError: 'Grafo de dbt no disponible',
  dbtFileErrorMessage: 'No se pudo cargar el grafo del proyecto dbt.',
  dbtFileReady: 'El grafo del proyecto dbt está listo.',
  dbtFileStale: 'Se muestra el último análisis válido de dbt',
  dbtFileUnavailable: 'El análisis del proyecto dbt no está disponible',
  dbtFileCodeOnly: 'Recursos que se editan en Código',
  dbtFileDiagnostics: 'Diagnósticos de dbt',
  dbtFileDiagnosticCount: 'Diagnósticos',
  routeLoadingTitle: 'Cargando Flow',
  routeLoadingMessage:
    'Cargando los datos del grafo del workspace para la superficie principal de authoring.',
  backendLoadingTitle: 'Comprobando disponibilidad del backend',
  backendLoadingMessage:
    'Flow espera a que terminen las comprobaciones de disponibilidad del backend antes de cargar la superficie de authoring.',
  canvasViewportContextSurfaceLabel: 'Fondo del grafo del Flow',
  canvasCompactCards: 'Compactar tarjetas',
  canvasExpandCards: 'Desplegar tarjetas',
  canvasOverviewInspectOutput: 'Inspeccionar salida',
  canvasPreviewReviewOutputs: 'Ver salidas del Flow',
  canvasContextMenuLabel: 'Acciones del Flow',
  routeNeedsCanvasTitle: 'Flow',
  routeNeedsCanvasMessage: 'Añade fuentes y construye tus transformaciones aquí.',
  routeNeedsCanvasActionLabel: 'Empezar Flow',
  routeNeedsCanvasReadOnlyMessage: 'No tienes permiso para crear el Flow en este proyecto.',
  routeErrorTitle: 'Flow no disponible',
  routeErrorFallbackMessage: 'No se ha podido cargar el grafo del workspace para Flow.',
  routeErrorMessage:
    'Flow no ha podido cargar el grafo actual del workspace. Reintenta cuando el servicio del workspace vuelva a estar disponible.',
  unsupportedCanvasKindMessagePrefix: 'No se puede abrir el Flow guardado de tipo ',
  unsupportedCanvasKindMessageSuffix: ' porque no hay un registro de runtime disponible.',
  disabledCanvasPluginMessagePrefix: 'No se puede abrir el Flow guardado de tipo ',
  disabledCanvasPluginMessageSuffix: ' porque su plugin esta deshabilitado o no disponible.',
  backendBlockedTitle: 'Backend no preparado',
  backendBlockedFallbackMessage:
    'Flow permanece bloqueado hasta que se recupere la disponibilidad del backend.',
  mutationUnavailableMessage: 'La edicion del grafo no esta disponible en este contexto.',
  readOnlyTitle: 'Flow en solo lectura',
  readOnlyMessage:
    'Aqui puedes inspeccionar el grafo y los overlays. Usa un alcance ejecutable del workspace para planificar o ejecutar.',
  limitedAccessTitle: 'Trabajo limitado',
  readOnlyNote: 'Abre un proyecto editable o un alcance de ejecucion para seguir trabajando.',
  readOnlyActionLabel: 'Elegir alcance de ejecucion',
  sessionRequiredDraftLabel: 'Sesion requerida',
  readOnlyDraftLabel: 'Draft en solo lectura',
  forbiddenScopeDraftLabel: 'Acceso al draft denegado',
  draftFormatBlockedLabel: 'Formato de draft bloqueado',
  refreshSessionActionLabel: 'Refrescar sesion',
  changeScopeActionLabel: 'Cambiar scope',
  inspectOnlyActionLabel: 'Solo inspeccionar',
  escalateFormatActionLabel: 'Escalar problema de formato del draft',
  draftSessionRequiredTitle: 'Sesion requerida para acceder al draft',
  draftSessionRequiredMessage:
    'Flow no puede leer el draft protegido porque la sesion actual falta o ha expirado. Refresca la sesion.',
  draftForbiddenScopeTitle: 'El scope del draft esta denegado',
  draftForbiddenScopeMessage:
    'Flow no puede leer este draft del workspace con el tenant, proyecto o permisos actuales. Cambia el scope o solicita acceso.',
  draftReadOnlyTitle: 'El draft esta en solo lectura',
  draftReadOnlyMessage:
    'Flow puede inspeccionar este draft, pero la edicion del grafo, la planificacion y el arranque de ejecuciones estan deshabilitados para el alcance actual. Elige un alcance ejecutable del workspace para trabajar.',
  draftUnsupportedSchemaTitle: 'El formato del draft persistido no es compatible',
  draftUnsupportedSchemaMessage:
    'Flow no puede cargar el draft persistido porque su version de esquema almacenada todavia no es compatible con esta ruta.',
  draftCorruptPayloadTitle: 'El payload del draft persistido esta corrupto',
  draftCorruptPayloadMessage:
    'Flow no puede cargar el draft persistido porque el payload almacenado esta corrupto y falla el contrato gobernado.',
  staleDraftTitle: 'Hay una versión más reciente del borrador',
  staleDraftMessage: 'Revisa los cambios locales antes de recargar la última versión.',
  draftProjectionGapTitle: 'Falta sincronizar el lienzo',
  draftProjectionGapMessage:
    'Aún faltan elementos del borrador guardado. Actualiza el lienzo antes de seguir editando.',
  missingRemoteDraftTitle: 'El draft persistido ya no existe',
  missingRemoteDraftMessage:
    'Flow ha pausado la edicion del draft porque el draft persistido ha desaparecido. Recarga el ultimo draft cuando la autoridad protegida vuelva a estar disponible.',
  reloadLatestDraftLabel: 'Recargar ultimo draft',
} satisfies Partial<CanvasViewCopy>;
