// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';

import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import { sourceOccurrenceCopy } from './relational-source-occurrence/sourceOccurrenceCopy';
import type { CanvasInspectorNodeDraftErrorCode } from './canvasInspectorAuthoringErrorCodes';
import type { CanvasViewCopy } from './canvasCopy.types';
import {
  canvasViewCopy,
  formatCanvasConnectionRejection,
  formatCanvasModelOutputDependencyRejection,
  formatCanvasInspectorNodeDraftError,
  formatCanvasNodeRemovedMessage,
} from './copy';

describe('Model output dependency rejection copy', () => {
  it.each(['en', 'es'])('names the actual consumer and fields in %s', (locale) => {
    const message = formatCanvasModelOutputDependencyRejection(
      {
        outcome: 'rejected',
        reason: 'model_output_required',
        consumer: { nodeId: 'model2', name: 'Model 2' },
        fields: [
          { fieldId: 'stable-order', name: 'order_id' },
          { fieldId: 'stable-amount', name: 'amount' },
        ],
      },
      locale
    );
    expect(message).toContain('Model 2');
    expect(message).toContain('order_id, amount');
    expect(message).not.toContain('stable-order');
    expect(message).not.toContain('{model}');
  });

  it.each(['en', 'es'])(
    'keeps unavailable verification distinct from a known dependency in %s',
    (locale) => {
      expect(
        formatCanvasModelOutputDependencyRejection(
          { outcome: 'rejected', reason: 'model_output_dependency_unavailable' },
          locale
        )
      ).toBe(resolveCanvasViewCopy(locale).modelOutputDependencyUnavailableMessage);
    }
  );
});

const INSPECTOR_DRAFT_ERROR_COPY_KEYS = [
  ['node_name_required', 'inspectorErrorNodeNameRequired'],
  ['dbt_package_required', 'inspectorErrorDbtPackageRequired'],
  ['dbt_source_required', 'inspectorErrorDbtSourceRequired'],
  ['dbt_schema_required', 'inspectorErrorDbtSchemaRequired'],
  ['dbt_table_required', 'inspectorErrorDbtTableRequired'],
  ['dbt_model_name_invalid', 'inspectorErrorDbtModelNameInvalid'],
  ['dbt_materialization_invalid', 'inspectorErrorDbtMaterializationInvalid'],
  ['dbt_test_column_not_declared', 'inspectorErrorDbtTestColumnNotDeclared'],
  ['dvt_schema_required', 'inspectorErrorDvtSchemaRequired'],
  ['dvt_table_required', 'inspectorErrorDvtTableRequired'],
  ['dvt_alias_required', 'inspectorErrorDvtAliasRequired'],
  ['dvt_materialization_invalid', 'inspectorErrorDvtMaterializationInvalid'],
  ['dvt_write_mode_invalid', 'inspectorErrorDvtWriteModeInvalid'],
  ['object_file_storage_uri_invalid', 'inspectorErrorObjectFileStorageUriInvalid'],
  ['object_file_sha256_invalid', 'inspectorErrorObjectFileSha256Invalid'],
  ['object_file_size_invalid', 'inspectorErrorObjectFileSizeInvalid'],
  ['object_file_max_bytes_invalid', 'inspectorErrorObjectFileMaxBytesInvalid'],
  ['object_file_source_credential_ref_invalid', 'inspectorErrorObjectFileSourceCredentialInvalid'],
  ['object_file_target_relation_invalid', 'inspectorErrorObjectFileTargetRelationInvalid'],
  ['object_file_target_credential_ref_invalid', 'inspectorErrorObjectFileTargetCredentialInvalid'],
  ['object_file_column_mapping_invalid', 'inspectorErrorObjectFileColumnMappingInvalid'],
  ['http_json_endpoint_ref_invalid', 'inspectorErrorHttpJsonEndpointRefInvalid'],
  ['http_json_auth_credential_ref_invalid', 'inspectorErrorHttpJsonAuthCredentialRefInvalid'],
  ['http_json_sha256_invalid', 'inspectorErrorHttpJsonSha256Invalid'],
  ['http_json_size_invalid', 'inspectorErrorHttpJsonSizeInvalid'],
  ['http_json_max_bytes_invalid', 'inspectorErrorHttpJsonMaxBytesInvalid'],
  ['http_json_storage_uri_invalid', 'inspectorErrorHttpJsonStorageUriInvalid'],
  [
    'http_json_artifact_credential_ref_invalid',
    'inspectorErrorHttpJsonArtifactCredentialRefInvalid',
  ],
  ['http_json_connect_timeout_invalid', 'inspectorErrorHttpJsonConnectTimeoutInvalid'],
  ['http_json_request_timeout_invalid', 'inspectorErrorHttpJsonRequestTimeoutInvalid'],
  ['http_json_redirect_limit_invalid', 'inspectorErrorHttpJsonRedirectLimitInvalid'],
] as const satisfies readonly (readonly [
  CanvasInspectorNodeDraftErrorCode,
  keyof CanvasViewCopy,
])[];

describe('canvas copy catalog', () => {
  it.each([
    { language: 'en', locales: ['en', 'en-US', 'EN-gb', 'fr-FR', 'unknown'] },
    { language: 'es', locales: ['es', 'es-ES', 'ES-mx'] },
  ])('reuses the $language catalog for repeated and regional lookups', ({ language, locales }) => {
    const catalog = resolveCanvasViewCopy(language);
    for (const locale of locales) {
      expect(resolveCanvasViewCopy(locale)).toBe(catalog);
    }
  });

  it('reads the current language through the same proxy and omitted locale', () => {
    const initialLanguage = useApplicationLanguageStore.getState().language;
    const copy = canvasViewCopy;
    try {
      useApplicationLanguageStore.getState().configureApplicationLanguage('en');
      expect(copy.inspectorDbtPackageLabel).toBe('Package');
      expect(resolveCanvasViewCopy().inspectorDbtPackageLabel).toBe('Package');
      expect(formatCanvasNodeRemovedMessage('Orders')).toBe('Removed Orders from the canvas');
      useApplicationLanguageStore.getState().configureApplicationLanguage('es');
      expect(copy.inspectorDbtPackageLabel).toBe('Paquete');
      expect(resolveCanvasViewCopy().inspectorDbtPackageLabel).toBe('Paquete');
      expect(formatCanvasNodeRemovedMessage('Orders')).toBe('Se quitó Orders del lienzo');
      useApplicationLanguageStore.getState().configureApplicationLanguage('en');
      expect(copy.inspectorDbtPackageLabel).toBe('Package');
      expect(resolveCanvasViewCopy().inspectorDbtPackageLabel).toBe('Package');
    } finally {
      useApplicationLanguageStore.getState().configureApplicationLanguage(initialLanguage);
    }
  });

  it('provides matching message keys and template slots while preserving optional suffixes', () => {
    const english = resolveCanvasViewCopy('en');
    const spanish = resolveCanvasViewCopy('es');
    expect(Object.keys(spanish).sort()).toEqual(Object.keys(english).sort());
    for (const key of Object.keys(english) as (keyof CanvasViewCopy)[]) {
      expect(typeof english[key]).toBe('string');
      expect(typeof spanish[key]).toBe('string');
      expect([...spanish[key].matchAll(/\{([^{}]+)\}/g)].map((match) => match[1]).sort()).toEqual(
        [...english[key].matchAll(/\{([^{}]+)\}/g)].map((match) => match[1]).sort()
      );
    }
    expect(formatCanvasNodeRemovedMessage('Orders', 'en')).toBe('Removed Orders from the canvas');
    expect(formatCanvasNodeRemovedMessage('Orders', 'es')).toBe('Se quitó Orders del lienzo');
  });

  it('localizes data Preview without confusing it with Run', () => {
    expect(resolveCanvasSemanticEditorCopy('es').previewAction).toBe('Ver muestra');
    expect(resolveCanvasSemanticEditorCopy('en').previewAction).toBe('View sample');
  });
  it.each(['en-US', 'es-ES'])(
    'resolves instance copy through the canonical locale catalogs (%s)',
    (locale) => {
      const copy = sourceOccurrenceCopy(locale);
      const catalog = resolveCanvasViewCopy(locale);
      expect(copy.alias).toBe(catalog.sourceOccurrenceAlias);
      expect(copy.duplicate_alias).toBe(catalog.inspectorErrorDvtAliasDuplicate);
      expect(
        Object.values(copy).every((value) => typeof value === 'string' && value.length > 0)
      ).toBe(true);
      expect(sourceOccurrenceCopy('es-ES')).toEqual(sourceOccurrenceCopy('es'));
      expect(sourceOccurrenceCopy('unknown')).toEqual(sourceOccurrenceCopy('en'));
    }
  );
  it('summarizes inherited and declared columns without explanatory prose', () => {
    const englishCopy = resolveCanvasViewCopy('en-US');
    const spanishCopy = resolveCanvasViewCopy('es-ES');

    expect(englishCopy.nodePresentationInheritedColumnsDetailTemplate).toBe(
      'Inherited: {count} · Declared: 0'
    );
    expect(englishCopy.nodePresentationDeclaredColumnsDetailTemplate).toBe(
      'Inherited: 0 · Declared: {count}'
    );
    expect(englishCopy.nodePresentationMixedColumnsDetailTemplate).toBe(
      'Inherited: {available} · Declared: {declared}'
    );
    expect(englishCopy.nodePresentationNoColumnsDetail).toBe('Inherited: 0 · Declared: 0');
    expect(spanishCopy.nodePresentationInheritedColumnsDetailTemplate).toBe(
      'Heredadas: {count} · Declaradas: 0'
    );
    expect(spanishCopy.nodePresentationDeclaredColumnsDetailTemplate).toBe(
      'Heredadas: 0 · Declaradas: {count}'
    );
    expect(spanishCopy.nodePresentationMixedColumnsDetailTemplate).toBe(
      'Heredadas: {available} · Declaradas: {declared}'
    );
    expect(spanishCopy.nodePresentationNoColumnsDetail).toBe('Heredadas: 0 · Declaradas: 0');
  });

  it('describes generated code as a projection without assigning dbt authority', () => {
    const englishCopy = resolveCanvasViewCopy('en-US');
    const spanishCopy = resolveCanvasViewCopy('es-ES');

    expect(englishCopy.nodePresentationGeneratedCodeDetailTemplate).toBe(
      'Generated projection at {path}. The node semantic authority is unchanged.'
    );
    expect(spanishCopy.nodePresentationGeneratedCodeDetailTemplate).toBe(
      'Proyección generada en {path}. La autoridad semántica del nodo no cambia.'
    );
    expect(
      `${englishCopy.nodePresentationGeneratedCodeDetailTemplate} ${spanishCopy.nodePresentationGeneratedCodeDetailTemplate}`
    ).not.toMatch(/dbt|artefacto|artifact/iu);
  });

  it('localizes canonical Substrait provenance and invalid-evidence states', () => {
    const englishCopy = resolveCanvasViewCopy('en-US');
    const spanishCopy = resolveCanvasViewCopy('es-ES');

    expect(englishCopy.nodePresentationCanonicalSubstraitCodeDetailTemplate).toContain('{digest}');
    expect(spanishCopy.nodePresentationCanonicalSubstraitCodeDetailTemplate).toBe(
      'Documento Substrait canónico {schemaVersion} · SHA-256 {digest}'
    );
    expect(spanishCopy.nodePresentationInvalidCanonicalSubstraitCodeMessage).toBe(
      'El documento Substrait canónico no existe o no es válido.'
    );
  });

  it('exposes draft access posture copy in English and Spanish', () => {
    expect(canvasViewCopy.sessionRequiredDraftLabel).toBe('Session required');
    expect(canvasViewCopy.readOnlyDraftLabel).toBe('Read-only draft');
    expect(canvasViewCopy.refreshSessionActionLabel).toBe('Refresh session');
    const spanish = resolveCanvasViewCopy('es');
    expect(spanish.sessionRequiredDraftLabel).toBe('Sesión requerida');
    expect(spanish.refreshSessionActionLabel).toBe('Reintentar acceso');
    expect(spanish.changeScopeActionLabel).toBe('Ir al selector de proyectos');
    expect(spanish.draftSessionRequiredMessage).toContain('vuelve a iniciar sesión');
    expect(spanish.draftForbiddenScopeMessage).toContain('solicita acceso');
    expect(spanish.draftReadOnlyTitle).toBe('Borrador de solo lectura');
  });

  it('resolves Canvas workbench and autosave chrome from one locale catalog', () => {
    const spanishCopy = resolveCanvasViewCopy('es-ES');

    expect(canvasViewCopy.routeNeedsCanvasTitle).toBe('Flow');
    expect(canvasViewCopy.routeNeedsCanvasMessage).toBe(
      'Add sources and build your transformations here.'
    );
    expect(spanishCopy.routeNeedsCanvasTitle).toBe('Flow');
    expect(spanishCopy.routeNeedsCanvasMessage).toBe(
      'Añade fuentes y construye tus transformaciones aquí.'
    );
    expect(spanishCopy.projectCanvasMenuLabel).toBe('Flows');
    expect(spanishCopy.toolbarProjectSnapshotMenuLabel).toBe('Instantáneas del proyecto');
    expect(canvasViewCopy.canvasNodePortTargetLabel).toBe('Connect incoming port');
    expect(canvasViewCopy.canvasNodePortSourceLabel).toBe('Connect outgoing port');
    expect(canvasViewCopy.canvasNodePortCompatibleWithPrefix).toBe('Compatible with');
    expect(canvasViewCopy.canvasNodePortBlockedMessage).toBe(
      'Compatible nodes are blocked by the current graph policy'
    );
    expect(spanishCopy.canvasNodePortTargetLabel).toBe('Conectar puerto de entrada');
    expect(spanishCopy.canvasNodePortSourceLabel).toBe('Conectar puerto de salida');
    expect(spanishCopy.canvasNodePortCompatibleWithPrefix).toBe('Compatible con');
    expect(spanishCopy.canvasNodePortNoCompatibleNodesMessage).toBe(
      'No hay nodos compatibles disponibles'
    );
    expect(spanishCopy.canvasNodePortBlockedMessage).toBe(
      'Los nodos compatibles están bloqueados por la política actual del grafo'
    );
    expect(spanishCopy.canvasAddNodeCatalogSeedDescription).toBe(
      'Agrega un dataset seed estático gestionado por el proyecto.'
    );
    expect(spanishCopy.draftSyncedLabel).toBe('Sincronizado');
    expect(spanishCopy.draftSavedLabel).toBe('Guardado');
    expect(spanishCopy.draftSaveFailedLabel).toBe('Error al guardar');
    expect(canvasViewCopy.selectionRecoveryRequestedRootsLabel).toBe('Selected nodes');
    expect(spanishCopy.selectionRecoveryRequestedRootsLabel).toBe('Nodos seleccionados');
    expect(canvasViewCopy.selectionRecoveryNonExecutableRootsLabel).toBe('Nodes that cannot run');
    expect(spanishCopy.selectionRecoveryNonExecutableRootsLabel).toBe(
      'Nodos que no se pueden ejecutar'
    );
    expect(canvasViewCopy.selectionRecoveryUseWorkspaceScopeAction).toBe('Run entire flow');
    expect(spanishCopy.selectionRecoveryUseWorkspaceScopeAction).toBe('Ejecutar todo el flujo');
    expect(spanishCopy.selectionRecoveryProblemSummary).toBe(
      'No se puede crear la vista previa con la selección actual.'
    );
    expect(spanishCopy.selectionRecoveryProblemDetail).toBe(
      'Selecciona un modelo, una prueba o una instantánea, o ejecuta todo el flujo. Los orígenes aportan datos, pero no se ejecutan por sí solos.'
    );
  });

  it('resolves Canvas Inspector authoring copy in English and Spanish', () => {
    const spanishCopy = resolveCanvasViewCopy('es-ES');

    expect(canvasViewCopy.inspectorDbtPackageLabel).toBe('Package');
    expect(canvasViewCopy.inspectorErrorDbtPackageRequired).toBe('Package is required.');
    expect(canvasViewCopy.inspectorDvtConnectionLabel).toBe('Connection');
    expect(spanishCopy.inspectorDbtPackageLabel).toBe('Paquete');
    expect(spanishCopy.inspectorErrorDbtPackageRequired).toBe('El paquete es obligatorio.');
    expect(spanishCopy.inspectorDvtConnectionLabel).toBe('Conexión');
    expect(spanishCopy.inspectorDvtWriteModeLabel).toBe('Modo de escritura');
    expect(canvasViewCopy.inspectorErrorObjectFileSizeInvalid).toBe(
      'Object size must be a positive integer, no greater than 50000000 bytes, and no greater than maximum size.'
    );
    expect(canvasViewCopy.inspectorErrorObjectFileMaxBytesInvalid).toBe(
      'Maximum size must be a positive integer, no greater than 50000000 bytes, and at least object size.'
    );
    expect(spanishCopy.inspectorErrorObjectFileSizeInvalid).toBe(
      'El tamaño del objeto debe ser un número entero positivo, no superar 50000000 bytes y no superar el tamaño máximo.'
    );
    expect(spanishCopy.inspectorErrorObjectFileMaxBytesInvalid).toBe(
      'El tamaño máximo debe ser un número entero positivo, no superar 50000000 bytes y ser al menos el tamaño del objeto.'
    );
    expect(canvasViewCopy.inspectorErrorHttpJsonSizeInvalid).toBe(
      'Expected size must be a positive integer, no greater than 50000000 bytes, and no greater than maximum size.'
    );
    expect(spanishCopy.inspectorErrorHttpJsonSizeInvalid).toBe(
      'El tamaño esperado debe ser un número entero positivo, no superar 50000000 bytes y no superar el tamaño máximo.'
    );
    expect(canvasViewCopy.inspectorErrorHttpJsonMaxBytesInvalid).toBe(
      'Maximum size must be a positive integer, no greater than 50000000 bytes, and not smaller than expected size.'
    );
    expect(spanishCopy.inspectorErrorHttpJsonMaxBytesInvalid).toBe(
      'El tamaño máximo debe ser un número entero positivo, no superar 50000000 bytes y no ser inferior al tamaño esperado.'
    );
    expect(canvasViewCopy.inspectorErrorHttpJsonConnectTimeoutInvalid).toBe(
      'Connection timeout must be an integer between 100 and 30000 ms and not exceed request timeout.'
    );
    expect(canvasViewCopy.inspectorErrorHttpJsonRequestTimeoutInvalid).toBe(
      'Request timeout must be an integer between 100 and 60000 ms.'
    );
    expect(spanishCopy.inspectorErrorHttpJsonConnectTimeoutInvalid).toBe(
      'El tiempo de conexión debe ser un número entero entre 100 y 30000 ms y no superar el tiempo total.'
    );
    expect(spanishCopy.inspectorErrorHttpJsonRequestTimeoutInvalid).toBe(
      'El tiempo total debe ser un número entero entre 100 y 60000 ms.'
    );
    expect(canvasViewCopy.inspectorErrorHttpJsonStorageUriInvalid).toBe(
      'Use s3://<bucket>/tenants/<tenant>/<sha256> for the immutable artifact.'
    );
    expect(spanishCopy.inspectorErrorHttpJsonStorageUriInvalid).toBe(
      'Usa s3://<bucket>/tenants/<tenant>/<sha256> para el artefacto inmutable.'
    );

    expect(
      [canvasViewCopy.inspectorDvtConnectionLabel, spanishCopy.inspectorDvtConnectionLabel].join(
        ' '
      )
    ).not.toMatch(/PostgreSQL/iu);
  });

  it('formats Canvas Inspector authoring validation errors from locale copy', () => {
    const englishCopy = resolveCanvasViewCopy('en-US');
    const spanishCopy = resolveCanvasViewCopy('es-ES');
    const coveredErrorCodes = new Set<CanvasInspectorNodeDraftErrorCode>();

    for (const [errorCode, copyKey] of INSPECTOR_DRAFT_ERROR_COPY_KEYS) {
      coveredErrorCodes.add(errorCode);
      expect(formatCanvasInspectorNodeDraftError(errorCode, englishCopy)).toBe(
        englishCopy[copyKey]
      );
      expect(formatCanvasInspectorNodeDraftError(errorCode, spanishCopy)).toBe(
        spanishCopy[copyKey]
      );
    }

    expect(coveredErrorCodes.size).toBe(INSPECTOR_DRAFT_ERROR_COPY_KEYS.length);
  });

  it('formats a missing plugin connection policy from locale copy', () => {
    const rejection = { code: 'plugin_policy_missing', pluginId: 'dbt' } as const;

    expect(formatCanvasConnectionRejection(rejection, 'en-US')).toBe(
      'Connection policy is unavailable for plugin dbt.'
    );
    expect(formatCanvasConnectionRejection(rejection, 'es-ES')).toBe(
      'La política de conexiones no está disponible para el plugin dbt.'
    );
  });
});
