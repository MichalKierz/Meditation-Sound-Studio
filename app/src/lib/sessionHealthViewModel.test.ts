import assert from "node:assert/strict";
import { test } from "node:test";
import type { SessionHealthSnapshot } from "./sessionHealth";
import {
  buildSessionHealthViewModel,
  createDefaultSessionHealthCollapsedSections,
  createDefaultSessionHealthSourceFilters,
} from "./sessionHealthViewModel";

test("buildSessionHealthViewModel filters diagnostics by severity and source", () => {
  const health = createHealthSnapshot();

  const viewModel = buildSessionHealthViewModel({
    health,
    severityFilter: "all",
    sourceFilters: {
      preview: true,
      export: false,
      session: true,
      memory: false,
    },
    collapsedSections: {
      critical: false,
      warning: true,
      info: false,
    },
  });

  assert.equal(viewModel.totalItemCount, 4);
  assert.equal(viewModel.visibleItemCount, 2);
  assert.equal(viewModel.hiddenItemCount, 2);
  assert.equal(viewModel.filtersActive, true);
  assert.deepEqual(viewModel.sourceCounts, {
    preview: 1,
    export: 1,
    session: 1,
    memory: 1,
  });
  assert.deepEqual(
    viewModel.sections.map((section) => ({
      severity: section.severity,
      count: section.count,
      collapsed: section.collapsed,
    })),
    [
      { severity: "critical", count: 1, collapsed: false },
      { severity: "warning", count: 1, collapsed: true },
    ],
  );
});

test("buildSessionHealthViewModel keeps all diagnostics visible with default filters", () => {
  const health = createHealthSnapshot();

  const viewModel = buildSessionHealthViewModel({
    health,
    severityFilter: "all",
    sourceFilters: createDefaultSessionHealthSourceFilters(),
    collapsedSections: createDefaultSessionHealthCollapsedSections(),
  });

  assert.equal(viewModel.totalItemCount, 4);
  assert.equal(viewModel.visibleItemCount, 4);
  assert.equal(viewModel.hiddenItemCount, 0);
  assert.equal(viewModel.filtersActive, false);
  assert.deepEqual(
    viewModel.sections.map((section) => section.severity),
    ["critical", "warning", "info"],
  );
});

function createHealthSnapshot(): SessionHealthSnapshot {
  return {
    status: "critical",
    counts: {
      critical: 1,
      warning: 2,
      info: 1,
    },
    items: [
      {
        id: "critical-session",
        severity: "critical",
        source: "session",
        title: "Missing Subliminal Source",
        message: "Layer is active but has no imported file.",
        layerId: "layer-subliminal-main",
        layerName: "Subliminal Loop",
      },
      {
        id: "warning-preview",
        severity: "warning",
        source: "preview",
        title: "Preview Warning",
        message: "Audio extension is not supported.",
      },
      {
        id: "warning-export",
        severity: "warning",
        source: "export",
        title: "RF64 Compatibility",
        message: "Current export will use RF64.",
      },
      {
        id: "info-last-state",
        severity: "info",
        source: "memory",
        title: "No Saved State Yet",
        message: "The app has not captured a restorable last state yet.",
      },
    ],
  };
}
