/** Share one scoped selected-model query between Canvas dependency gestures. */
import { useMemo } from 'react';
import type { ObserveCanvasDbtOutput } from '../../ports/dbtSelectedModelAnalysis';
import type { DbtProjectFilesAuthorityBinding } from '../../ports/dbtProjectGraph';
import { useOptionalDbtSelectedModelAnalysisQueryPort } from '../../services/AppServicesContext';

export function useCanvasDbtOutputObserver(
  binding?: DbtProjectFilesAuthorityBinding
): ObserveCanvasDbtOutput | undefined {
  const analysis = useOptionalDbtSelectedModelAnalysisQueryPort();
  return useMemo((): ObserveCanvasDbtOutput | undefined => {
    if (analysis == null) return undefined;
    return async (reference, expectedProjectRevision) => {
      const target =
        binding?.canvasId === reference.canvasId ? binding : { canvasId: reference.canvasId };
      const result = await analysis.analyzeSelectedModel(target, reference.uniqueId, {
        expectedProjectRevision,
      });
      return result.executionSql;
    };
  }, [analysis, binding]);
}
