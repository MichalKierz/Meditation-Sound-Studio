import assert from "node:assert/strict";
import { test } from "node:test";
import { ExportAdvisor } from "./ExportAdvisor";
import { buildExportStageViewModel } from "../../lib/exportStageViewModel";
import { createSession } from "../../test/fixtures/sessionFixtures";
import {
  click,
  findButtonByText,
  renderComponent,
  treeIncludesText,
} from "../../test/reactTree";

test("ExportAdvisor highlights the current long-form profile and RF64 compatibility", () => {
  const session = createSession({
    sample_rate: 96_000,
    export: {
      format: "wav",
      bitrate_kbps: 320,
      duration_minutes: 240,
      file_stem: "long-form-archive",
    },
  });

  const tree = renderComponent(ExportAdvisor, {
    viewModel: buildExportStageViewModel(session, null),
    onApplyProfile: () => undefined,
    onSetDuration: () => undefined,
  });

  const currentButton = findButtonByText(tree, "Current Profile");

  assert.equal(treeIncludesText(tree, "Long-Form Archive WAV"), true);
  assert.equal(treeIncludesText(tree, "Modern players"), true);
  assert.equal(currentButton.props.disabled, true);
});

test("ExportAdvisor routes curated profile and quick-duration actions", () => {
  const appliedProfiles: string[] = [];
  const durationChanges: number[] = [];

  const tree = renderComponent(ExportAdvisor, {
    viewModel: buildExportStageViewModel(createSession(), null),
    onApplyProfile: (profileId) => appliedProfiles.push(profileId),
    onSetDuration: (duration) => durationChanges.push(duration),
  });

  click(findButtonByText(tree, "Apply Night Session MP3"));
  click(findButtonByText(tree, "Set 30 min"));

  assert.deepEqual(appliedProfiles, ["night_session_mp3"]);
  assert.deepEqual(durationChanges, [30]);
});
