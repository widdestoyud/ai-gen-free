import assert from "node:assert/strict";
import { test } from "node:test";
import { shouldClearStudioInputs } from "./studio-prompt-state.js";

test("shouldClearStudioInputs returns true only for succeeded status", () => {
  assert.equal(shouldClearStudioInputs("succeeded"), true);
  assert.equal(shouldClearStudioInputs("failed"), false);
  assert.equal(shouldClearStudioInputs("canceled"), false);
  assert.equal(shouldClearStudioInputs("running"), false);
  assert.equal(shouldClearStudioInputs("queued"), false);
  assert.equal(shouldClearStudioInputs(undefined), false);
});
