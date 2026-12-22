/** Text for project removal actions and their operation history. */
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';

const es = {
  cancel: 'Cancelar',
  confirm: 'Eliminar',
  failed: 'No se pudo eliminar el objeto. Comprueba los permisos y la revisión guardada.',
  pending: 'Aplica o descarta los cambios pendientes antes de eliminar.',
  removing: 'Eliminando…',
  flow: {
    action: (name: string) => 'Eliminar el Flow «' + name + '»',
    description: (count: number, next: string) =>
      'Se retirará del proyecto este Flow con ' +
      count +
      (count === 1 ? ' objeto.' : ' objetos.') +
      ' Se abrirá «' +
      next +
      '».',
    last: 'El proyecto debe conservar al menos un Flow.',
    dependency: 'Otro Flow necesita un objeto de este Flow.',
    warehouse: 'Se retirarán las declaraciones de fuentes generadas que dejen de usarse.',
    success: 'Flow eliminado del proyecto.',
    error: 'No se ha podido confirmar la eliminación del Flow.',
  },
  definition: {
    model: (name: string) => 'Eliminar el modelo «' + name + '»',
    source: (name: string) => 'Eliminar la fuente «' + name + '»',
    description: (flow: string) =>
      'Se eliminará este objeto del proyecto en el Flow «' + flow + '».',
    connections: (count: number) =>
      count === 1
        ? 'Se quitará 1 conexión de entrada.'
        : 'Se quitarán ' + count + ' conexiones de entrada.',
    dependency: (name: string) => 'En uso por «' + name + '».',
    unreadable: 'No se han podido comprobar las dependencias del proyecto.',
    success: 'Objeto eliminado del proyecto.',
    error: 'No se ha podido confirmar la eliminación del objeto.',
  },
  preserved: 'Se conservan las tablas de la base de datos y el historial de Git.',
};
const en: typeof es = {
  cancel: 'Cancel',
  confirm: 'Delete',
  failed: 'Could not delete the object. Check permissions and the saved revision.',
  pending: 'Apply or discard pending changes before deleting.',
  removing: 'Deleting…',
  flow: {
    action: (name) => 'Delete Flow “' + name + '”',
    description: (count, next) =>
      'This Flow with ' +
      count +
      (count === 1 ? ' object' : ' objects') +
      ' will be removed from the project. “' +
      next +
      '” will open.',
    last: 'Keep at least one Flow in this project.',
    dependency: 'Another Flow depends on an object in this Flow.',
    warehouse: 'Generated source declarations that are no longer used will be removed.',
    success: 'Flow removed from the project.',
    error: 'Could not confirm Flow deletion.',
  },
  definition: {
    model: (name) => 'Delete model “' + name + '”',
    source: (name) => 'Delete source “' + name + '”',
    description: (flow) => 'This object will be deleted from the project in Flow “' + flow + '”.',
    connections: (count) =>
      count === 1
        ? '1 incoming connection will be removed.'
        : count + ' incoming connections will be removed.',
    dependency: (name) => 'Used by “' + name + '”.',
    unreadable: 'Project dependencies could not be verified.',
    success: 'Object deleted from the project.',
    error: 'Could not confirm project object deletion.',
  },
  preserved: 'Database tables and Git history are preserved.',
};

export function useProjectDeletionCopy(): typeof es {
  return useApplicationLanguageStore((state) => (state.language === 'es' ? es : en));
}
