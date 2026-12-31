export type ShellCanvasOperation = Readonly<{
  action: 'create' | 'open' | 'close' | 'delete';
  title: string;
}>;

export interface ShellFeedbackPort {
  success(message: string, operation?: ShellCanvasOperation): void;
  error(message: string, operation?: ShellCanvasOperation): void;
}

export type ShellFeedbackEntry = Readonly<{
  id: number;
  severity: keyof ShellFeedbackPort;
  message: string;
  recordedAt: string;
  operation?: ShellCanvasOperation & Readonly<{ principalId: string }>;
}>;

export interface ShellFeedbackHistory {
  getSnapshot(): readonly ShellFeedbackEntry[];
  subscribe(listener: () => void): () => void;
  clear(): void;
}
