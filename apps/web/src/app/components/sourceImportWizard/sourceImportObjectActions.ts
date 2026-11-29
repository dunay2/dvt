/** Apply check and focus changes to objects, schemas and databases in the active discovery result. */
import { buildSourceObjectIdentityKey, isSourceObjectImportable } from './sourceImportCatalogModel';
import {
  toggleSourceImportSchemaSelection,
  toggleSourceImportDatabaseSelection,
} from './sourceImportWizardModel';
import type {
  SourceImportSchemaIdentity,
  SourceImportDatabaseIdentity,
  SelectableSourceObject,
} from './types';
import type { SourceImportSession } from './useSourceImportSession';

export function sourceImportObjectActions(
  setState: SourceImportSession['setState'],
  bindingLocked: boolean
) {
  const toggleSourceObject = (index: number) => {
    setState((prev) => {
      const sourceObject = prev.sourceObjects[index];
      if (sourceObject == null || !isSourceObjectImportable(sourceObject)) {
        return prev;
      }

      if (bindingLocked) {
        return { ...prev, activeSourceObjectKey: buildSourceObjectIdentityKey(sourceObject) };
      }

      return {
        ...prev,
        sourceObjects: prev.sourceObjects.map((candidate, candidateIndex) =>
          candidateIndex === index ? { ...candidate, selected: !candidate.selected } : candidate
        ),
        activeSourceObjectKey: buildSourceObjectIdentityKey(sourceObject),
      };
    });
  };

  const activateSourceObject = (index: number) => {
    setState((prev) => ({
      ...prev,
      activeSourceObjectKey: prev.sourceObjects[index]
        ? buildSourceObjectIdentityKey(prev.sourceObjects[index])
        : null,
    }));
  };

  function toggleGroup(
    select: (
      objects: SelectableSourceObject[]
    ) => ReturnType<typeof toggleSourceImportSchemaSelection>
  ) {
    if (!bindingLocked)
      setState((previous) => ({ ...previous, ...select(previous.sourceObjects) }));
  }
  return {
    activateSourceObject,
    toggleSourceObject,
    toggleDatabase: (database: SourceImportDatabaseIdentity) =>
      toggleGroup((objects) => toggleSourceImportDatabaseSelection(objects, database)),
    toggleSchema: (schema: SourceImportSchemaIdentity) =>
      toggleGroup((objects) => toggleSourceImportSchemaSelection(objects, schema)),
  };
}
