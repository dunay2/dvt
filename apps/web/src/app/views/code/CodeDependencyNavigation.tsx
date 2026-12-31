/** Retained project Code publishes one accepted subject and requests a read-only inspection. */
import type { DbtProjectGraphProjection } from '@dvt/contracts';
import { createContext } from 'react';
import type { CodeInlineReferenceDetail } from './codeInlineReferences';

export type CodeDependencySubject = Readonly<{
  project: DbtProjectGraphProjection;
  path: string;
  files: ReadonlySet<string>;
  references: readonly CodeInlineReferenceDetail[];
}>;

export type CodeDependencyNavigationPort = Readonly<{
  connect: (source: CodeDependencySubject) => () => void;
  inspect: (reference?: CodeInlineReferenceDetail) => void;
}>;

export const CodeDependencyNavigation = createContext<CodeDependencyNavigationPort | null>(null);
