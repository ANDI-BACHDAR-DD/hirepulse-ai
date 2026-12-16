type Level = "info" | "warn" | "error";

/** One JSON object per line, so Vercel can filter on any field. Never pass CV text, answers or tokens. */
export function log(level: Level, event: string, data: Record<string, unknown> = {}) {
  const { error, ...rest } = data;
  const detail = error instanceof Error ? { error: error.message, code: (error as { code?: string }).code, stack: error.stack } : error === undefined ? {} : { error: String(error) };
  console[level](JSON.stringify({ level, event, at: new Date().toISOString(), ...rest, ...detail }));
}
