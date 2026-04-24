import { buildSessionCockpitViewModel } from "../lib/sessionCockpitViewModel";
import type {
  ExportSnapshot,
  Layer,
  PreviewSnapshot,
  LastStateSnapshot,
  Session,
} from "../types/session";
import { SessionCockpitHeader } from "./session/SessionCockpitHeader";

interface SessionCockpitHeaderContainerProps {
  session: Session;
  preview: PreviewSnapshot | null;
  exportSnapshot: ExportSnapshot | null;
  lastState: LastStateSnapshot | null;
  selectedLayer: Layer | null;
}

export function SessionCockpitHeaderContainer({
  session,
  preview,
  exportSnapshot,
  lastState,
  selectedLayer,
}: SessionCockpitHeaderContainerProps) {
  const viewModel = buildSessionCockpitViewModel({
    session,
    preview,
    exportSnapshot,
    lastState,
    selectedLayer,
  });

  return <SessionCockpitHeader viewModel={viewModel} />;
}
