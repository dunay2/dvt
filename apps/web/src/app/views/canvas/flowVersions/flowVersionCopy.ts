/** Text shared by the Flow row, save prompt and read-only review. */
import type { ApplicationLanguage } from '../../../stores/applicationLanguageStore';
import { modelVersionCopy } from '../modelVersions/modelVersionCopy';

const labels = {
  es: {
    save: 'Guardar Flow',
    log: 'Versiones Git',
    publish: 'Crear commit en Git',
    close: 'Cerrar',
    discard: 'Descartar',
    saveInfo:
      'Se guardan los nodos, las conexiones, las posiciones, el zoom y las opciones de este Flow en el proyecto.',
    choose: 'Revisar una versión no modifica el proyecto. Elige «Sustituir Flow» para aplicarla.',
    open: 'Abrir versión',
    saved: 'Flow guardado en el proyecto.',
    committed: 'Flow guardado en el proyecto y en Git.',
    same: 'Flow guardado en el proyecto. El contenido ya estaba en Git.',
    partial: 'Flow guardado en el proyecto. No se pudo confirmar el commit en Git.',
    retry: 'Reintentar commit',
    failed:
      'No se pudo guardar el Flow. Comprueba los cambios pendientes, los permisos y las dependencias del proyecto.',
    readOnly: 'Solo lectura',
    replace: 'Sustituir Flow',
    confirm: 'Confirmar sustitución',
    warn: 'Esta versión sustituirá el grafo, la disposición y las reglas y etapas de publicación de este Flow. Los demás Flows se conservarán.',
    restored: 'Se ha recuperado el Flow en el proyecto.',
    blocked: 'Guarda o descarta los cambios pendientes antes de sustituir el Flow.',
    nodes: 'Nodos',
    edges: 'Conexiones',
    compact: 'Tarjetas compactas',
    expanded: 'Tarjetas desplegadas',
    emptyGraph: 'Esta revisión no tiene tarjetas visibles.',
    graph: 'Grafo de la revisión',
    details: 'Nodos y conexiones',
    zoom: 'Zoom guardado',
  },
  en: {
    save: 'Save Flow',
    log: 'Git versions',
    publish: 'Create Git commit',
    close: 'Close',
    discard: 'Discard',
    saveInfo:
      'Save the nodes, connections, positions, zoom and options for this Flow in the project.',
    choose: 'Reviewing a version leaves the project unchanged. Choose “Replace Flow” to apply it.',
    open: 'Open version',
    saved: 'Flow saved to the project.',
    committed: 'Flow saved to the project and Git.',
    same: 'Flow saved to the project. Its content was already in Git.',
    partial: 'Flow saved to the project. The Git commit could not be confirmed.',
    retry: 'Retry commit',
    failed:
      'The Flow could not be saved. Check pending changes, permissions and project dependencies.',
    readOnly: 'Read only',
    replace: 'Replace Flow',
    confirm: 'Confirm replacement',
    warn: 'This revision will replace the graph, layout, publication requirements and stages of this Flow. All other Flows will be preserved.',
    restored: 'Flow restored in the project.',
    blocked: 'Save or discard pending changes before replacing the Flow.',
    nodes: 'Nodes',
    edges: 'Connections',
    compact: 'Compact cards',
    expanded: 'Expanded cards',
    emptyGraph: 'There are no visible cards in this revision.',
    graph: 'Revision graph',
    details: 'Nodes and connections',
    zoom: 'Saved zoom',
  },
};
export function flowVersionCopy(language: ApplicationLanguage) {
  return { ...modelVersionCopy(language), ...labels[language] };
}
export type FlowVersionCopy = ReturnType<typeof flowVersionCopy>;
