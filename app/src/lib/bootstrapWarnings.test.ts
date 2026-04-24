import assert from "node:assert/strict";
import { test } from "node:test";
import { formatBootstrapWarnings } from "./bootstrapWarnings";

test("formats startup warnings into one deduplicated banner message", () => {
  const message = formatBootstrapWarnings([
    "startup warning: local last state was skipped",
    "startup warning: local last state was skipped",
    "startup warning: local last state could not be quarantined",
  ]);

  assert.equal(
    message,
    [
      "The last state was unreadable or unavailable, so the app started without restoring it.",
      "A broken last-state file could not be quarantined, so the problem may return after restart.",
    ].join(" "),
  );
});

test("returns null when there are no startup warnings", () => {
  assert.equal(formatBootstrapWarnings([]), null);
});
