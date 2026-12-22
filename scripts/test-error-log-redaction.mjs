import assert from "node:assert/strict";

const captured: unknown[][] = [];
const originalConsoleError = console.error;
console.error = (...args: unknown[]) => captured.push(args);

try {
  const { describeError } = await import("../src/lib/error-capture.ts");
  const secret = "Bearer test-secret-do-not-log";
  const error = new Error(`Authorization: ${secret}`, {
    cause: new Error(`password=${secret}`),
  }) as Error & { statusCode: number };
  error.statusCode = 500;

  assert.equal(describeError(error), "[Error] status=500");
  assert.equal(describeError(secret), "[non-error:string]");
  assert.equal(describeError({ token: secret }), "[non-error:object]");

  console.error(error, secret, { requestBody: secret });

  assert.equal(captured.length, 1);
  const serialized = JSON.stringify(captured[0]);
  assert.ok(serialized.includes("[server-error]"));
  assert.ok(serialized.includes("[Error] status=500"));
  assert.ok(serialized.includes("[non-error:string]"));
  assert.ok(serialized.includes("[non-error:object]"));
  assert.ok(!serialized.includes(secret), "Logs must not contain secret values");
  assert.ok(!serialized.includes("Authorization"), "Logs must not contain error messages");
  assert.ok(!serialized.includes("password="), "Logs must not contain nested cause messages");
  assert.ok(!serialized.includes("at "), "Logs must not contain stack traces");

  console.log = originalConsoleError;
  originalConsoleError("Server error log redaction checks passed.");
} finally {
  console.error = originalConsoleError;
}
