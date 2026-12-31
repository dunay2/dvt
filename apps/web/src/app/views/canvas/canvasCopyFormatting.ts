import type { CanvasConnectionRejection } from './canvasConnectionAggregate';
import type { CanvasInspectorNodeDraftErrorCode } from './canvasInspectorAuthoringErrorCodes';
import type { CanvasDisabledCapability, CanvasViewCopy } from './canvasCopy.types';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';
import type { CanvasModelOutputDependencyRejection } from './canvasModelOutputDependencyPolicy';

export function formatCanvasModelOutputDependencyRejection(
  rejection: CanvasModelOutputDependencyRejection,
  locale?: string
): string {
  const copy = resolveCanvasViewCopy(locale);
  if (rejection.reason === 'model_output_dependency_unavailable')
    return copy.modelOutputDependencyUnavailableMessage;
  return formatCanvasCopyTemplate(copy.modelOutputRequiredTemplate, {
    model: rejection.consumer.name,
    fields: rejection.fields.map((field) => field.name).join(', '),
  });
}

export function formatCanvasCopyTemplate(
  template: string,
  values: Readonly<Record<string, string>>
): string {
  return Object.entries(values).reduce(
    (resolved, [key, value]) => resolved.replaceAll(`{${key}}`, value),
    template
  );
}

function resolveCanvasDisabledCapabilityLabel(
  capability: CanvasDisabledCapability,
  copy: CanvasViewCopy
): string {
  switch (capability) {
    case 'plan_preview':
      return copy.capabilityPlanPreview;
    case 'run_start':
      return copy.capabilityRunStart;
    case 'graph_edits':
      return copy.capabilityGraphEdits;
  }
}

function formatCanvasCapabilityList(
  capabilities: readonly CanvasDisabledCapability[],
  copy: CanvasViewCopy
): string {
  const labels = capabilities.map((capability) =>
    resolveCanvasDisabledCapabilityLabel(capability, copy)
  );

  if (labels.length === 0) {
    return '';
  }

  if (labels.length === 1) {
    return labels[0] ?? '';
  }

  if (labels.length === 2) {
    return `${labels[0]} ${copy.conjunctionAnd} ${labels[1]}`;
  }

  return `${labels.slice(0, -1).join(', ')}, ${copy.serialConjunctionAnd} ${labels.at(-1)}`;
}

export function formatCanvasLimitedAccessMessage(
  capabilities: readonly CanvasDisabledCapability[],
  locale?: string
): string {
  const copy = resolveCanvasViewCopy(locale);
  const capabilityList = formatCanvasCapabilityList(capabilities, copy);
  const suffix =
    capabilities.length === 1
      ? copy.limitedAccessSingularMessageSuffix
      : copy.limitedAccessPluralMessageSuffix;

  return `${copy.limitedAccessMessagePrefix}${capabilityList}${suffix}`;
}

function localizedCanvasMessage(format: (copy: CanvasViewCopy, value: string) => string) {
  return (value: string, locale?: string) => format(resolveCanvasViewCopy(locale), value);
}

export const formatCanvasNodeAddedMessage = localizedCanvasMessage((copy, name) =>
  `${copy.nodeAddedPrefix} ${name} ${copy.nodeAddedSuffix}`.trim()
);
export const formatCanvasNodeRemovedMessage = localizedCanvasMessage((copy, name) =>
  `${copy.nodeRemovedPrefix} ${name} ${copy.nodeRemovedSuffix}`.trim()
);
export const formatUnsupportedCanvasKindMessage = localizedCanvasMessage(
  (copy, kind) =>
    `${copy.unsupportedCanvasKindMessagePrefix}"${kind}"${copy.unsupportedCanvasKindMessageSuffix}`
);
export const formatDisabledCanvasPluginMessage = localizedCanvasMessage(
  (copy, kind) =>
    `${copy.disabledCanvasPluginMessagePrefix}"${kind}"${copy.disabledCanvasPluginMessageSuffix}`
);

const inspectorErrorMessages = {
  node_name_required: 'inspectorErrorNodeNameRequired',
  node_name_invalid: 'inspectorErrorNodeNameInvalid',
  node_name_too_long: 'inspectorErrorNodeNameTooLong',
  node_description_invalid: 'inspectorErrorNodeDescriptionInvalid',
  node_description_too_long: 'inspectorErrorNodeDescriptionTooLong',
  node_tag_too_long: 'inspectorErrorNodeTagTooLong',
  node_tags_invalid: 'inspectorErrorNodeTagsInvalid',
  dbt_package_required: 'inspectorErrorDbtPackageRequired',
  dbt_source_required: 'inspectorErrorDbtSourceRequired',
  dbt_schema_required: 'inspectorErrorDbtSchemaRequired',
  dbt_table_required: 'inspectorErrorDbtTableRequired',
  dbt_model_name_invalid: 'inspectorErrorDbtModelNameInvalid',
  dbt_materialization_invalid: 'inspectorErrorDbtMaterializationInvalid',
  dbt_test_type_invalid: 'inspectorErrorDbtTestTypeInvalid',
  dbt_test_target_required: 'inspectorErrorDbtTestTargetRequired',
  dbt_test_column_invalid: 'inspectorErrorDbtTestColumnInvalid',
  dbt_test_column_not_declared: 'inspectorErrorDbtTestColumnNotDeclared',
  dbt_test_severity_invalid: 'inspectorErrorDbtTestSeverityInvalid',
  dvt_schema_required: 'inspectorErrorDvtSchemaRequired',
  dvt_table_required: 'inspectorErrorDvtTableRequired',
  dvt_alias_required: 'inspectorErrorDvtAliasRequired',
  dvt_alias_duplicate: 'inspectorErrorDvtAliasDuplicate',
  dvt_semantic_field_invalid: 'inspectorErrorDvtSemanticFieldInvalid',
  dvt_identifier_invalid: 'inspectorErrorDvtIdentifierInvalid',
  dvt_identifier_too_long: 'inspectorErrorDvtIdentifierTooLong',
  dvt_identifier_whitespace: 'inspectorErrorDvtIdentifierWhitespace',
  dvt_connection_required: 'inspectorErrorDvtConnectionRequired',
  dvt_visual_recipe_invalid: 'inspectorErrorDvtVisualRecipeInvalid',
  dvt_materialization_invalid: 'inspectorErrorDvtMaterializationInvalid',
  dvt_write_mode_invalid: 'inspectorErrorDvtWriteModeInvalid',
  dvt_relational_authoring_draft_invalid: 'inspectorErrorDvtVisualRecipeInvalid',
  object_file_storage_uri_invalid: 'inspectorErrorObjectFileStorageUriInvalid',
  object_file_sha256_invalid: 'inspectorErrorObjectFileSha256Invalid',
  object_file_size_invalid: 'inspectorErrorObjectFileSizeInvalid',
  object_file_max_bytes_invalid: 'inspectorErrorObjectFileMaxBytesInvalid',
  object_file_source_credential_ref_invalid: 'inspectorErrorObjectFileSourceCredentialInvalid',
  object_file_target_relation_invalid: 'inspectorErrorObjectFileTargetRelationInvalid',
  object_file_target_credential_ref_invalid: 'inspectorErrorObjectFileTargetCredentialInvalid',
  object_file_column_mapping_invalid: 'inspectorErrorObjectFileColumnMappingInvalid',
  http_json_endpoint_ref_invalid: 'inspectorErrorHttpJsonEndpointRefInvalid',
  http_json_auth_credential_ref_invalid: 'inspectorErrorHttpJsonAuthCredentialRefInvalid',
  http_json_sha256_invalid: 'inspectorErrorHttpJsonSha256Invalid',
  http_json_size_invalid: 'inspectorErrorHttpJsonSizeInvalid',
  http_json_max_bytes_invalid: 'inspectorErrorHttpJsonMaxBytesInvalid',
  http_json_storage_uri_invalid: 'inspectorErrorHttpJsonStorageUriInvalid',
  http_json_artifact_credential_ref_invalid: 'inspectorErrorHttpJsonArtifactCredentialRefInvalid',
  http_json_connect_timeout_invalid: 'inspectorErrorHttpJsonConnectTimeoutInvalid',
  http_json_request_timeout_invalid: 'inspectorErrorHttpJsonRequestTimeoutInvalid',
  http_json_redirect_limit_invalid: 'inspectorErrorHttpJsonRedirectLimitInvalid',
} as const satisfies Record<CanvasInspectorNodeDraftErrorCode, keyof CanvasViewCopy>;

export function formatCanvasInspectorNodeDraftError(
  errorCode: CanvasInspectorNodeDraftErrorCode,
  copy: CanvasViewCopy
): string {
  return copy[inspectorErrorMessages[errorCode]];
}

const connectionMessages = {
  graph_changed: 'connectionGraphChangedMessage',
  connection_incomplete: 'connectionIncompleteMessage',
  node_not_found_in_graph: 'nodeNotFoundInGraphMessage',
  self_connection: 'connectionSelfNotAllowedMessage',
  duplicate_edge: 'connectionAlreadyExistsMessage',
  cycle_detected: 'connectionCycleDetectedMessage',
} as const satisfies Partial<Record<CanvasConnectionRejection['code'], keyof CanvasViewCopy>>;

export function formatCanvasConnectionRejection(
  rejection: CanvasConnectionRejection,
  locale?: string
): string {
  const copy = resolveCanvasViewCopy(locale);

  switch (rejection.code) {
    case 'plugin_policy_missing':
      return formatCanvasCopyTemplate(copy.connectionPluginPolicyUnavailableTemplate, {
        plugin: rejection.pluginId,
      });
    case 'plugin_rule_blocked':
      return rejection.reason ?? copy.connectionPluginRuleBlockedFallbackMessage;
    case 'cross_plugin_bridge_missing':
      return `${copy.connectionCrossPluginBridgeMissingPrefix} ${rejection.sourcePluginId} (${rejection.sourceRole}) ${copy.conjunctionAnd} ${rejection.targetPluginId} (${rejection.targetRole}).`;
    default:
      return copy[connectionMessages[rejection.code]];
  }
}
