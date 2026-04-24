import { useEffect, useRef } from "react";
import type { Session, LastStateSnapshot } from "../types/session";

interface SessionSyncOptions {
  selectedLayerId?: string;
}

interface PersistResult {
  saved: Session;
  lastStateSnapshot: LastStateSnapshot;
}

interface UseDebouncedSessionPersistenceOptions {
  delayMs?: number;
  persistAndRefresh: (session: Session) => Promise<PersistResult>;
  onPersisted: (result: PersistResult, options?: SessionSyncOptions) => void;
  onPersistError: (error: unknown) => Promise<void> | void;
}

export function useDebouncedSessionPersistence({
  delayMs = 220,
  persistAndRefresh,
  onPersisted,
  onPersistError,
}: UseDebouncedSessionPersistenceOptions) {
  const timerRef = useRef<number | null>(null);
  const queuedSessionRef = useRef<Session | null>(null);
  const queuedOptionsRef = useRef<SessionSyncOptions | undefined>(undefined);
  const inFlightPromiseRef = useRef<Promise<void> | null>(null);
  const disposedRef = useRef(false);
  const persistAndRefreshRef = useRef(persistAndRefresh);
  const onPersistedRef = useRef(onPersisted);
  const onPersistErrorRef = useRef(onPersistError);

  useEffect(() => {
    persistAndRefreshRef.current = persistAndRefresh;
  }, [persistAndRefresh]);

  useEffect(() => {
    onPersistedRef.current = onPersisted;
  }, [onPersisted]);

  useEffect(() => {
    onPersistErrorRef.current = onPersistError;
  }, [onPersistError]);

  useEffect(() => {
    return () => {
      disposedRef.current = true;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const scheduleSessionSync = (session: Session, options?: SessionSyncOptions) => {
    queuedSessionRef.current = session;
    queuedOptionsRef.current = options;

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }

    timerRef.current = window.setTimeout(() => {
      void flushPendingSessionSync();
    }, delayMs);
  };

  const flushPendingSessionSync = async () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (inFlightPromiseRef.current) {
      await inFlightPromiseRef.current;
    }

    while (queuedSessionRef.current) {
      const sessionToPersist = queuedSessionRef.current;
      const optionsToPersist = queuedOptionsRef.current;
      queuedSessionRef.current = null;
      queuedOptionsRef.current = undefined;

      const persistTask = (async () => {
        try {
          const result = await persistAndRefreshRef.current(sessionToPersist);
          if (disposedRef.current) {
            return;
          }

          onPersistedRef.current(result, optionsToPersist);
        } catch (error) {
          queuedSessionRef.current = null;
          queuedOptionsRef.current = undefined;

          if (!disposedRef.current) {
            await onPersistErrorRef.current(error);
          }
        }
      })();

      inFlightPromiseRef.current = persistTask.finally(() => {
        if (inFlightPromiseRef.current === persistTask) {
          inFlightPromiseRef.current = null;
        }
      });

      await inFlightPromiseRef.current;
    }
  };

  return {
    scheduleSessionSync,
    flushPendingSessionSync,
  };
}
