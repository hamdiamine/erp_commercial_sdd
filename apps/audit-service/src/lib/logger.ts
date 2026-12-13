export const logger = {
  info(message: string, meta?: Record<string, unknown>): void {
    const line = meta ? `${message} ${JSON.stringify(meta)}` : message;
    console.log(`[audit-service] ${line}`);
  },
  error(message: string, error?: unknown): void {
    console.error(`[audit-service] ${message}`, error ?? "");
  }
};
