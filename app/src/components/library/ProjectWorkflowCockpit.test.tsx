import assert from "node:assert/strict";
import { test } from "node:test";
import { ProjectWorkflowCockpit } from "./ProjectWorkflowCockpit";
import {
  createProjectStorageSnapshot,
  createSession,
} from "../../test/fixtures/sessionFixtures";
import {
  click,
  findButtonByText,
  renderComponent,
  treeIncludesText,
} from "../../test/reactTree";

test("project workflow cockpit routes session-memory actions", () => {
  const calls = {
    save: 0,
    restore: 0,
  };

  const tree = renderComponent(ProjectWorkflowCockpit, {
    session: createSession(),
    lastState: createProjectStorageSnapshot(),
    onSaveLastState: () => {
      calls.save += 1;
    },
    onRestoreLastState: () => {
      calls.restore += 1;
    },
  });

  click(findButtonByText(tree, "Refresh Last State"));
  click(findButtonByText(tree, "Restore Last State"));

  assert.deepEqual(calls, {
    save: 1,
    restore: 1,
  });
});

test("project workflow cockpit switches to first-save flow when no saved state exists", () => {
  const tree = renderComponent(ProjectWorkflowCockpit, {
    session: createSession(),
    lastState: createProjectStorageSnapshot({
      last_state_exists: false,
      last_state_updated_at_epoch_ms: null,
    }),
    onSaveLastState: () => undefined,
    onRestoreLastState: () => undefined,
  });

  assert.equal(treeIncludesText(tree, "Needs First Save"), true);
  assert.equal(treeIncludesText(tree, "Save First State"), true);
  assert.equal(treeIncludesText(tree, "No Saved State Yet"), true);
});
