/**
 * Owned concern: localize DVT admission rejections without rendering diagnostic strings.
 * @baseline ADR-0044: Diagnostic prose is not a presentation contract.
 * @decision Resolve named DVT definitions through exhaustive EN/ES copy.
 * @consequence Unknown DVT causes receive a localized fallback, never provider prose.
 * @version 1.0.0
 */
import { DVT_REJECTIONS, type DvtOperationalRejection } from '@dvt/contracts';
import type { ApplicationLanguage } from '../../stores/applicationLanguageStore';

const COPY: Record<
  ApplicationLanguage,
  Record<DvtOperationalRejection['messageKey'] | 'unknown', string>
> = {
  en: {
    [DVT_REJECTIONS.runWorkloadCountInvalid.messageKey]:
      'Select one to three independent PostgreSQL outputs and preview again.',
    [DVT_REJECTIONS.runTargetDuplicate.messageKey]:
      'Two outputs publish to the same table. Choose different destinations.',
    [DVT_REJECTIONS.runDependentTarget.messageKey]:
      'An output reads a destination of this Run. Select independent outputs.',
    [DVT_REJECTIONS.runIntentRequired.messageKey]:
      'This plan is not configured for Run. Configure an output and preview again.',
    [DVT_REJECTIONS.runConnectionUnavailable.messageKey]:
      'The execution connection is unavailable. Check its credentials and permissions.',
    [DVT_REJECTIONS.runPublicationUnavailable.messageKey]:
      'Result publication is not configured. Contact your administrator.',
    [DVT_REJECTIONS.runConnectionNotFound.messageKey]:
      'The execution connection is not available in this workspace.',
    [DVT_REJECTIONS.runTargetUnmanaged.messageKey]:
      'DVT does not manage this output table. Choose another destination.',
    [DVT_REJECTIONS.runSchemaMismatch.messageKey]:
      'The output table changed after Preview. Review the destination and preview again.',
    [DVT_REJECTIONS.previewScopeIncomplete.messageKey]:
      'Select an authorized project and environment before previewing.',
    [DVT_REJECTIONS.previewCanvasMismatch.messageKey]:
      'The active Flow changed. Refresh it and preview again.',
    [DVT_REJECTIONS.previewTargetProjectionFailed.messageKey]:
      'The model cannot be prepared for its database. Check its inputs and supported operations.',
    [DVT_REJECTIONS.previewWorkloadProjectionFailed.messageKey]:
      'The model cannot be prepared for execution. Check its inputs, connections and output.',
    [DVT_REJECTIONS.projectionStale.messageKey]:
      'The model or its connection changed. Preview again before Run.',
    [DVT_REJECTIONS.runSchemaDigestRequired.messageKey]:
      'Publication requires supported, resolved output types. Check the model’s output schema.',
    [DVT_REJECTIONS.runConfigInvalid.messageKey]:
      'The model configuration is invalid. Review its properties.',
    [DVT_REJECTIONS.runDispositionUnsupported.messageKey]:
      'The current materialization blocks execution. In Properties, set Materialization to Table and configure its destination. To use Ephemeral, connect the model to a table destination.',
    [DVT_REJECTIONS.runSinkRequired.messageKey]:
      'Connect the ephemeral model to a table Sink before execution.',
    [DVT_REJECTIONS.runSinkTransformDispositionInvalid.messageKey]:
      'Set the model feeding the table Sink to ephemeral before execution.',
    [DVT_REJECTIONS.runPublicationConflict.messageKey]:
      'The model and its Sink both configure publication. Use an ephemeral model without its own output target before the Sink.',
    [DVT_REJECTIONS.runTargetInvalid.messageKey]:
      'Configure a valid output connection, schema and table before Run.',
    unknown: 'This model cannot run. Review its configuration and preview again.',
  },
  es: {
    [DVT_REJECTIONS.runWorkloadCountInvalid.messageKey]:
      'Elige entre una y tres salidas independientes de PostgreSQL y repite la vista previa.',
    [DVT_REJECTIONS.runTargetDuplicate.messageKey]:
      'Dos salidas publican en la misma tabla. Elige destinos distintos.',
    [DVT_REJECTIONS.runDependentTarget.messageKey]:
      'Una salida lee un destino de esta ejecución. Selecciona salidas independientes.',
    [DVT_REJECTIONS.runIntentRequired.messageKey]:
      'Este plan no está configurado para ejecutar. Configura una salida y repite la vista previa.',
    [DVT_REJECTIONS.runConnectionUnavailable.messageKey]:
      'La conexión de ejecución no está disponible. Comprueba sus credenciales y permisos.',
    [DVT_REJECTIONS.runPublicationUnavailable.messageKey]:
      'La publicación de resultados no está configurada. Contacta con tu administrador.',
    [DVT_REJECTIONS.runConnectionNotFound.messageKey]:
      'La conexión de ejecución no está disponible en este espacio de trabajo.',
    [DVT_REJECTIONS.runTargetUnmanaged.messageKey]:
      'DVT no gestiona esta tabla de salida. Elige otro destino.',
    [DVT_REJECTIONS.runSchemaMismatch.messageKey]:
      'La tabla de salida cambió tras la vista previa. Revisa el destino y repite la vista previa.',
    [DVT_REJECTIONS.previewScopeIncomplete.messageKey]:
      'Selecciona un proyecto y un entorno autorizados antes de obtener la vista previa.',
    [DVT_REJECTIONS.previewCanvasMismatch.messageKey]:
      'El lienzo activo cambió. Actualízalo y repite la vista previa.',
    [DVT_REJECTIONS.previewTargetProjectionFailed.messageKey]:
      'No se puede preparar el modelo para su base de datos. Comprueba sus entradas y las operaciones admitidas.',
    [DVT_REJECTIONS.previewWorkloadProjectionFailed.messageKey]:
      'No se puede preparar el modelo para ejecutar. Revisa sus entradas, conexiones y salida.',
    [DVT_REJECTIONS.projectionStale.messageKey]:
      'El modelo o su conexión cambió. Repite la vista previa antes de ejecutar.',
    [DVT_REJECTIONS.runSchemaDigestRequired.messageKey]:
      'La publicación requiere tipos de salida admitidos y resueltos. Revisa el esquema de salida del modelo.',
    [DVT_REJECTIONS.runConfigInvalid.messageKey]:
      'La configuración del modelo no es válida. Revisa sus propiedades.',
    [DVT_REJECTIONS.runDispositionUnsupported.messageKey]:
      'La materialización actual impide ejecutar. En Propiedades, cambia Materialización a Tabla y configura el destino. Si usas Efímero, conecta el modelo a un destino de tipo tabla.',
    [DVT_REJECTIONS.runSinkRequired.messageKey]:
      'Conecta el modelo efímero a un Sink de tabla antes de ejecutar.',
    [DVT_REJECTIONS.runSinkTransformDispositionInvalid.messageKey]:
      'Configura como efímero el modelo que alimenta al Sink de tabla antes de ejecutar.',
    [DVT_REJECTIONS.runPublicationConflict.messageKey]:
      'El modelo y su Sink configuran publicación. Usa un modelo efímero sin destino propio antes del Sink.',
    [DVT_REJECTIONS.runTargetInvalid.messageKey]:
      'Configura una conexión, un esquema y una tabla de salida válidos antes de ejecutar.',
    unknown: 'No se puede ejecutar este modelo. Revisa su configuración y repite la vista previa.',
  },
};

export function resolveDvtOperationalRejectionCopy(
  cause: string | null | undefined,
  language: ApplicationLanguage
): string | null {
  const copy = COPY[language];
  const definition = Object.values(DVT_REJECTIONS).find((entry) => entry.cause === cause);
  if (definition !== undefined) return copy[definition.messageKey];
  return cause?.startsWith('dvt_') ? copy.unknown : null;
}
