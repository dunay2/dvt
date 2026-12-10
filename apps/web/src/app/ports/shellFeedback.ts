export interface ShellFeedbackPort {
  success(message: string): void;
  error(message: string): void;
}

export type ShellFeedbackEntry = Readonly<{
  id: number;
  severity: keyof ShellFeedbackPort;
  message: string;
  recordedAt: string;
}>;

export interface ShellFeedbackHistory {
  getSnapshot(): readonly ShellFeedbackEntry[];
  subscribe(listener: () => void): () => void;
  clear(): void;
}
