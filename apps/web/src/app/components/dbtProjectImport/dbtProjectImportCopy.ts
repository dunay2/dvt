/** Owned concern: localize the dbt project import dialog chrome. */
import type { ApplicationLanguage } from '../../stores/applicationLanguageStore';
import type { DbtProjectImportPhase } from './dbtProjectImportPresentationModel';

import { dbtImportFailures } from './dbtProjectImportFailures';
export type DbtProjectImportCopy = Readonly<{
  failures: typeof dbtImportFailures.en;
  install: string;
  installHelp: string;
  installed: string;
  unchanged: string;
  title: string;
  description: string;
  closeLabel: string;
  cancelLabel: string;
  adapterLabel: string;
  filesLabel: string;
  fileCountTemplate: string;
  includedLabel: string;
  excludedLabel: string;
  projectSizeLabel: string;
  inventoryTitle: string;
  pathLabel: string;
  classificationLabel: string;
  decisionLabel: string;
  sizeLabel: string;
  diagnosticsTitle: string;
  rejectedLabel: string;
  pythonImportUnsupported: string;
  requestFailedTitle: string;
  authorityEstablishedTitle: string;
  projectedResourcesTemplate: string;
  canvasLabel: string;
  projectRootConnectorLabel: string;
  revisionLabel: string;
  projectRootLabel: string;
  projectRootHelp: string;
  canvasIdLabel: string;
  canvasIdHelp: string;
  validateLabel: string;
  importLabel: string;
  statusByPhase: Readonly<Record<DbtProjectImportPhase, string>>;
}>;

const COPY_BY_LANGUAGE: Record<ApplicationLanguage, DbtProjectImportCopy> = {
  en: {
    failures: dbtImportFailures.en,
    install: 'Install packages',
    installHelp: 'For projects with approved local macros in packages.yml.',
    installed: 'Installed',
    unchanged: 'Already installed',
    title: 'Import dbt project',
    description: 'Validate a workspace project before establishing file-backed Flow authority.',
    closeLabel: 'Close dbt project import',
    cancelLabel: 'Cancel',
    adapterLabel: 'Adapter',
    filesLabel: 'Files',
    fileCountTemplate: '{count} files',
    includedLabel: 'Included',
    excludedLabel: 'Excluded',
    projectSizeLabel: 'Project size',
    inventoryTitle: 'Project inventory',
    pathLabel: 'Path',
    classificationLabel: 'Classification',
    decisionLabel: 'Decision',
    sizeLabel: 'Size',
    diagnosticsTitle: 'Diagnostics',
    rejectedLabel: 'Rejected',
    pythonImportUnsupported:
      'This import does not support Python files. Convert the model to SQL and update its references before validating again.',
    requestFailedTitle: 'Import request failed',
    authorityEstablishedTitle: 'Project authority established',
    projectedResourcesTemplate: '{count} projected resources',
    canvasLabel: 'Flow',
    projectRootConnectorLabel: 'at',
    revisionLabel: 'Revision',
    projectRootLabel: 'Project root',
    projectRootHelp: 'Workspace-relative directory containing dbt_project.yml.',
    canvasIdLabel: 'Flow ID',
    canvasIdHelp: 'New Flow identity; an existing graph-owned Flow is rejected.',
    validateLabel: 'Validate project',
    importLabel: 'Import project',
    statusByPhase: {
      idle: 'Not validated',
      installing: 'Installing packages',
      installed: 'Packages ready',
      validating: 'Validating project',
      accepted: 'Ready to import',
      rejected: 'Validation rejected',
      importing: 'Importing project',
      imported: 'Imported',
      failed: 'Operation failed',
    },
  },
  es: {
    failures: dbtImportFailures.es,
    install: 'Instalar paquetes',
    installHelp: 'Para proyectos con macros locales autorizadas en packages.yml.',
    installed: 'Instalados',
    unchanged: 'Ya instalados',
    title: 'Importar proyecto dbt',
    description: 'Valida un proyecto del workspace antes de establecer la autoridad de Flow.',
    closeLabel: 'Cerrar importación de proyecto dbt',
    cancelLabel: 'Cancelar',
    adapterLabel: 'Adaptador',
    filesLabel: 'Archivos',
    fileCountTemplate: '{count} archivos',
    includedLabel: 'Incluidos',
    excludedLabel: 'Excluidos',
    projectSizeLabel: 'Tamaño del proyecto',
    inventoryTitle: 'Inventario del proyecto',
    pathLabel: 'Ruta',
    classificationLabel: 'Clasificación',
    decisionLabel: 'Decisión',
    sizeLabel: 'Tamaño',
    diagnosticsTitle: 'Diagnósticos',
    rejectedLabel: 'Rechazado',
    pythonImportUnsupported:
      'Esta importación no admite archivos Python. Convierte el modelo a SQL y actualiza sus referencias antes de volver a validar.',
    requestFailedTitle: 'Falló la solicitud de importación',
    authorityEstablishedTitle: 'Autoridad del proyecto establecida',
    projectedResourcesTemplate: '{count} recursos proyectados',
    canvasLabel: 'Flow',
    projectRootConnectorLabel: 'en',
    revisionLabel: 'Revisión',
    projectRootLabel: 'Raíz del proyecto',
    projectRootHelp: 'Directorio relativo al workspace que contiene dbt_project.yml.',
    canvasIdLabel: 'ID de Flow',
    canvasIdHelp: 'Identidad del nuevo Flow; se rechaza un Flow ya gobernado por el grafo.',
    validateLabel: 'Validar proyecto',
    importLabel: 'Importar proyecto',
    statusByPhase: {
      idle: 'Sin validar',
      installing: 'Instalando paquetes',
      installed: 'Paquetes preparados',
      validating: 'Validando proyecto',
      accepted: 'Listo para importar',
      rejected: 'Validación rechazada',
      importing: 'Importando proyecto',
      imported: 'Importado',
      failed: 'Operación fallida',
    },
  },
};

export function resolveDbtProjectImportCopy(language: ApplicationLanguage): DbtProjectImportCopy {
  return COPY_BY_LANGUAGE[language];
}
