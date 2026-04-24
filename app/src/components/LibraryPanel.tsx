import type {
  LibraryCatalogContentFilter,
  LibraryCatalogPresetFilter,
  LibraryCatalogViewModel,
} from "../lib/libraryCatalogView";
import type {
  Layer,
  LastStateSnapshot,
  Session,
} from "../types/session";
import { getLayerKindLabel } from "../types/session";
import { ProjectWorkflowCockpit } from "./library/ProjectWorkflowCockpit";
import { LibraryCatalogBrowser } from "./LibraryCatalogBrowser";

interface LibraryPanelProps {
  session: Session;
  selectedLayerId: string;
  lastState: LastStateSnapshot | null;
  catalogSearchQuery: string;
  catalogContentFilter: LibraryCatalogContentFilter;
  catalogPresetFilter: LibraryCatalogPresetFilter;
  catalogViewModel: LibraryCatalogViewModel;
  onAddLayer: (kind: Layer["kind"]) => void;
  onAddLayerFromPreset: (kind: Layer["kind"], presetId: string) => void;
  onSelectLayer: (layerId: string) => void;
  onApplySessionTemplate: (templateId: string) => void;
  onApplyLayerPreset: (presetId: string) => void;
  onSaveLastState: () => void;
  onRestoreLastState: () => void;
  onCatalogSearchQueryChange: (query: string) => void;
  onSetCatalogContentFilter: (filter: LibraryCatalogContentFilter) => void;
  onSetCatalogPresetFilter: (filter: LibraryCatalogPresetFilter) => void;
  onResetCatalogFilters: () => void;
}

export function LibraryPanel({
  session,
  selectedLayerId,
  lastState,
  catalogSearchQuery,
  catalogContentFilter,
  catalogPresetFilter,
  catalogViewModel,
  onAddLayer,
  onAddLayerFromPreset,
  onSelectLayer,
  onApplySessionTemplate,
  onApplyLayerPreset,
  onSaveLastState,
  onRestoreLastState,
  onCatalogSearchQueryChange,
  onSetCatalogContentFilter,
  onSetCatalogPresetFilter,
  onResetCatalogFilters,
}: LibraryPanelProps) {
  const layerCounts = countLayersByKind(session.layers);

  return (
    <aside className="panel panel--sidebar">
      <div className="panel__header">
        <span className="eyebrow">Session Library</span>
        <h1>{session.name}</h1>
        <p className="panel__lead">
          One session combines Noise, Binaural Beats and Audio Loops as separate layers on a
          shared master path.
        </p>
      </div>

      <section className="panel__section overview-card">
        <div>
          <span className="overview-card__label">Sample Rate</span>
          <strong>{session.sample_rate.toLocaleString()} Hz</strong>
        </div>
        <div>
          <span className="overview-card__label">Export</span>
          <strong>
            {session.export.format.toUpperCase()} / {session.export.bitrate_kbps} kbps
          </strong>
        </div>
        <div>
          <span className="overview-card__label">Duration</span>
          <strong>{session.export.duration_minutes} min</strong>
        </div>
      </section>

      <section className="panel__section">
        <div className="section-title-row">
          <h2>Build Layer Stack</h2>
          <span className="section-tag">{session.layers.length} live layers</span>
        </div>
        <div className="quick-start-grid">
          <QuickAddCard
            kind="noise"
            count={layerCounts.noise}
            title="Add Noise Bed"
            description="Adds another texture layer with its own preset starting point and wobble."
            onClick={() => onAddLayer("noise")}
          />
          <QuickAddCard
            kind="binaural"
            count={layerCounts.binaural}
            title="Add Binaural Pulse"
            description="Adds another carrier-plus-beat layer for stacked neuro-acoustic sessions."
            onClick={() => onAddLayer("binaural")}
          />
          <QuickAddCard
            kind="subliminal"
            count={layerCounts.subliminal}
            title="Add Audio Loop"
            description="Creates another imported loop lane with its own gain, loop and wobble settings."
            onClick={() => onAddLayer("subliminal")}
          />
        </div>
      </section>

      <section className="panel__section">
        <ProjectWorkflowCockpit
          session={session}
          lastState={lastState}
          onSaveLastState={onSaveLastState}
          onRestoreLastState={onRestoreLastState}
        />
      </section>

      <section className="panel__section">
        <div className="section-title-row">
          <h2>Layer Sources</h2>
          <span className="section-tag">{session.layers.length} active lanes</span>
        </div>
        <div className="library-layer-list">
          {session.layers.map((layer) => (
            <button
              key={layer.id}
              type="button"
              className={[
                "library-layer-button",
                layer.id === selectedLayerId ? "is-selected" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              onClick={() => onSelectLayer(layer.id)}
            >
              <span className={`kind-pill kind-pill--${layer.kind}`}>
                {getLayerKindLabel(layer.kind)}
              </span>
              <strong>{layer.name}</strong>
              <span>{describeLayer(layer)}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="panel__section">
        <LibraryCatalogBrowser
          searchQuery={catalogSearchQuery}
          contentFilter={catalogContentFilter}
          presetFilter={catalogPresetFilter}
          viewModel={catalogViewModel}
          onSearchQueryChange={onCatalogSearchQueryChange}
          onSetContentFilter={onSetCatalogContentFilter}
          onSetPresetFilter={onSetCatalogPresetFilter}
          onResetFilters={onResetCatalogFilters}
          onApplySessionTemplate={onApplySessionTemplate}
          onApplyLayerPreset={onApplyLayerPreset}
          onAddLayerFromPreset={onAddLayerFromPreset}
        />
      </section>
    </aside>
  );
}

function QuickAddCard({
  kind,
  count,
  title,
  description,
  onClick,
}: {
  kind: Layer["kind"];
  count: number;
  title: string;
  description: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`quick-add-card quick-add-card--${kind}`}
      onClick={onClick}
    >
      <span className={`kind-pill kind-pill--${kind}`}>{getLayerKindLabel(kind)}</span>
      <strong>{title}</strong>
      <p>{description}</p>
      <small>{count} already in session</small>
    </button>
  );
}

function countLayersByKind(layers: Layer[]) {
  return layers.reduce(
    (counts, layer) => {
      counts[layer.kind] += 1;
      return counts;
    },
    {
      noise: 0,
      binaural: 0,
      subliminal: 0,
    } satisfies Record<Layer["kind"], number>,
  );
}

function describeLayer(layer: Layer) {
  switch (layer.kind) {
    case "noise":
      return `${layer.preset_id} / wobble ${Math.round(layer.wobble.depth)}%`;
    case "binaural":
      return `${layer.beat_frequency_hz.toFixed(1)} Hz beat / carrier ${Math.round(
        layer.carrier_frequency_hz,
      )} Hz`;
    case "subliminal":
      return layer.source
        ? `${layer.source.file_name} / ${layer.source.channels} ch / ${Math.round(
            layer.loop_settings.crossfade_ms,
          )} ms crossfade`
        : "Ready for imported file";
  }
}
