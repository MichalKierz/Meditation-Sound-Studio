import { buildSimpleSessionViewModel } from "../../lib/simpleSessionView";
import type {
  ExportSnapshot,
  Layer,
  PresetCatalog,
  PreviewSnapshot,
  Session,
} from "../../types/session";
import { CreationTab } from "./CreationTab";
import { ExportTab } from "./ExportTab";
import { TransportStrip } from "./TransportStrip";

export type SimpleDesktopTab = "creator" | "export";

interface SimpleDesktopShellProps {
  activeTab: SimpleDesktopTab;
  defaultExportDirectory: string;
  errorMessage: string | null;
  exportSnapshot: ExportSnapshot | null;
  isStartingPreview: boolean;
  loadingSubliminalSourceLayerIds: string[];
  presetCatalog: PresetCatalog | null;
  preview: PreviewSnapshot | null;
  session: Session;
  startupNotice: string | null;
  onAddLayer: (kind: Layer["kind"], options?: { enabled?: boolean }) => void;
  onCancelExport: () => void;
  onClearSubliminalSource: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onPatchLayer: (layerId: string, recipe: (layer: Layer) => Layer) => void;
  onPausePreview: () => void;
  onPickExportDirectory: () => void;
  onPickSubliminalSource: (layerId: string) => void;
  onSaveLayerPreset: (layerId: string, presetName: string) => Promise<void>;
  onSetActiveTab: (tab: SimpleDesktopTab) => void;
  onSetExportBitrate: (bitrate: number) => void;
  onSetExportDuration: (minutes: number) => void;
  onSetExportFileStem: (fileStem: string) => void;
  onSetExportFormat: (format: Session["export"]["format"]) => void;
  onSetLayerFlag: (layerId: string, flag: "enabled", value: boolean) => void;
  onSetLayerGain: (layerId: string, gain: number) => void;
  onSetMasterGain: (value: number) => void;
  onSetPreviewVolume: (value: number) => void;
  onSetSampleRate: (sampleRate: number) => void;
  onStartExport: () => void;
  onStartPreview: () => void;
  onStopPreview: () => void;
}

export function SimpleDesktopShell({
  activeTab,
  defaultExportDirectory,
  errorMessage,
  exportSnapshot,
  isStartingPreview,
  loadingSubliminalSourceLayerIds,
  presetCatalog,
  preview,
  session,
  startupNotice,
  onAddLayer,
  onCancelExport,
  onClearSubliminalSource,
  onDeleteLayer,
  onPatchLayer,
  onPausePreview,
  onPickExportDirectory,
  onPickSubliminalSource,
  onSaveLayerPreset,
  onSetActiveTab,
  onSetExportBitrate,
  onSetExportDuration,
  onSetExportFileStem,
  onSetExportFormat,
  onSetLayerFlag,
  onSetLayerGain,
  onSetMasterGain,
  onSetPreviewVolume,
  onSetSampleRate,
  onStartExport,
  onStartPreview,
  onStopPreview,
}: SimpleDesktopShellProps) {
  const viewModel = buildSimpleSessionViewModel({
    session,
  });

  return (
    <div className="simple-shell">
      <header className="simple-header">
        <div className="simple-tabs" role="tablist" aria-label="main tabs">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "creator"}
            className={tabClassName(activeTab === "creator")}
            onClick={() => onSetActiveTab("creator")}
          >
            Creator
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "export"}
            className={tabClassName(activeTab === "export")}
            onClick={() => onSetActiveTab("export")}
          >
            Export
          </button>
        </div>

        {errorMessage ? <div className="simple-banner simple-banner--error">{errorMessage}</div> : null}
        {startupNotice ? <div className="simple-banner">{startupNotice}</div> : null}
      </header>

      <main className="simple-main">
        {activeTab === "creator" ? (
          <CreationTab
            session={session}
            presetCatalog={presetCatalog}
            viewModel={viewModel}
            onAddLayer={onAddLayer}
            onPatchLayer={onPatchLayer}
            onPickSubliminalSource={onPickSubliminalSource}
            onClearSubliminalSource={onClearSubliminalSource}
            onDeleteLayer={onDeleteLayer}
            loadingSubliminalSourceLayerIds={loadingSubliminalSourceLayerIds}
            onSetLayerFlag={onSetLayerFlag}
            onSetLayerGain={onSetLayerGain}
            onSetMasterGain={onSetMasterGain}
            onSetSampleRate={onSetSampleRate}
            onSaveLayerPreset={onSaveLayerPreset}
          />
        ) : (
          <ExportTab
            defaultExportDirectory={defaultExportDirectory}
            session={session}
            exportSnapshot={exportSnapshot}
            onCancelExport={onCancelExport}
            onPickExportDirectory={onPickExportDirectory}
            onSetExportBitrate={onSetExportBitrate}
            onSetExportDuration={onSetExportDuration}
            onSetExportFileStem={onSetExportFileStem}
            onSetExportFormat={onSetExportFormat}
            onStartExport={onStartExport}
          />
        )}
      </main>

      <TransportStrip
        isStartingPreview={isStartingPreview}
        session={session}
        preview={preview}
        onPause={onPausePreview}
        onSetPreviewVolume={onSetPreviewVolume}
        onStart={onStartPreview}
        onStop={onStopPreview}
      />
    </div>
  );
}

function tabClassName(isActive: boolean) {
  return ["simple-tab-button", isActive ? "simple-tab-button--active" : ""]
    .filter(Boolean)
    .join(" ");
}
