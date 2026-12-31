/** Model publication prompts are resolved only at the UI boundary. */
export const canvasDbtPublicationCopy = {
  en: {
    open: 'Publish to dbt',
    description:
      'Save the execution SQL, the source references and the project configuration. The visual model stays editable. You can review and commit the files in Git afterwards.',
    label: 'dbt model name',
    rules:
      'Start with a lowercase letter or underscore. Use lowercase letters, digits and underscores. Choose an available name of up to 63 characters.',
    destination: 'Project files',
    cancel: 'Cancel',
    close: 'Close',
    submit: 'Publish',
    saving: 'Publishing…',
    saved: 'Files saved in the project.',
    unchanged: 'The files are already up to date.',
    conflict: 'These files conflict with the publication. Review them before continuing.',
    authority_refused: 'Check which project owns these files before publishing from Flow.',
    denied: 'You need access to the graph and permission to read and save project files.',
    stale: 'The model or its context changed. Generate SQL again before publishing.',
    unsupported: 'This model cannot be exported with verified dbt source references.',
    unavailable: 'Publication could not be confirmed. Check the project files before retrying.',
  },
  es: {
    open: 'Publicar en dbt',
    description:
      'Guarda el SQL de ejecución, las referencias a las fuentes y la configuración del proyecto. El modelo visual sigue siendo editable. Después podrás revisar los archivos y crear un commit en Git.',
    label: 'Nombre del modelo dbt',
    rules:
      'Empieza por una letra minúscula o un guion bajo. Usa minúsculas, números y guiones bajos. Elige un nombre disponible de hasta 63 caracteres.',
    destination: 'Archivos del proyecto',
    cancel: 'Cancelar',
    close: 'Cerrar',
    submit: 'Publicar',
    saving: 'Publicando…',
    saved: 'Archivos guardados en el proyecto.',
    unchanged: 'Los archivos ya están al día.',
    conflict:
      'Estos archivos entran en conflicto con la publicación. Revísalos antes de continuar.',
    authority_refused:
      'Comprueba qué proyecto gestiona estos archivos antes de publicar desde Flow.',
    denied: 'Necesitas acceso al grafo y permiso para leer y guardar archivos del proyecto.',
    stale: 'El modelo o su contexto ha cambiado. Vuelve a generar el SQL antes de publicar.',
    unsupported: 'No se han podido verificar las referencias de este modelo para exportarlo a dbt.',
    unavailable:
      'No se pudo confirmar la publicación. Comprueba los archivos del proyecto antes de reintentar.',
  },
} as const;
