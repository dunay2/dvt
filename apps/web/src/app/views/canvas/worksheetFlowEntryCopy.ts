/** Copy for a requested Flow that has not yet been admitted. */
export const worksheetFlowEntryCopy = {
  en: {
    title: 'Open Flow',
    openingFlow: 'Opening the requested Flow…',
    pending: 'Opening the requested Flow and model…',
    invalid: 'The link is incomplete or belongs to a different project or environment.',
    missing: 'The requested Flow or model is unavailable in this project.',
    denied: 'Switching Flows requires an editable, synchronized draft.',
    rejected:
      'The Flow change could not be saved. Check the draft revision and the model in the requested Flow.',
    retry: 'Retry',
    back: 'Return to the current Flow',
  },
  es: {
    title: 'Abrir Flow',
    openingFlow: 'Abriendo el Flow solicitado…',
    pending: 'Abriendo el Flow y el modelo solicitados…',
    invalid: 'El enlace está incompleto o corresponde a otro proyecto o entorno.',
    missing: 'El Flow o modelo solicitado no está disponible en este proyecto.',
    denied: 'Para cambiar de Flow necesitas un borrador sincronizado y permiso para editarlo.',
    rejected:
      'No se pudo guardar el cambio de Flow. Comprueba la revisión del borrador y que el modelo pertenezca a ese Flow.',
    retry: 'Reintentar',
    back: 'Volver al Flow actual',
  },
};
