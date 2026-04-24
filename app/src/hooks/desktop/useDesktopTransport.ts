import {
  startTransition,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  fetchExportSnapshot,
  fetchPreviewSnapshot,
  fetchLastStateSnapshot,
  requestExportCancel,
  requestExportStart,
  requestPreviewPause,
  requestPreviewStart,
  requestPreviewStop,
} from "../../lib/desktop";
import type {
  ExportSnapshot,
  PreviewSnapshot,
  LastStateSnapshot,
} from "../../types/session";

export interface DesktopTransportState {
  exportState: ExportSnapshot;
  previewState: PreviewSnapshot;
}

interface UseDesktopTransportOptions {
  clearError: () => void;
  flushPendingSessionSync: () => Promise<void>;
  reportError: (error: unknown) => void;
  syncLastState: (lastStateSnapshot: LastStateSnapshot) => void;
}

export function useDesktopTransport({
  clearError,
  flushPendingSessionSync,
  reportError,
  syncLastState,
}: UseDesktopTransportOptions) {
  const [preview, setPreview] = useState<PreviewSnapshot | null>(null);
  const [exportSnapshot, setExportSnapshot] = useState<ExportSnapshot | null>(null);
  const [isStartingPreview, setIsStartingPreview] = useState(false);
  const previewRef = useRef<PreviewSnapshot | null>(null);
  const previewStartInFlightRef = useRef(false);

  useEffect(() => {
    previewRef.current = preview;
  }, [preview]);

  const applyPreviewSnapshot = useEffectEvent((snapshot: PreviewSnapshot) => {
    startTransition(() => {
      setPreview(snapshot);
      clearError();
    });
  });

  const applyExportSnapshot = useEffectEvent((snapshot: ExportSnapshot) => {
    startTransition(() => {
      setExportSnapshot(snapshot);
      clearError();
    });
  });

  const refreshPreviewSnapshot = useEffectEvent(async () => {
    try {
      applyPreviewSnapshot(await fetchPreviewSnapshot());
    } catch (error) {
      reportError(error);
    }
  });

  useEffect(() => {
    if (preview?.status !== "running" && !preview?.refresh_pending) {
      return;
    }

    let cancelled = false;
    let timeoutId: number | null = null;

    const tick = async () => {
      try {
        const snapshot = await fetchPreviewSnapshot();
        if (cancelled) {
          return;
        }

        applyPreviewSnapshot(snapshot);
      } catch (error) {
        if (!cancelled) {
          reportError(error);
        }
      } finally {
        if (!cancelled) {
          timeoutId = window.setTimeout(() => {
            void tick();
          }, 250);
        }
      }
    };

    timeoutId = window.setTimeout(() => {
      void tick();
    }, 250);

    return () => {
      cancelled = true;
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [applyPreviewSnapshot, preview?.refresh_pending, preview?.status, reportError]);

  useEffect(() => {
    if (
      exportSnapshot?.status !== "running" &&
      exportSnapshot?.status !== "cancelling"
    ) {
      return;
    }

    let cancelled = false;
    let timeoutId: number | null = null;

    const tick = async () => {
      try {
        const snapshot = await fetchExportSnapshot();
        if (cancelled) {
          return;
        }

        applyExportSnapshot(snapshot);
      } catch (error) {
        if (!cancelled) {
          reportError(error);
        }
      } finally {
        if (!cancelled) {
          timeoutId = window.setTimeout(() => {
            void tick();
          }, 250);
        }
      }
    };

    timeoutId = window.setTimeout(() => {
      void tick();
    }, 250);

    return () => {
      cancelled = true;
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [applyExportSnapshot, exportSnapshot?.status, reportError]);

  const loadTransportState = useCallback(async (): Promise<DesktopTransportState> => {
    const [previewState, exportState] = await Promise.all([
      fetchPreviewSnapshot(),
      fetchExportSnapshot(),
    ]);

    return { previewState, exportState };
  }, []);

  const replaceTransportState = useCallback(({ exportState, previewState }: DesktopTransportState) => {
    startTransition(() => {
      setPreview(previewState);
      setExportSnapshot(exportState);
      clearError();
    });
  }, [clearError]);

  const refreshActivePreviewIfNeeded = useCallback(() => {
    if (
      previewRef.current?.status === "running" ||
      previewRef.current?.status === "paused"
    ) {
      void refreshPreviewSnapshot();
    }
  }, [refreshPreviewSnapshot]);

  const handleStartPreview = useCallback(async (hasSession: boolean) => {
    if (!hasSession || previewStartInFlightRef.current) {
      return;
    }

    previewStartInFlightRef.current = true;
    startTransition(() => {
      setIsStartingPreview(true);
    });

    try {
      await flushPendingSessionSync();
      const [snapshot, lastStateSnapshot] = await Promise.all([
        requestPreviewStart(),
        fetchLastStateSnapshot(),
      ]);

      applyPreviewSnapshot(snapshot);
      syncLastState(lastStateSnapshot);
    } catch (error) {
      reportError(error);
    } finally {
      previewStartInFlightRef.current = false;
      startTransition(() => {
        setIsStartingPreview(false);
      });
    }
  }, [
    applyPreviewSnapshot,
    flushPendingSessionSync,
    reportError,
    syncLastState,
  ]);

  const handlePausePreview = useCallback(async () => {
    try {
      applyPreviewSnapshot(await requestPreviewPause());
    } catch (error) {
      reportError(error);
    }
  }, [applyPreviewSnapshot, reportError]);

  const handleStopPreview = useCallback(async () => {
    try {
      applyPreviewSnapshot(await requestPreviewStop());
    } catch (error) {
      reportError(error);
    }
  }, [applyPreviewSnapshot, reportError]);

  const handleStartExport = useCallback(async (hasSession: boolean) => {
    if (!hasSession) {
      return;
    }

    try {
      await flushPendingSessionSync();
      applyExportSnapshot(await requestExportStart());
    } catch (error) {
      reportError(error);
    }
  }, [applyExportSnapshot, flushPendingSessionSync, reportError]);

  const handleCancelExport = useCallback(async () => {
    try {
      applyExportSnapshot(await requestExportCancel());
    } catch (error) {
      reportError(error);
    }
  }, [applyExportSnapshot, reportError]);

  return useMemo(() => ({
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
  }), [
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
  ]);
}
