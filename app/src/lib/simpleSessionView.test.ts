import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSimpleSessionViewModel } from "./simpleSessionView";
import {
  createImportedAudioFile,
  createNoiseLayer,
  createSession,
  createSubliminalLayer,
} from "../test/fixtures/sessionFixtures";

test("buildSimpleSessionViewModel summarizes simple layer sections", () => {
  const viewModel = buildSimpleSessionViewModel({
    session: createSession(),
  });

  assert.equal(viewModel.sections.noise.summary, "1 Layer / 1 Active");
  assert.equal(viewModel.sections.noise.layers[0]?.title, "Noise 1");
  assert.equal(viewModel.sections.noise.layers[0]?.status.label, "Active");
});

test("buildSimpleSessionViewModel keeps all layers visible in section summaries", () => {
  const session = createSession({
    layers: [
      createNoiseLayer(),
      createNoiseLayer({
        id: "layer-noise-secondary",
        name: "Pink Wash",
        enabled: false,
      }),
      createSession().layers[1],
      createSubliminalLayer({
        enabled: true,
        source: createImportedAudioFile({ file_name: "loop-a.mp3", duration_seconds: 9.2 }),
      }),
      createSubliminalLayer({
        id: "layer-subliminal-extra",
        name: "Loop B",
        enabled: true,
        source: null,
      }),
    ],
  });

  const viewModel = buildSimpleSessionViewModel({
    session,
  });

  assert.equal(viewModel.sections.noise.summary, "2 Layers / 1 Active");
  assert.equal(viewModel.sections.noise.layers[1]?.title, "Noise 2");
  assert.equal(viewModel.sections.noise.layers[1]?.status.label, "Disabled");
  assert.equal(viewModel.sections.subliminal.summary, "2 Layers / 1 Active / 1 Waiting");
  assert.equal(viewModel.sections.subliminal.layers[0]?.note, "loop-a.mp3 / 2 ch / 9 s");
  assert.equal(viewModel.sections.subliminal.layers[1]?.status.label, "Waiting For File");
});
