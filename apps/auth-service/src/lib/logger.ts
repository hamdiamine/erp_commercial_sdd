export const logger = {
  info(message: string, meta?: Record<string, unknown>): void {
    const line = meta ? `${message} ${JSON.stringify(meta)}` : message;
    console.log(`[auth-service] ${line}`);
  },
  error(message: string, error?: unknown): void {
    console.error(`[auth-service] ${message}`, error ?? "");
  }
};
