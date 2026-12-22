function describeStatus(error: Error): string {
  const { status, statusCode } = error as { status?: unknown; statusCode?: unknown };
  const value = status ?? statusCode;
  return typeof value === "number" && Number.isInteger(value) && value >= 400 && value <= 599
    ? ` status=${value}`
    : "";
}

/**
 * Return only low-risk diagnostic metadata.
 *
 * Error messages, stack traces, causes, arbitrary strings, and object contents can
 * contain credentials, personal data, request payloads, or query parameters. They
 * are deliberately excluded from production logs.
 */
export function describeError(error: unknown): string {
  if (!(error instanceof Error)) {
    return `[non-error:${typeof error}]`;
  }

  const rawName = error.name;
  const name = /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(rawName) ? rawName : "Error";
  return `[${name}]${describeStatus(error)}`;
}

// h3 and application layers may pass raw errors, strings, or objects to console.error.
// Never forward their contents to the platform log sink.
const originalConsoleError = console.error.bind(console);
console.error = (...args: unknown[]) => {
  const summaries = args.map(describeError);
  originalConsoleError("[server-error]", ...summaries);
};
