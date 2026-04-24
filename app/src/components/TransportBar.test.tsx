import assert from "node:assert/strict";
import { test } from "node:test";
import { TransportBar } from "./TransportBar";
import {
  createPreviewSnapshot,
  createProjectStorageSnapshot,
  createSession,
} from "../test/fixtures/sessionFixtures";
import {
  click,
  findButtonByText,
  renderComponent,
  treeIncludesText,
} from "../test/reactTree";

test("TransportBar enables pause and stop while preview is running", () => {
  const calls: string[] = [];
  const tree = renderComponent(TransportBar, {
    session: createSession(),
    preview: createPreviewSnapshot({ status: "running" }),
    lastState: createProjectStorageSnapshot(),
    onStart: () => calls.push("start"),
    onPause: () => calls.push("pause"),
    onStop: () => calls.push("stop"),
  });

  const startButton = findButtonByText(tree, "Start Preview");
  const pauseButton = findButtonByText(tree, "Pause");
  const stopButton = findButtonByText(tree, "Stop");

  assert.equal(startButton.props.disabled, true);
  assert.notEqual(pauseButton.props.disabled, true);
  assert.notEqual(stopButton.props.disabled, true);
  assert.equal(treeIncludesText(tree, "Signal Snapshot"), true);
  assert.equal(treeIncludesText(tree, "Last State"), true);
  assert.equal(treeIncludesText(tree, "Running"), true);

  click(pauseButton);
  click(stopButton);

  assert.deepEqual(calls, ["pause", "stop"]);
});

test("TransportBar surfaces transport readiness and saved state", () => {
  const tree = renderComponent(TransportBar, {
    session: createSession(),
    preview: createPreviewSnapshot({ status: "stopped" }),
    lastState: createProjectStorageSnapshot(),
    onStart: () => undefined,
    onPause: () => undefined,
    onStop: () => undefined,
  });

  assert.equal(treeIncludesText(tree, "Ready to stream"), true);
  assert.equal(treeIncludesText(tree, "Last state ready"), true);
  assert.equal(
    treeIncludesText(tree, "Start Preview begins an uninterrupted session stream"),
    true,
  );
});

test("TransportBar summarizes preview warnings and points to Session Health", () => {
  const tree = renderComponent(TransportBar, {
    session: createSession(),
    preview: createPreviewSnapshot({
      warnings: ["audio file extension is not supported: txt"],
    }),
    lastState: createProjectStorageSnapshot(),
    onStart: () => undefined,
    onPause: () => undefined,
    onStop: () => undefined,
  });

  assert.equal(
    treeIncludesText(
      tree,
      "Preview reported 1 warning. Check Session Health for details.",
    ),
    true,
  );
  assert.equal(treeIncludesText(tree, "audio file extension is not supported"), false);
});
