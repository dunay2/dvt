import { createContext } from 'react';

export const DocumentForeground = createContext(true);
export const SqlTabHost = createContext<HTMLDivElement | null>(null);
export type DocumentFamily = 'canvas' | 'sql';
export type ActivateDocument = (family: DocumentFamily, select?: () => void) => void;
export const WorkbenchActivation = createContext<ActivateDocument>((_, select) => select?.());
