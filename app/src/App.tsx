import { useState } from "react";
import "./App.css";
import {
  type SimpleDesktopTab,
  SimpleDesktopShell,
} from "./components/simple/SimpleDesktopShell";
import { useDesktopController } from "./hooks/desktop/useDesktopController";

function App() {
  const controller = useDesktopController();
  const [activeTab, setActiveTab] = useState<SimpleDesktopTab>("creator");

  return (
    <div className="app-root">
      {controller.session ? (
        <SimpleDesktopShell
          activeTab={activeTab}
          defaultExportDirectory={controller.defaultExportDirectory}
          errorMessage={controller.errorMessage}
          exportSnapshot={controller.exportSnapshot}
          isStartingPreview={controller.isStartingPreview}
          presetCatalog={controller.presetCatalog}
          preview={controller.preview}
          session={controller.session}
          startupNotice={controller.startupNotice}
          onAddLayer={controller.handleAddLayer}
          onCancelExport={controller.handleCancelExport}
          onClearSubliminalSource={controller.handleClearSubliminalSource}
          onDeleteLayer={controller.handleDeleteLayer}
          onPatchLayer={controller.handlePatchLayer}
          onPausePreview={controller.handlePausePreview}
          onPickExportDirectory={controller.handlePickExportDirectory}
          onPickSubliminalSource={controller.handlePickSubliminalSource}
          onSaveLayerPreset={controller.handleSaveLayerPreset}
          loadingSubliminalSourceLayerIds={controller.loadingSubliminalSourceLayerIds}
          onSetActiveTab={setActiveTab}
          onSetExportBitrate={controller.handleSetExportBitrate}
          onSetExportDuration={controller.handleSetExportDuration}
          onSetExportFileStem={controller.handleSetExportFileStem}
          onSetExportFormat={controller.handleSetExportFormat}
          onSetLayerFlag={controller.handleSetLayerFlag}
          onSetLayerGain={controller.handleSetLayerGain}
          onSetMasterGain={controller.handleSetMasterGain}
          onSetPreviewVolume={controller.handleSetPreviewVolume}
          onSetSampleRate={controller.handleSetSampleRate}
          onStartExport={controller.handleStartExport}
          onStartPreview={controller.handleStartPreview}
          onStopPreview={controller.handleStopPreview}
        />
      ) : (
        <div className="loading-state">
          <span className="loading-state__eyebrow">Booting</span>
          <h1>Loading Last State</h1>
          <p>Preparing last-state restore and continuous preview.</p>
        </div>
      )}
    </div>
  );
}

export default App;
