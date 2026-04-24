import { startTransition, useCallback, useEffect, useRef, useState } from "react";
import {
  fetchBootstrapWarnings,
  fetchCurrentSession,
  fetchDefaultExportDirectory,
  fetchDefaultSession,
  fetchPresetCatalog,
  fetchLastStateSnapshot,
  pickExportDirectory,
  prewarmSubliminalAudioSource,
  persistSession,
  pickSubliminalAudioFile,
  saveLayerPreset,
} from "../../lib/desktop";
import { formatBootstrapWarnings } from "../../lib/bootstrapWarnings";
import {
  appendLayerToSession,
  removeLayerFromSession,
} from "../../lib/layerManagement";
import { toUserFacingErrorMessage } from "../../lib/userFacingErrors";
import type {
  Layer,
  LayerFlag,
  PresetCatalog,
  Session,
  LastStateSnapshot,
} from "../../types/session";
import { useDebouncedSessionPersistence } from "../useDebouncedSessionPersistence";
import { useDesktopTransport } from "./useDesktopTransport";

const EXPORT_BITRATES = [128, 192, 256, 320] as const;
const SESSION_SAMPLE_RATES = [44_100, 48_000, 96_000] as const;

export function useDesktopController() {
  const [session, setSession] = useState<Session | null>(null);
  const [presetCatalog, setPresetCatalog] = useState<PresetCatalog | null>(null);
  const [defaultExportDirectory, setDefaultExportDirectory] = useState("");
  const [lastState, setLastState] = useState<LastStateSnapshot | null>(null);
  const [loadingSubliminalSourceLayerIds, setLoadingSubliminalSourceLayerIds] = useState<string[]>([]);
  const [selectedLayerId, setSelectedLayerId] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [startupNotice, setStartupNotice] = useState<string | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const flushPendingSessionSyncRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const clearError = useCallback(() => {
    setErrorMessage(null);
  }, []);

  const reportError = useCallback((error: unknown) => {
    setErrorMessage(toUserFacingErrorMessage(error));
  }, []);

  const syncLastState = useCallback((lastStateSnapshot: LastStateSnapshot) => {
    startTransition(() => {
      setLastState(lastStateSnapshot);
      clearError();
    });
  }, [clearError]);

  const {
    exportSnapshot,
    handleCancelExport,
    handlePausePreview,
    handleStartExport,
    handleStartPreview,
    handleStopPreview,
    isStartingPreview,
    loadTransportState,
    preview,
    refreshActivePreviewIfNeeded,
    replaceTransportState,
  } = useDesktopTransport({
    clearError,
    flushPendingSessionSync: () => flushPendingSessionSyncRef.current(),
    reportError,
    syncLastState,
  });

  const persistAndRefresh = useCallback(async (nextSession: Session) => {
    const saved = await persistSession(nextSession);
    const lastStateSnapshot = await fetchLastStateSnapshot();
    return { saved, lastStateSnapshot };
  }, []);

  const restoreBackendState = useCallback(async (fallbackError: unknown) => {
    try {
      const [restoredSession, lastStateSnapshot] = await Promise.all([
        fetchCurrentSession().catch(fetchDefaultSession),
        fetchLastStateSnapshot(),
      ]);

      sessionRef.current = restoredSession;
      startTransition(() => {
        setSession(restoredSession);
        setLastState(lastStateSnapshot);
        setSelectedLayerId(restoredSession.layers[0]?.id ?? "");
        reportError(fallbackError);
      });

      void loadTransportState()
        .then(replaceTransportState)
        .catch(reportError);
    } catch (restoreError) {
      reportError(restoreError);
    }
  }, [loadTransportState, replaceTransportState, reportError]);

  const { scheduleSessionSync, flushPendingSessionSync } =
    useDebouncedSessionPersistence({
      delayMs: 220,
      persistAndRefresh,
      onPersisted: ({ saved, lastStateSnapshot }, options) => {
        sessionRef.current = saved;
        startTransition(() => {
          setSession(saved);
          setLastState(lastStateSnapshot);
          if (options?.selectedLayerId) {
            setSelectedLayerId(options.selectedLayerId);
          }
          clearError();
        });

        refreshActivePreviewIfNeeded();
      },
      onPersistError: async (error) => {
        await restoreBackendState(error);
      },
    });

  flushPendingSessionSyncRef.current = flushPendingSessionSync;

  useEffect(() => {
    let cancelled = false;

    fetchCurrentSession()
      .catch(fetchDefaultSession)
      .then((currentSession) => {
        if (cancelled) {
          return;
        }

        sessionRef.current = currentSession;
        startTransition(() => {
          setSession(currentSession);
          setSelectedLayerId(currentSession.layers[0]?.id ?? "");
          clearError();
        });

        void loadTransportState()
          .then((transportState) => {
            if (!cancelled) {
              replaceTransportState(transportState);
            }
          })
          .catch((error) => {
            if (!cancelled) {
              reportError(error);
            }
          });

        void fetchPresetCatalog()
          .then((catalog) => {
            if (!cancelled) {
              startTransition(() => setPresetCatalog(catalog));
            }
          })
          .catch((error) => {
            if (!cancelled) {
              reportError(error);
            }
          });

        void fetchDefaultExportDirectory()
          .then((exportDirectory) => {
            if (!cancelled) {
              startTransition(() => setDefaultExportDirectory(exportDirectory));
            }
          })
          .catch((error) => {
            if (!cancelled) {
              reportError(error);
            }
          });

        void fetchLastStateSnapshot()
          .then((lastStateSnapshot) => {
            if (!cancelled) {
              startTransition(() => setLastState(lastStateSnapshot));
            }
          })
          .catch((error) => {
            if (!cancelled) {
              reportError(error);
            }
          });

        void fetchBootstrapWarnings()
          .then((bootstrapWarnings) => {
            if (!cancelled) {
              startTransition(() =>
                setStartupNotice(formatBootstrapWarnings(bootstrapWarnings))
              );
            }
          })
          .catch((error) => {
            if (!cancelled) {
              reportError(error);
            }
          });
      })
      .catch((error) => {
        if (!cancelled) {
          reportError(error);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [clearError, loadTransportState, replaceTransportState, reportError]);

  const applySessionMutation = useCallback((
    recipe: (current: Session) => { nextSession: Session; selectedLayerId?: string } | null,
  ) => {
    const current = sessionRef.current;
    if (!current) {
      return;
    }

    const mutation = recipe(current);
    if (!mutation) {
      return;
    }

    sessionRef.current = mutation.nextSession;

    startTransition(() => {
      setSession(mutation.nextSession);
      if (mutation.selectedLayerId) {
        setSelectedLayerId(mutation.selectedLayerId);
      }
    });

    scheduleSessionSync(
      mutation.nextSession,
      mutation.selectedLayerId ? { selectedLayerId: mutation.selectedLayerId } : undefined,
    );
  }, [scheduleSessionSync]);

  const applySessionUpdate = useCallback((
    recipe: (current: Session) => Session,
    options?: { selectedLayerId?: string },
  ) => {
    applySessionMutation((current) => ({
      nextSession: recipe(current),
      selectedLayerId: options?.selectedLayerId,
    }));
  }, [applySessionMutation]);

  const updateLayer = useCallback((layerId: string, recipe: (layer: Layer) => Layer) => {
    applySessionUpdate((current) => ({
      ...current,
      layers: current.layers.map((layer) =>
        layer.id === layerId ? recipe(layer) : layer,
      ),
    }));
  }, [applySessionUpdate]);

  const resolvedSelectedLayerId =
    session && session.layers.some((layer) => layer.id === selectedLayerId)
      ? selectedLayerId
      : session?.layers[0]?.id ?? "";

  const handleAddLayer = useCallback((
    kind: Layer["kind"],
    options?: { enabled?: boolean },
  ) => {
    applySessionMutation((current) => {
      const mutation = appendLayerToSession(current, presetCatalog, kind);
      if (options?.enabled === undefined) {
        return mutation;
      }

      return {
        ...mutation,
        nextSession: {
          ...mutation.nextSession,
          layers: mutation.nextSession.layers.map((layer) =>
            layer.id === mutation.selectedLayerId
              ? { ...layer, enabled: options.enabled ?? layer.enabled }
              : layer
          ),
        },
      };
    });
  }, [applySessionMutation, presetCatalog]);

  const handleDeleteLayer = useCallback((layerId: string) => {
    applySessionMutation((current) =>
      removeLayerFromSession(current, layerId, resolvedSelectedLayerId)
    );
  }, [applySessionMutation, resolvedSelectedLayerId]);

  const handleSetLayerFlag = useCallback((
    layerId: string,
    flag: LayerFlag,
    value: boolean,
  ) => {
    updateLayer(layerId, (layer) => ({ ...layer, [flag]: value }));
  }, [updateLayer]);

  const handleSetLayerGain = useCallback((layerId: string, nextGain: number) => {
    updateLayer(layerId, (layer) => ({ ...layer, gain: nextGain }));
  }, [updateLayer]);

  const handlePatchLayer = useCallback((layerId: string, recipe: (layer: Layer) => Layer) => {
    updateLayer(layerId, recipe);
  }, [updateLayer]);

  const handlePickSubliminalSource = useCallback(async (layerId: string) => {
    setLoadingSubliminalSourceLayerIds((current) =>
      current.includes(layerId) ? current : [...current, layerId]
    );

    try {
      const imported = await pickSubliminalAudioFile();
      if (!imported) {
        return;
      }

      const currentSession = sessionRef.current;
      const layer = currentSession?.layers.find((candidate) => candidate.id === layerId);
      if (!currentSession || layer?.kind !== "subliminal") {
        return;
      }

      await prewarmSubliminalAudioSource({
        source: imported,
        loopSettings: layer.loop_settings,
        sampleRate: currentSession.sample_rate,
        sessionId: currentSession.id,
        layerId,
      });

      updateLayer(layerId, (layer) =>
        layer.kind === "subliminal" ? { ...layer, source: imported } : layer,
      );
      clearError();
    } catch (error) {
      reportError(error);
    } finally {
      setLoadingSubliminalSourceLayerIds((current) =>
        current.filter((candidate) => candidate !== layerId)
      );
    }
  }, [clearError, reportError, updateLayer]);

  const handleClearSubliminalSource = useCallback((layerId: string) => {
    updateLayer(layerId, (layer) =>
      layer.kind === "subliminal" ? { ...layer, source: null } : layer,
    );
  }, [updateLayer]);

  const handleSetExportFormat = useCallback((format: Session["export"]["format"]) => {
    applySessionUpdate((current) => ({
      ...current,
      export: {
        ...current.export,
        format,
      },
    }));
  }, [applySessionUpdate]);

  const handleSetExportBitrate = useCallback((bitrateKbps: number) => {
    applySessionUpdate((current) => ({
      ...current,
      export: {
        ...current.export,
        bitrate_kbps: normalizeExportBitrate(bitrateKbps),
      },
    }));
  }, [applySessionUpdate]);

  const handleSetExportDuration = useCallback((durationMinutes: number) => {
    const normalized = Number.isFinite(durationMinutes)
      ? clamp(Math.round(durationMinutes), 1, 720)
      : 1;

    applySessionUpdate((current) => ({
      ...current,
      export: {
        ...current.export,
        duration_minutes: normalized,
      },
    }));
  }, [applySessionUpdate]);

  const handleSetExportFileStem = useCallback((fileStem: string) => {
    applySessionUpdate((current) => ({
      ...current,
      export: {
        ...current.export,
        file_stem: sanitizeExportFileStem(fileStem, current.name),
      },
    }));
  }, [applySessionUpdate]);

  const handleSetExportDirectory = useCallback((outputDirectory: string) => {
    applySessionUpdate((current) => ({
      ...current,
      export: {
        ...current.export,
        output_directory: outputDirectory,
      },
    }));
  }, [applySessionUpdate]);

  const handlePickExportDirectory = useCallback(async () => {
    try {
      const currentDirectory = sessionRef.current?.export.output_directory || defaultExportDirectory;
      const pickedDirectory = await pickExportDirectory(currentDirectory);
      if (!pickedDirectory) {
        return;
      }

      handleSetExportDirectory(pickedDirectory);
      clearError();
    } catch (error) {
      reportError(error);
    }
  }, [clearError, defaultExportDirectory, handleSetExportDirectory, reportError]);

  const handleSetSampleRate = useCallback((sampleRate: number) => {
    applySessionUpdate((current) => ({
      ...current,
      sample_rate: normalizeSampleRate(sampleRate),
    }));
  }, [applySessionUpdate]);

  const handleSetPreviewVolume = useCallback((value: number) => {
    const normalized = normalizePercent(value);
    applySessionUpdate((current) => ({
      ...current,
      preview_gain: normalized,
      preview: {
        ...current.preview,
        safe_gain: normalized,
      },
    }));
  }, [applySessionUpdate]);

  const handleSetMasterGain = useCallback((value: number) => {
    applySessionUpdate((current) => ({
      ...current,
      master: {
        ...current.master,
        gain: normalizePercent(value),
      },
    }));
  }, [applySessionUpdate]);

  const handleSaveLayerPreset = useCallback(async (layerId: string, presetName: string) => {
    const currentSession = sessionRef.current;
    const currentLayer = currentSession?.layers.find((candidate) => candidate.id === layerId);
    if (!currentLayer) {
      return;
    }

    try {
      const savedPreset = await saveLayerPreset(currentLayer, presetName);
      if (!savedPreset) {
        return;
      }

      startTransition(() => {
        setPresetCatalog(savedPreset.catalog);
      });

      updateLayer(layerId, (layer) => {
        if (layer.kind === "subliminal") {
          return {
            ...layer,
            preset_id: savedPreset.preset_id,
          };
        }

        return {
          ...layer,
          preset_id: savedPreset.preset_id,
        };
      });
      clearError();
    } catch (error) {
      reportError(error);
    }
  }, [clearError, reportError, updateLayer]);

  return {
    errorMessage,
    exportSnapshot,
    defaultExportDirectory,
    handleAddLayer,
    handleCancelExport: () => void handleCancelExport(),
    handleClearSubliminalSource,
    handleDeleteLayer,
    handlePatchLayer,
    handlePausePreview: () => void handlePausePreview(),
    handlePickExportDirectory,
    handlePickSubliminalSource,
    handleSaveLayerPreset,
    handleSetSampleRate,
    handleSetExportBitrate,
    handleSetExportDuration,
    handleSetExportFileStem,
    handleSetExportFormat,
    handleSetMasterGain,
    handleSetLayerFlag,
    handleSetLayerGain,
    handleSetPreviewVolume,
    handleStartExport: () => void handleStartExport(Boolean(session)),
    handleStartPreview: () => void handleStartPreview(Boolean(session)),
    handleStopPreview: () => void handleStopPreview(),
    isStartingPreview,
    loadingSubliminalSourceLayerIds,
    presetCatalog,
    preview,
    lastState,
    session,
    startupNotice,
  };
}

function sanitizeExportFileStem(fileStem: string, sessionName: string) {
  const raw = (fileStem.trim() || sessionName.trim() || "track")
    .replace(/\s+/g, "-")
    .replace(/[^a-zA-Z0-9_-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  return raw || "track";
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function normalizePercent(value: number) {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return clamp(Math.round(value), 0, 100);
}

function normalizeExportBitrate(value: number) {
  if (!Number.isFinite(value)) {
    return EXPORT_BITRATES[0];
  }

  return EXPORT_BITRATES.reduce((closest, candidate) =>
    Math.abs(candidate - value) < Math.abs(closest - value) ? candidate : closest,
  );
}

function normalizeSampleRate(value: number) {
  if (!Number.isFinite(value)) {
    return SESSION_SAMPLE_RATES[1];
  }

  return SESSION_SAMPLE_RATES.reduce((closest, candidate) =>
    Math.abs(candidate - value) < Math.abs(closest - value) ? candidate : closest,
  );
}
