/** Project view labels and safe file operation feedback. */
import type { ApplicationLanguage } from '../../../stores/applicationLanguageStore';
const flowViewCopy = {
  es: {
    title: 'Vistas',
    remove: 'Eliminar vista',
    removeDetail:
      'Se eliminará la vista guardada del proyecto. El Flow, sus modelos y las versiones de Git se conservarán.',
    removed: 'Vista eliminada del proyecto.',
    changed: 'La vista ha cambiado. Ábrela para revisar la última versión antes de eliminarla.',
    save: 'Guardar vista',
    empty: 'Guarda el encuadre actual del Flow.',
    name: 'Nombre de la vista',
    git: 'Crear commit en Git',
    message: 'Mensaje del commit (opcional)',
    history: 'Versiones Git',
    more: 'Ver más',
    open: 'Abrir versión',
    cancel: 'Cancelar',
    retry: 'Reintentar',
    detail:
      'Se guardan el encuadre, las tarjetas y las opciones de vista del Flow en este proyecto.',
    invalid:
      'Usa de 1 a 80 caracteres. Empieza por una letra o un número. Se admiten espacios, guiones y guiones bajos.',
    saved: 'Vista guardada en el proyecto.',
    committed: 'Guardada en el proyecto y en Git',
    partial:
      'Vista guardada en el proyecto. Git no confirmó el commit. Vuelve a guardar para reintentarlo.',
    conflict: 'La vista ya existe o ha cambiado. Ábrela antes de actualizarla o elige otro nombre.',
    forbidden: 'Sin permiso para acceder a la vista.',
    unavailable: 'No se pudo completar la operación con la vista.',
    missing: 'El Flow de esta vista ya no está disponible.',
    loaded: 'Vista abierta',
    noHistory: 'Esta vista aún no tiene commits.',
    version: 'Versión abierta',
    update: 'Actualizar vista',
    loading: 'Cargando vistas…',
  },
  en: {
    title: 'Views',
    remove: 'Delete view',
    removeDetail:
      'This will delete the saved view from the project. The Flow, its models and Git versions will be kept.',
    removed: 'View deleted from the project.',
    changed: 'The view has changed. Open the latest version before deleting it.',
    save: 'Save view',
    empty: 'Save the current Flow layout.',
    name: 'View name',
    git: 'Create Git commit',
    message: 'Commit message (optional)',
    history: 'Git versions',
    more: 'Show more',
    open: 'Open version',
    cancel: 'Cancel',
    retry: 'Retry',
    detail: 'Save the current viewport, cards and Flow display options in this project.',
    invalid:
      'Use 1 to 80 characters. Start with a letter or number. Spaces, hyphens and underscores are allowed.',
    saved: 'View saved in the project.',
    committed: 'Saved in the project and Git',
    partial: 'View saved in the project. Git did not confirm the commit. Save again to retry.',
    conflict:
      'The view already exists or has changed. Open it before updating or choose another name.',
    forbidden: 'No permission to access this view.',
    unavailable: 'Could not complete the view operation.',
    missing: 'The Flow for this view is no longer available.',
    loaded: 'Opened view',
    noHistory: 'This view has no commits yet.',
    version: 'Opened version',
    update: 'Update view',
    loading: 'Loading views…',
  },
};
export type ViewCopy = typeof flowViewCopy.en;
export function resolveViewCopy(language: ApplicationLanguage): ViewCopy {
  return flowViewCopy[language];
}
