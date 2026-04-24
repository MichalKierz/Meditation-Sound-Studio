import assert from "node:assert/strict";
import { test } from "node:test";
import { SessionCockpitHeaderContainer } from "./SessionCockpitHeaderContainer";
import {
  createExportSnapshot,
  createPreviewSnapshot,
  createProjectStorageSnapshot,
  createSession,
} from "../test/fixtures/sessionFixtures";
import { renderComponent, treeIncludesText } from "../test/reactTree";

test("SessionCockpitHeaderContainer renders session status, badges and summary cards", () => {
  const session = createSession();
  const tree = renderComponent(SessionCockpitHeaderContainer, {
    session,
    preview: createPreviewSnapshot({ status: "running" }),
    exportSnapshot: createExportSnapshot(),
    lastState: createProjectStorageSnapshot(),
    selectedLayer: session.layers[0] ?? null,
  });

  assert.equal(treeIncludesText(tree, "Ultimate Meditation Session"), true);
  assert.equal(treeIncludesText(tree, "Preview running"), true);
  assert.equal(treeIncludesText(tree, "1 Noise"), true);
  assert.equal(treeIncludesText(tree, "1 Binaural"), true);
  assert.equal(treeIncludesText(tree, "1 Audio Loops"), true);
  assert.equal(treeIncludesText(tree, "Mix Topology"), true);
  assert.equal(treeIncludesText(tree, "Focused Layer"), true);
  assert.equal(treeIncludesText(tree, "Last State"), true);
});

test("SessionCockpitHeaderContainer surfaces attention states for missing saved state", () => {
  const session = createSession();
  const tree = renderComponent(SessionCockpitHeaderContainer, {
    session,
    preview: createPreviewSnapshot({ status: "stopped" }),
    exportSnapshot: createExportSnapshot(),
    lastState: createProjectStorageSnapshot({
      last_state_exists: false,
    }),
    selectedLayer: null,
  });

  assert.equal(treeIncludesText(tree, "Needs attention"), true);
  assert.equal(treeIncludesText(tree, "No saved state"), true);
  assert.equal(treeIncludesText(tree, "Focus: none"), true);
});
