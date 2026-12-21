/** Normalize and check the visible identity without inspecting a plugin's semantic document. */
import {
  CANVAS_AUTHORING_FIELD_LIMITS_V1,
  CanvasDescriptionV1Schema,
  CanvasHumanNameV1Schema,
  CanvasTagsV1Schema,
  countUnicodeCodePoints,
  isWellFormedCanvasText,
} from '@dvt/contracts';
import type { CanonicalNode } from '../../types/canonical';
import type {
  CanvasInspectorNodeDraft,
  CanvasInspectorNodeDraftErrors,
} from './canvasInspectorAuthoring.types';
import { isCanvasModelIconAllowed, readCanvasModelIconPreference } from './canvasModelIdentity';
import { areInspectorValuesEqual } from './canvasInspectorDraftComparison';

type Details = Pick<CanvasInspectorNodeDraft, 'name' | 'description' | 'tags' | 'modelIcon'>;
type Problem = CanvasInspectorNodeDraftErrors | undefined;
function normalizeNodeName(value: string): string {
  return value.trim();
}

function normalizeNodeDescription(value: string): string | undefined {
  return value.trim().length === 0 ? undefined : value;
}

function normalizeNodeTags(tags: readonly string[]): string[] {
  return tags.map((tag) => tag.trim()).filter((tag) => tag.length > 0);
}

export function readInspectorMetadata(node: CanonicalNode): Details {
  const icon = readCanvasModelIconPreference(node);
  return {
    name: node.name,
    description: node.description ?? '',
    tags: normalizeNodeTags(node.tags),
    ...(icon === 'auto' ? {} : { modelIcon: icon }),
  };
}

export function normalizedInspectorMetadata(draft: Details) {
  return {
    name: normalizeNodeName(draft.name),
    description: normalizeNodeDescription(draft.description),
    tags: normalizeNodeTags(draft.tags),
  };
}

export function metadataChanged(node: CanonicalNode, original: Details, draft: Details): boolean {
  const { name, description, tags } = normalizedInspectorMetadata(draft);
  return (
    node.name !== name ||
    (node.description ?? undefined) !== description ||
    !areInspectorValuesEqual(original.tags, tags) ||
    (original.modelIcon ?? 'auto') !== (draft.modelIcon ?? 'auto')
  );
}

function checkName(draft: Details): Problem {
  const normalizedName = normalizeNodeName(draft.name);
  if (normalizedName.length === 0) {
    return {
      name: 'node_name_required',
    };
  }
  if (!isWellFormedCanvasText(normalizedName)) {
    return { name: 'node_name_invalid' };
  }
  if (!CanvasHumanNameV1Schema.safeParse(normalizedName).success) {
    return { name: 'node_name_too_long' };
  }
}

function checkDescription(draft: Details): Problem {
  const normalizedDescription = normalizeNodeDescription(draft.description);
  if (normalizedDescription != null && !isWellFormedCanvasText(normalizedDescription)) {
    return { description: 'node_description_invalid' };
  }
  if (
    normalizedDescription != null &&
    !CanvasDescriptionV1Schema.safeParse(normalizedDescription).success
  ) {
    return { description: 'node_description_too_long' };
  }
}

function checkTags(draft: Details): Problem {
  const normalizedTags = normalizeNodeTags(draft.tags);
  if (normalizedTags.some((tag) => !isWellFormedCanvasText(tag))) {
    return { tags: 'node_tags_invalid' };
  }
  if (
    normalizedTags.some(
      (tag) => countUnicodeCodePoints(tag) > CANVAS_AUTHORING_FIELD_LIMITS_V1.tagCodePoints
    )
  ) {
    return { tags: 'node_tag_too_long' };
  }
  if (!CanvasTagsV1Schema.safeParse(normalizedTags).success) {
    return { tags: 'node_tags_invalid' };
  }
}

export function validateInspectorMetadata(draft: Details, node?: CanonicalNode): Problem {
  const icon = draft.modelIcon;
  if (icon != null && icon !== 'auto') {
    if (!node || !isCanvasModelIconAllowed(node, icon))
      return { modelIcon: 'node_icon_incompatible' };
  }
  return checkName(draft) ?? checkDescription(draft) ?? checkTags(draft);
}
