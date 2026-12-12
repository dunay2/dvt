/** A retained document can own state while its background data readers are paused. */
import { createContext } from 'react';

export const WorkbenchDocumentVisibility = createContext(true);
