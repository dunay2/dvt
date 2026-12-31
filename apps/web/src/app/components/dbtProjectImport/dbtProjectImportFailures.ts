/** Localize dbt project problems without presenting server internals. */
import type { DbtProjectImportProblem } from '../../ports/dbtProjectImport';
import type { ApplicationLanguage } from '../../stores/applicationLanguageStore';

export const dbtImportFailures: Readonly<
  Record<ApplicationLanguage, Readonly<Record<DbtProjectImportProblem, string>>>
> = {
  en: {
    identity: 'Check the project root and Flow ID, then validate again.',
    rejected: 'Review the project diagnostics and validate again.',
    stale: 'Project files changed after validation. Validate the project again.',
    occupied: 'That Flow ID already owns a graph. Choose a new Flow ID.',
    bound: 'That Flow ID already has an owner. Choose a new Flow ID.',
    mismatch: 'The import changed. Close and reopen the import dialog.',
    projection: 'Review the project diagnostics and retry the projection.',
    inProgress: 'An import is in progress. Try again after it finishes.',
    invalidPackage:
      'Check packages.yml, the vendor folder and the installation path. Only local macro packages are supported.',
    notApproved: 'Ask the administrator to approve the exact package name, version and content.',
    filesChanged:
      'Review the project, package-lock.yml and dbt_packages before retrying. Existing files were kept.',
    installerUnavailable: 'Could not resolve the packages. Check dbt availability and retry.',
    unauthorized: 'Sign in again before continuing.',
    forbidden: 'Ask the project owner for the required file permissions.',
    network: 'Check your connection to Raven and try again.',
    unknown: 'Unable to complete this dbt project operation.',
  },
  es: {
    identity: 'Revisa la raíz del proyecto y el identificador de Flow. Después vuelve a validar.',
    rejected: 'Revisa los diagnósticos del proyecto y vuelve a validarlo.',
    stale: 'Los archivos han cambiado. Vuelve a validar el proyecto.',
    occupied: 'Ese identificador de Flow ya tiene un grafo. Elige otro identificador.',
    bound: 'Ese identificador de Flow ya tiene propietario. Elige otro identificador.',
    mismatch: 'La importación ha cambiado. Cierra y vuelve a abrir el diálogo.',
    projection: 'Revisa los diagnósticos y vuelve a intentar la proyección.',
    inProgress: 'Ya hay una importación en curso. Espera a que termine.',
    invalidPackage:
      'Revisa packages.yml, la carpeta vendor y la ruta de instalación. Se admiten paquetes locales de macros.',
    notApproved:
      'Pide al administrador que autorice el nombre, la versión y el contenido exacto del paquete.',
    filesChanged:
      'Revisa el proyecto, package-lock.yml y dbt_packages antes de reintentar. Se conservaron los archivos existentes.',
    installerUnavailable:
      'No se pudieron resolver los paquetes. Comprueba que dbt esté disponible y reinténtalo.',
    unauthorized: 'Vuelve a iniciar sesión para continuar.',
    forbidden: 'Solicita al responsable del proyecto los permisos necesarios sobre los archivos.',
    network: 'Revisa la conexión con Raven e inténtalo de nuevo.',
    unknown: 'No se pudo completar la operación del proyecto dbt.',
  },
};
