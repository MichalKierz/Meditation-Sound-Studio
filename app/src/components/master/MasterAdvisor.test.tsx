import assert from "node:assert/strict";
import { test } from "node:test";
import { MasterAdvisor } from "./MasterAdvisor";
import { buildMasterStageViewModel } from "../../lib/masterStageViewModel";
import { applyMasterProfile } from "../../lib/masterProfiles";
import {
  createPreviewSnapshot,
  createSession,
} from "../../test/fixtures/sessionFixtures";
import {
  click,
  findButtonByText,
  renderComponent,
  treeIncludesText,
} from "../../test/reactTree";

test("MasterAdvisor highlights the current curated profile", () => {
  const session = applyMasterProfile(createSession(), "balanced_flow");
  const tree = renderComponent(MasterAdvisor, {
    viewModel: buildMasterStageViewModel(
      session,
      createPreviewSnapshot({ status: "stopped" }),
    ),
    onApplyProfile: () => undefined,
  });

  const currentButton = findButtonByText(tree, "Current Profile");

  assert.equal(treeIncludesText(tree, "Balanced Flow"), true);
  assert.equal(currentButton.props.disabled, true);
});

test("MasterAdvisor routes profile application actions", () => {
  const appliedProfiles: string[] = [];
  const tree = renderComponent(MasterAdvisor, {
    viewModel: buildMasterStageViewModel(
      createSession(),
      createPreviewSnapshot({ status: "running" }),
    ),
    onApplyProfile: (profileId) => appliedProfiles.push(profileId),
  });

  click(findButtonByText(tree, "Apply Quiet Focus"));

  assert.deepEqual(appliedProfiles, ["quiet_focus"]);
});
