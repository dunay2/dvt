/** Canvas owns availability. The card receives one optional, explicitly named action. */
import { createContext, useContext } from 'react';
export type SourceBindingAction = Readonly<{ label: string; open: () => void }>;
export const SourceBindingContext = createContext<
  ((nodeId: string) => SourceBindingAction | undefined) | null
>(null);
export function useSourceBindingAction(nodeId: string) {
  return useContext(SourceBindingContext)?.(nodeId);
}
