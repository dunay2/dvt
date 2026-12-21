/** Text for project review, distinct from single-file commit actions. */
import type { ApplicationLanguage } from '../../stores/applicationLanguageStore';

const en = {
  review: 'Review Git changes',
  reviewing: 'Reviewing changes…',
  commit: 'Commit project',
  first: 'No commits yet',
  files: 'Saved files',
  revision: 'Source revision',
  added: 'Added',
  modified: 'Modified',
  deleted: 'Deleted',
  clean: 'No saved changes to commit.',
  policy:
    'Only saved dbt sources are included. Installed packages, generated files, profiles and editor drafts stay out of Git.',
  readOnly: 'You have read-only access. Ask a project administrator for permission to commit.',
  unavailable:
    'Could not review this project. Check the configuration, source files and permissions, then try again.',
  conflict: 'The saved files or branch changed. Review the changes again before committing.',
  error: 'Could not confirm the commit. Review Git before retrying.',
  saved: 'Local commit',
};
export type DbtGitCopy = Readonly<Record<keyof typeof en, string>>;
const es: DbtGitCopy = {
  review: 'Revisar cambios en Git',
  reviewing: 'Revisando cambios…',
  commit: 'Hacer commit del proyecto',
  first: 'Sin commits',
  files: 'Archivos guardados',
  revision: 'Revisión de fuentes',
  added: 'Añadido',
  modified: 'Modificado',
  deleted: 'Eliminado',
  clean: 'No hay cambios guardados pendientes de commit.',
  policy:
    'Se incluyen los archivos fuente guardados de dbt. Se excluyen paquetes instalados, archivos generados, perfiles y borradores del editor.',
  readOnly:
    'Tienes acceso de lectura. Pide permiso para hacer commits a quien administra el proyecto.',
  unavailable:
    'No se pudo revisar el proyecto. Comprueba la configuración, los archivos y los permisos e inténtalo de nuevo.',
  conflict:
    'Han cambiado los archivos guardados o la rama. Vuelve a revisar los cambios antes del commit.',
  error: 'No se pudo confirmar el commit. Revisa Git antes de reintentar.',
  saved: 'Commit local',
};
export function dbtGitCopy(language: ApplicationLanguage): DbtGitCopy {
  return language === 'es' ? es : en;
}
