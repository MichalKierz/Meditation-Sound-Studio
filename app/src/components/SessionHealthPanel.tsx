import { useState } from "react";
import { collectSessionHealth } from "../lib/sessionHealth";
import {
  buildSessionHealthViewModel,
  createDefaultSessionHealthCollapsedSections,
  createDefaultSessionHealthSourceFilters,
  type SessionHealthSeverityFilter,
} from "../lib/sessionHealthViewModel";
import type {
  ExportSnapshot,
  PreviewSnapshot,
  LastStateSnapshot,
  Session,
} from "../types/session";
import { SessionHealthCenter } from "./SessionHealthCenter";

interface SessionHealthPanelProps {
  session: Session;
  preview: PreviewSnapshot | null;
  exportSnapshot: ExportSnapshot | null;
  lastState: LastStateSnapshot | null;
  selectedLayerId?: string | null;
  onSelectLayer?: (layerId: string) => void;
}

export function SessionHealthPanel({
  session,
  preview,
  exportSnapshot,
  lastState,
  selectedLayerId = null,
  onSelectLayer,
}: SessionHealthPanelProps) {
  const health = collectSessionHealth({
    session,
    preview,
    exportSnapshot,
    lastState,
  });

  const [severityFilter, setSeverityFilter] =
    useState<SessionHealthSeverityFilter>("all");
  const [sourceFilters, setSourceFilters] = useState(() =>
    createDefaultSessionHealthSourceFilters(),
  );
  const [collapsedSections, setCollapsedSections] = useState(() =>
    createDefaultSessionHealthCollapsedSections(),
  );

  const viewModel = buildSessionHealthViewModel({
    health,
    severityFilter,
    sourceFilters,
    collapsedSections,
  });

  return (
    <SessionHealthCenter
      health={health}
      viewModel={viewModel}
      severityFilter={severityFilter}
      sourceFilters={sourceFilters}
      selectedLayerId={selectedLayerId}
      onSelectLayer={onSelectLayer}
      onSetSeverityFilter={setSeverityFilter}
      onToggleSource={(source) =>
        setSourceFilters((currentFilters) => ({
          ...currentFilters,
          [source]: !currentFilters[source],
        }))
      }
      onResetFilters={() => {
        setSeverityFilter("all");
        setSourceFilters(createDefaultSessionHealthSourceFilters());
      }}
      onCollapseAll={() =>
        setCollapsedSections({
          critical: true,
          warning: true,
          info: true,
        })
      }
      onExpandAll={() =>
        setCollapsedSections(createDefaultSessionHealthCollapsedSections())
      }
      onToggleSectionCollapsed={(severity) =>
        setCollapsedSections((currentState) => ({
          ...currentState,
          [severity]: !currentState[severity],
        }))
      }
    />
  );
}
