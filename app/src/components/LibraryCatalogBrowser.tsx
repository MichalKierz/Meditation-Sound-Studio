import type {
  LibraryCatalogContentFilter,
  LibraryCatalogPresetFilter,
  LibraryCatalogViewModel,
} from "../lib/libraryCatalogView";
import type { Layer } from "../types/session";

interface LibraryCatalogBrowserProps {
  searchQuery: string;
  contentFilter: LibraryCatalogContentFilter;
  presetFilter: LibraryCatalogPresetFilter;
  viewModel: LibraryCatalogViewModel;
  onSearchQueryChange: (query: string) => void;
  onSetContentFilter: (filter: LibraryCatalogContentFilter) => void;
  onSetPresetFilter: (filter: LibraryCatalogPresetFilter) => void;
  onResetFilters: () => void;
  onApplySessionTemplate: (templateId: string) => void;
  onApplyLayerPreset: (presetId: string) => void;
  onAddLayerFromPreset: (kind: Layer["kind"], presetId: string) => void;
}

export function LibraryCatalogBrowser({
  searchQuery,
  contentFilter,
  presetFilter,
  viewModel,
  onSearchQueryChange,
  onSetContentFilter,
  onSetPresetFilter,
  onResetFilters,
  onApplySessionTemplate,
  onApplyLayerPreset,
  onAddLayerFromPreset,
}: LibraryCatalogBrowserProps) {
  const hidesTemplates = contentFilter === "presets";
  const hidesPresets = contentFilter === "templates";
  const browserIsEmpty =
    (hidesTemplates || viewModel.visibleTemplateCount === 0) &&
    (hidesPresets || viewModel.visiblePresetCount === 0);

  return (
    <div className="library-catalog">
      <div className="section-title-row">
        <h2>Catalog Browser</h2>
        <span className="section-tag">
          {viewModel.contentCounts.all} catalog items
        </span>
      </div>

      <div className="library-catalog__toolbar">
        <label className="field">
          <div className="field__label-row">
            <span>Search Catalog</span>
            <strong>
              {viewModel.visibleTemplateCount + viewModel.visiblePresetCount} visible
            </strong>
          </div>
          <input
            className="field__input"
            type="text"
            value={searchQuery}
            placeholder="Search templates, presets, tags or engine type"
            onChange={(event) => onSearchQueryChange(event.target.value)}
          />
          <small>
            Searches names, descriptions, template tags and layer preset engine
            types.
          </small>
        </label>

        <div className="library-catalog__filter-group">
          <span className="overview-card__label">Content Filter</span>
          <div className="library-catalog__chip-row">
            <FilterButton
              label="Everything"
              count={viewModel.contentCounts.all}
              isActive={contentFilter === "all"}
              onClick={() => onSetContentFilter("all")}
            />
            <FilterButton
              label="Templates"
              count={viewModel.contentCounts.templates}
              isActive={contentFilter === "templates"}
              onClick={() => onSetContentFilter("templates")}
            />
            <FilterButton
              label="Presets"
              count={viewModel.contentCounts.presets}
              isActive={contentFilter === "presets"}
              onClick={() => onSetContentFilter("presets")}
            />
          </div>
        </div>

        <div className="library-catalog__filter-group">
          <span className="overview-card__label">Preset Scope</span>
          <div className="library-catalog__chip-row">
            <FilterButton
              label="Focused Layer"
              count={viewModel.presetCounts.selected_layer}
              isActive={presetFilter === "selected_layer"}
              onClick={() => onSetPresetFilter("selected_layer")}
            />
            <FilterButton
              label="All Engines"
              count={viewModel.presetCounts.all}
              isActive={presetFilter === "all"}
              onClick={() => onSetPresetFilter("all")}
            />
            <FilterButton
              label="Noise"
              count={viewModel.presetCounts.noise}
              isActive={presetFilter === "noise"}
              onClick={() => onSetPresetFilter("noise")}
            />
            <FilterButton
              label="Binaural"
              count={viewModel.presetCounts.binaural}
              isActive={presetFilter === "binaural"}
              onClick={() => onSetPresetFilter("binaural")}
            />
            <FilterButton
              label="Subliminal"
              count={viewModel.presetCounts.subliminal}
              isActive={presetFilter === "subliminal"}
              onClick={() => onSetPresetFilter("subliminal")}
            />
          </div>
        </div>

        <div className="library-catalog__actions">
          <button
            type="button"
            className="chip"
            disabled={!viewModel.filtersActive}
            onClick={onResetFilters}
          >
            Reset Browser
          </button>
        </div>
      </div>

      <div className="library-catalog__focus-card">
        <span className="overview-card__label">Focused Layer</span>
        <strong>
          {viewModel.selectedLayerName && viewModel.selectedLayerKindLabel
            ? `${viewModel.selectedLayerName} / ${viewModel.selectedLayerKindLabel}`
            : "No active layer"}
        </strong>
        <p>
          {viewModel.selectedLayerBoundPresetName
            ? `Currently bound preset: ${viewModel.selectedLayerBoundPresetName}.`
            : viewModel.selectedLayerHasCompatiblePresets
              ? "The selected layer has compatible catalog presets, but it is not bound to a library preset."
              : "Select a layer so the browser can highlight compatible presets for quick use."}
        </p>
      </div>

      <p className="library-catalog__summary">
        {formatCatalogSummary(viewModel, contentFilter)}
      </p>

      {browserIsEmpty ? (
        <div className="library-catalog__empty">
          <strong>No catalog items match the current browser filters.</strong>
          <p>
            Change the search or preset scope to return to the full template and
            preset catalog.
          </p>
          <div className="panel-actions">
            <button
              type="button"
              className="action-button action-button--primary"
              onClick={onResetFilters}
            >
              Show Full Catalog
            </button>
          </div>
        </div>
      ) : null}

      {!hidesTemplates && viewModel.visibleTemplateCount > 0 ? (
        <div className="library-catalog__section">
          <div className="section-title-row">
            <h2>Session Templates</h2>
            <span className="section-tag">{viewModel.visibleTemplateCount} visible</span>
          </div>
          <div className="template-grid">
            {viewModel.visibleTemplates.map((template) => (
              <button
                key={template.id}
                type="button"
                className="template-button"
                onClick={() => onApplySessionTemplate(template.id)}
              >
                <span
                  className="template-accent"
                  style={{ background: template.accentHex }}
                  aria-hidden="true"
                />
                <strong>{template.name}</strong>
                <span>{template.description}</span>
                <small>
                  {template.recommendedDurationMinutes} min / {template.tags.join(" / ")}
                </small>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {!hidesPresets && viewModel.visiblePresetCount > 0 ? (
        <div className="library-catalog__section">
          <div className="section-title-row">
            <h2>Layer Presets</h2>
            <span className="section-tag">{viewModel.visiblePresetCount} visible</span>
          </div>
          <div className="library-catalog__preset-grid">
            {viewModel.visiblePresets.map((preset) => (
              <article key={preset.id} className="library-catalog__preset-card">
                <div className="library-catalog__preset-top">
                  <div className="library-catalog__preset-meta">
                    <span className={`kind-pill kind-pill--${preset.kind}`}>
                      {preset.kindLabel}
                    </span>
                    <span className="section-tag">
                      {preset.isBoundToSelectedLayer
                        ? "Bound"
                        : preset.canApplyToSelectedLayer
                          ? "Compatible"
                          : "Needs matching layer"}
                    </span>
                  </div>
                  <span
                    className="template-accent library-catalog__accent"
                    style={{ background: preset.accentHex }}
                    aria-hidden="true"
                  />
                </div>

                <strong>{preset.name}</strong>
                <p>{preset.description}</p>
                <small>{preset.applyHint}</small>

                <div className="panel-actions">
                  <button
                    type="button"
                    className="action-button action-button--primary"
                    disabled={!preset.canApplyToSelectedLayer}
                    onClick={() => onApplyLayerPreset(preset.id)}
                    title={preset.applyHint}
                  >
                    {`Apply ${preset.name} to Selected Layer`}
                  </button>
                  <button
                    type="button"
                    className="action-button"
                    onClick={() => onAddLayerFromPreset(preset.kind, preset.id)}
                  >
                    {`Add ${preset.name} as New Layer`}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function FilterButton({
  label,
  count,
  isActive,
  onClick,
}: {
  label: string;
  count: number;
  isActive: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={["chip", isActive ? "chip--active" : ""].filter(Boolean).join(" ")}
      aria-pressed={isActive}
      onClick={onClick}
    >
      {label}
      <span className="library-catalog__chip-count">{count}</span>
    </button>
  );
}

function formatCatalogSummary(
  viewModel: LibraryCatalogViewModel,
  contentFilter: LibraryCatalogContentFilter,
) {
  if (!viewModel.filtersActive) {
    return `Catalog shows ${viewModel.totalTemplateCount} ${formatCount(viewModel.totalTemplateCount, "template")} and ${viewModel.totalPresetCount} ${formatCount(viewModel.totalPresetCount, "preset")}.`;
  }

  if (contentFilter === "templates") {
    return `Visible templates: ${viewModel.visibleTemplateCount}/${viewModel.totalTemplateCount}.`;
  }

  if (contentFilter === "presets") {
    return `Visible presets: ${viewModel.visiblePresetCount}/${viewModel.totalPresetCount}.`;
  }

  return `Visible templates: ${viewModel.visibleTemplateCount}/${viewModel.totalTemplateCount}. Visible presets: ${viewModel.visiblePresetCount}/${viewModel.totalPresetCount}.`;
}

function formatCount(
  count: number,
  singular: string,
  plural = `${singular}s`,
) {
  return count === 1 ? singular : plural;
}
