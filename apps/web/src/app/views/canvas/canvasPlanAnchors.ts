/** Visit the function and relation references in a Canvas Substrait plan. */
import type { DescField } from '@bufbuild/protobuf';
import { isReflectMessage, reflect, type ReflectMessage } from '@bufbuild/protobuf/reflect';
import { PlanSchema, type Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';

type AnchorKind = 'function' | 'relation';
type AnchorVisitor = (kind: AnchorKind, value: number) => number | void;

function anchorKind(field: DescField, typeName: string): AnchorKind | undefined {
  if (field.name === 'function_reference') return 'function';
  if (typeName === 'substrait.RelCommon' && field.name === 'rel_anchor') return 'relation';
  return undefined;
}

function childMessages(message: ReflectMessage, field: DescField): Iterable<unknown> {
  if (!message.isSet(field)) return [];
  switch (field.fieldKind) {
    case 'message':
      return [message.get(field)];
    case 'list':
      return field.listKind === 'message' ? message.get(field) : [];
    case 'map':
      return field.mapKind === 'message' ? message.get(field).values() : [];
    default:
      return [];
  }
}

function visitMessage(message: unknown, visit: AnchorVisitor): void {
  if (!isReflectMessage(message)) throw new Error('Expected a typed Canvas plan message.');
  for (const field of message.fields) {
    if (field.fieldKind !== 'scalar') {
      for (const child of childMessages(message, field)) visitMessage(child, visit);
      continue;
    }
    const kind = anchorKind(field, message.desc.typeName);
    if (kind === undefined) continue;
    const replacement = visit(kind, Number(message.get(field)));
    if (replacement !== undefined) message.set(field, replacement);
  }
}

/** Returning a new anchor rewrites that reference. Returning nothing leaves it in place. */
export function visitCanvasPlanAnchors(plan: Plan, visit: AnchorVisitor): void {
  visitMessage(reflect(PlanSchema, plan), visit);
}
