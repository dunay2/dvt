import {
  formatDataGridTotal,
  operationalDrawerDataTableCopy,
} from '../../components/shell/operationalDrawerDataTableCopy';

function rowCount(language: 'en' | 'es') {
  const formatter = new Intl.NumberFormat(language);
  const copy = operationalDrawerDataTableCopy[language].rowCount;
  return (count: string) => formatDataGridTotal(BigInt(count), copy, formatter);
}

export const localDataNavigationLabel = {
  key: 'navigation.localData',
  fallback: 'Local data',
  translations: { es: 'Datos locales' },
} as const;

export const localDataCopy = {
  en: {
    title: 'Local data',
    viewOnly: 'View · LIVE only',
    unsupportedRelation: 'Not eligible for LOCAL',
    lastCopy: 'Earlier copy of this table',
    otherCopy: 'Different table selected',
    checking: 'Checking receipt',
    attempt: 'Capture attempt',
    unconfirmed: 'No receipt yet. Check this attempt again.',
    retry: 'Retry',
    engineMissing:
      'This server does not offer DuckDB. Ask your administrator to enable local data, then retry.',
    permission:
      'You need permission to view local data in this environment. Ask the project administrator for access.',
    connectionProblem: 'Could not load the saved datasets. Check your connection and retry.',
    capture: 'Capture',
    refresh: 'Refresh capture',
    connection: 'Connection',
    chooseConnection: 'Choose a connection',
    sourceName: 'Table name',
    search: 'Find table',
    table: 'Table',
    chooseTable: 'Choose a table',
    policy: 'Coverage',
    full: 'Full dataset',
    sample: 'First rows',
    requestedRows: 'Rows requested',
    datasets: 'Saved datasets',
    examples: 'Examples with DuckDB',
    sampleTitle: 'Explore a sample',
    sampleHelp:
      'Choose a connection, find a table and capture the first 100 rows to check dates or amounts.',
    fullTitle: 'Keep a full copy',
    fullHelp: 'Choose “Full dataset” to browse a table by page without querying the source again.',
    filterTitle: 'Find and sort records',
    filterHelp:
      'Open a saved dataset, filter by customer and sort by amount. Filters and sorting apply to the current page.',
    open: 'Open',
    loading: 'Loading local data…',
    working: 'Capturing…',
    cancel: 'Cancel capture',
    recover: 'Check capture',
    noSource: 'No matching tables.',
    moreSources: 'More tables',
    previous: 'Previous page',
    next: 'Next page',
    nullValue: 'NULL',
    captured: 'Captured',
    rows: rowCount('en'),
    filterScope: 'Filters and sorting apply to this page only',
    unknownFreshness: 'Source freshness unknown',
    page: 'Page',
    errors: {
      transport: 'No server response. Check the receipt before starting another capture.',
      'source-read': 'Could not finish reading the source.',
      storage: 'DuckDB did not confirm storage. Check the receipt before starting another capture.',
      relation: 'Choose an ordinary table without inheritance. Read views in LIVE.',
      schema:
        'Unsupported column type. Use integer, bigint, boolean, text, varchar, date or fixed numeric up to 38 digits.',
      values: 'A value could not be copied exactly. Check dates and numeric values.',
      denied: 'You do not have permission for this action in the current environment.',
      'not-found': 'The selected capture is unavailable. Choose a different dataset.',
      budget: 'The capture exceeds the local data budget. Try fewer rows.',
      stale: 'The workspace or capture changed. Select it again.',
      'capture-failed':
        'The table could not be captured. Check the connection and supported column types.',
      unavailable: 'Local data is temporarily unavailable.',
    },
  },
  es: {
    title: 'Datos locales',
    viewOnly: 'Vista · solo LIVE',
    unsupportedRelation: 'No apto para LOCAL',
    lastCopy: 'Copia anterior de esta tabla',
    otherCopy: 'Otra tabla seleccionada',
    checking: 'Consultando el recibo',
    attempt: 'Intento de captura',
    unconfirmed: 'Aún no hay recibo. Vuelve a comprobar este intento.',
    retry: 'Reintentar',
    engineMissing:
      'Este servidor no ofrece DuckDB. Pide al administrador que habilite los datos locales y vuelve a intentarlo.',
    permission:
      'Necesitas permiso para consultar datos locales en este entorno. Solicita acceso al administrador del proyecto.',
    connectionProblem:
      'No se pudieron cargar los conjuntos guardados. Comprueba la conexión y vuelve a intentarlo.',
    capture: 'Capturar',
    refresh: 'Actualizar captura',
    connection: 'Conexión',
    chooseConnection: 'Elige una conexión',
    sourceName: 'Nombre de la tabla',
    search: 'Buscar tabla',
    table: 'Tabla',
    chooseTable: 'Elige una tabla',
    policy: 'Cobertura',
    full: 'Copia completa',
    sample: 'Primeras filas',
    requestedRows: 'Filas solicitadas',
    datasets: 'Conjuntos guardados',
    examples: 'Ejemplos con DuckDB',
    sampleTitle: 'Explorar una muestra',
    sampleHelp:
      'Elige una conexión, busca una tabla y captura las primeras 100 filas para comprobar fechas o importes.',
    fullTitle: 'Guardar una tabla completa',
    fullHelp:
      'Elige «Copia completa» para recorrer la tabla por páginas sin volver a consultar el origen.',
    filterTitle: 'Buscar y ordenar registros',
    filterHelp:
      'Abre un conjunto guardado, filtra por cliente y ordena por importe. El filtro y el orden se aplican a la página actual.',
    open: 'Abrir',
    loading: 'Cargando datos locales…',
    working: 'Capturando…',
    cancel: 'Cancelar captura',
    recover: 'Comprobar captura',
    noSource: 'No hay tablas que coincidan.',
    moreSources: 'Más tablas',
    previous: 'Página anterior',
    next: 'Página siguiente',
    nullValue: 'NULO',
    captured: 'Capturado',
    rows: rowCount('es'),
    filterScope: 'Los filtros y el orden solo se aplican a esta página',
    unknownFreshness: 'Frescura del origen desconocida',
    page: 'Página',
    errors: {
      transport: 'Sin respuesta del servidor. Comprueba el recibo antes de repetir la captura.',
      'source-read': 'No se pudo completar la lectura del origen.',
      storage:
        'DuckDB no confirmó el almacenamiento. Comprueba el recibo antes de repetir la captura.',
      relation: 'Elige una tabla ordinaria sin herencia. Consulta las vistas en LIVE.',
      schema:
        'Tipo incompatible. Se admiten integer, bigint, boolean, text, varchar, date y numeric de precisión fija hasta 38 dígitos.',
      values:
        'Hay un valor que no se puede copiar con exactitud. Revisa las fechas y los importes.',
      denied: 'Tu cuenta no tiene permiso para esta acción en el entorno actual.',
      'not-found': 'La captura elegida no está disponible. Selecciona otro conjunto.',
      budget: 'La captura supera el límite de datos locales. Prueba con menos filas.',
      stale: 'El entorno o la captura ha cambiado. Selecciónalo de nuevo.',
      'capture-failed':
        'No se pudo capturar la tabla. Comprueba la conexión y los tipos de columna admitidos.',
      unavailable: 'Los datos locales no están disponibles en este momento.',
    },
  },
} as const;

export type LocalDataCopy = (typeof localDataCopy)[keyof typeof localDataCopy];
