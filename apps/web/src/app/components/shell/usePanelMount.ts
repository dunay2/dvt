/** Mount on first exposure. Retention belongs to this panel in the current authorized shell. */
import { useState } from 'react';

export function usePanelMount(visible: boolean, retainOnHide: boolean): boolean {
  const [retained, setRetained] = useState(visible && retainOnHide);
  const keep = retainOnHide && (visible || retained);
  if (keep !== retained) setRetained(keep);
  return visible || keep;
}
