/** Localized terms for the instance input contract. */
export const instanceSourceCopy = {
  es: {
    label: 'Fuente de esta instancia',
    inherit: 'Heredar de',
    mapping: 'Asignación de columnas',
    unassigned: 'Sin asignar',
    missing: 'Falta esta columna. Asígnala antes de ejecutar.',
    type: 'Tipo o nulabilidad incompatibles.',
    duplicate: 'La columna ya está asignada.',
    dirty: 'Guarda los cambios de propiedades antes de cambiar la fuente.',
    denied: 'Usa una tabla de la misma conexión de PostgreSQL y comprueba sus columnas.',
    connection: 'La conexión ha cambiado. Elige otra tabla.',
    contract: 'El modelo requiere una única tabla compatible. Revisa la definición.',
  },
  en: {
    label: 'Source for this instance',
    inherit: 'Inherit from',
    mapping: 'Column mapping',
    unassigned: 'Unassigned',
    missing: 'This column is missing. Map it before running.',
    type: 'Incompatible type or nullability.',
    duplicate: 'Column already assigned.',
    dirty: 'Save the property changes before changing the source.',
    denied: 'Choose a table on the same PostgreSQL connection and check its columns.',
    connection: 'The connection changed. Choose another table.',
    contract: 'The model requires one compatible table. Check the definition.',
  },
} as const;
