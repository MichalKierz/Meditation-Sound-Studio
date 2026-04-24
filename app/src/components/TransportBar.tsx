import { buildTransportViewModel } from "../lib/transportViewModel";
import type { PreviewSnapshot, Session, LastStateSnapshot } from "../types/session";
import { TransportCommandCenter } from "./transport/TransportCommandCenter";

interface TransportBarProps {
  session: Session | null;
  preview: PreviewSnapshot | null;
  lastState: LastStateSnapshot | null;
  onStart: () => void;
  onPause: () => void;
  onStop: () => void;
}

export function TransportBar({
  session,
  preview,
  lastState,
  onStart,
  onPause,
  onStop,
}: TransportBarProps) {
  const viewModel = buildTransportViewModel(session, preview, lastState);

  return (
    <footer className="transport-bar">
      <TransportCommandCenter
        viewModel={viewModel}
        onStart={onStart}
        onPause={onPause}
        onStop={onStop}
      />
    </footer>
  );
}
