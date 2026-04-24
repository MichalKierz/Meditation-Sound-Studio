import assert from "node:assert/strict";
import { test } from "node:test";
import { SessionHealthCenter } from "./SessionHealthCenter";
import { collectSessionHealth } from "../lib/sessionHealth";
import {
  buildSessionHealthViewModel,
  createDefaultSessionHealthCollapsedSections,
  createDefaultSessionHealthSourceFilters,
  type SessionHealthSeverityFilter,
  type SessionHealthSourceFilters,
} from "../lib/sessionHealthViewModel";
import {
  createExportSnapshot,
  createPreviewSnapshot,
  createProjectStorageSnapshot,
  createSession,
  createSubliminalLayer,
} from "../test/fixtures/sessionFixtures";
import {
  click,
  findButtonByText,
  renderComponent,
  treeIncludesText,
} from "../test/reactTree";

test("SessionHealthCenter renders grouped diagnostics with filters and sections", () => {
  const health = createHealthSnapshot();
  const sourceFilters = createDefaultSessionHealthSourceFilters();
  const collapsedSections = createDefaultSessionHealthCollapsedSections();
  const viewModel = buildSessionHealthViewModel({
    health,
    severityFilter: "all",
    sourceFilters,
    collapsedSections,
  });

  const tree = renderComponent(SessionHealthCenter, {
    health,
    viewModel,
    severityFilter: "all" satisfies SessionHealthSeverityFilter,
    sourceFilters,
  });

  assert.equal(treeIncludesText(tree, "Warnings & Readiness"), true);
  assert.equal(treeIncludesText(tree, "Severity Filter"), true);
  assert.equal(treeIncludesText(tree, "Source Filter"), true);
  assert.equal(treeIncludesText(tree, "Issues that should be fixed before serious use"), true);
  assert.equal(
    treeIncludesText(tree, "Warnings worth reviewing before long preview or export"),
    true,
  );
  assert.equal(treeIncludesText(tree, "Missing Subliminal Source"), true);
  assert.equal(treeIncludesText(tree, "RF64 Compatibility"), true);
  assert.equal(treeIncludesText(tree, "No Saved State Yet"), true);
});

test("SessionHealthCenter shows filtered empty state when active filters hide all diagnostics", () => {
  const health = createHealthSnapshot();
  const sourceFilters: SessionHealthSourceFilters = {
    preview: false,
    export: false,
    session: false,
    memory: false,
  };
  const viewModel = buildSessionHealthViewModel({
    health,
    severityFilter: "critical",
    sourceFilters,
    collapsedSections: createDefaultSessionHealthCollapsedSections(),
  });

  const actions: string[] = [];
  const tree = renderComponent(SessionHealthCenter, {
    health,
    viewModel,
    severityFilter: "critical" satisfies SessionHealthSeverityFilter,
    sourceFilters,
    onResetFilters: () => actions.push("reset"),
  });

  assert.equal(treeIncludesText(tree, "No diagnostics match current filters."), true);
  click(findButtonByText(tree, "Clear Filters & Show All"));
  assert.deepEqual(actions, ["reset"]);
});

test("SessionHealthCenter routes focus, filter and collapse actions to callbacks", () => {
  const health = createHealthSnapshot();
  const sourceFilters = createDefaultSessionHealthSourceFilters();
  const viewModel = buildSessionHealthViewModel({
    health,
    severityFilter: "all",
    sourceFilters,
    collapsedSections: createDefaultSessionHealthCollapsedSections(),
  });
  const severityChanges: SessionHealthSeverityFilter[] = [];
  const toggledSources: string[] = [];
  const toggledSections: string[] = [];
  const selectedLayers: string[] = [];
  const commands: string[] = [];

  const tree = renderComponent(SessionHealthCenter, {
    health,
    viewModel,
    severityFilter: "all" satisfies SessionHealthSeverityFilter,
    sourceFilters,
    selectedLayerId: null,
    onSetSeverityFilter: (severity) => severityChanges.push(severity),
    onToggleSource: (source) => toggledSources.push(source),
    onCollapseAll: () => commands.push("collapse-all"),
    onExpandAll: () => commands.push("expand-all"),
    onToggleSectionCollapsed: (severity) => toggledSections.push(severity),
    onSelectLayer: (layerId) => selectedLayers.push(layerId),
  });

  click(findButtonByText(tree, "Critical Only"));
  click(findButtonByText(tree, "Preview"));
  click(findButtonByText(tree, "Collapse All"));
  click(findButtonByText(tree, "Expand All"));
  click(findButtonByText(tree, "Collapse Critical"));
  click(findButtonByText(tree, "Focus Layer"));

  assert.deepEqual(severityChanges, ["critical"]);
  assert.deepEqual(toggledSources, ["preview"]);
  assert.deepEqual(commands, ["collapse-all", "expand-all"]);
  assert.deepEqual(toggledSections, ["critical"]);
  assert.deepEqual(selectedLayers, ["layer-subliminal-main"]);
});

function createHealthSnapshot() {
  const baseSession = createSession();

  return collectSessionHealth({
    session: createSession({
      export: {
        format: "wav",
        bitrate_kbps: 320,
        duration_minutes: 720,
        file_stem: "rf64-session",
      },
      layers: [
        baseSession.layers[0],
        baseSession.layers[1],
        createSubliminalLayer({
          id: "layer-subliminal-main",
          enabled: true,
          source: null,
        }),
      ],
    }),
    preview: createPreviewSnapshot({
      warnings: ["audio file extension is not supported: txt"],
    }),
    exportSnapshot: createExportSnapshot({
      warnings: ["export was cancelled"],
      skipped_layer_count: 1,
    }),
    lastState: createProjectStorageSnapshot({
      last_state_exists: false,
    }),
  });
}
