/**
 * Require an exact file selector before addressing a model or a physical source.
 * @baseline ADR-0060: The dbt manifest owns resource identity.
 * @baseline ADR-0003: The engine executes the admitted selection.
 * @decision Require exact file, package and resource identity for a model or source selector.
 * @version 1.0.0
 */
import type { DbtStepSelector } from './DbtStepSelector.v1.js';

export function isExactDbtSourceSelector({ uniqueId, selector }: DbtStepSelector): boolean {
  const match = /^source\.([\w-]+)\.([\w-]+)\.([\w-]+)$/u.exec(uniqueId ?? '');
  if (!match) return false;
  const [, pkg, source, name] = match;
  const prefix = 'package:' + pkg + ',resource_type:source,file:';
  if (!selector.startsWith(prefix)) return false;
  const [file, logical, extra] = selector.slice(prefix.length).split(',source:');
  return (
    extra === undefined &&
    /^[\w-][\w.-]*\.ya?ml$/u.test(file ?? '') &&
    logical === source + '.' + name
  );
}

export function isExactDbtModelSelector({ uniqueId, selector }: DbtStepSelector): boolean {
  const match = /^model\.([\w-]+)\.([\w-]+)(\.v[\w-]+)?$/u.exec(uniqueId ?? '');
  if (!match) return false;
  const [, pkg, name, version] = match;
  const prefix = 'package:' + pkg + ',resource_type:model,file:';
  if (!selector.startsWith(prefix)) return false;
  const [file, fqn, extra] = selector.slice(prefix.length).split(',fqn:');
  if (extra !== undefined || !fqn) return false;
  if (!/^[\w-][\w.-]*\.sql$/u.test(file ?? '')) return false;
  if (!fqn.startsWith(pkg + '.')) return false;
  if (!fqn.split('.').every((part) => /^[\w-]+$/u.test(part))) return false;
  return fqn.endsWith('.' + name + (version ?? ''));
}
