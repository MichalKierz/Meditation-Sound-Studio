import type {
  SessionHealthSeverity,
  SessionHealthSnapshot,
  SessionHealthSource,
} from "./sessionHealth";

export const SESSION_HEALTH_SEVERITY_ORDER: SessionHealthSeverity[] = [
  "critical",
  "warning",
  "info",
];

export const SESSION_HEALTH_SOURCE_ORDER: SessionHealthSource[] = [
  "preview",
  "export",
  "session",
  "memory",
];

export type SessionHealthSeverityFilter = "all" | SessionHealthSeverity;

export type SessionHealthSourceFilters = Record<SessionHealthSource, boolean>;

export type SessionHealthCollapsedSections = Record<SessionHealthSeverity, boolean>;

export interface SessionHealthViewSection {
  severity: SessionHealthSeverity;
  count: number;
  collapsed: boolean;
  items: SessionHealthSnapshot["items"];
}

export interface SessionHealthViewModel {
  sections: SessionHealthViewSection[];
  totalItemCount: number;
  visibleItemCount: number;
  hiddenItemCount: number;
  filtersActive: boolean;
  sourceCounts: Record<SessionHealthSource, number>;
}

interface BuildSessionHealthViewModelInput {
  health: SessionHealthSnapshot;
  severityFilter: SessionHealthSeverityFilter;
  sourceFilters: SessionHealthSourceFilters;
  collapsedSections: SessionHealthCollapsedSections;
}

export function buildSessionHealthViewModel({
  health,
  severityFilter,
  sourceFilters,
  collapsedSections,
}: BuildSessionHealthViewModelInput): SessionHealthViewModel {
  const sourceCounts = SESSION_HEALTH_SOURCE_ORDER.reduce(
    (summary, source) => ({
      ...summary,
      [source]: health.items.filter((item) => item.source === source).length,
    }),
    {} as Record<SessionHealthSource, number>,
  );

  const visibleItems = health.items.filter((item) => {
    if (severityFilter !== "all" && item.severity !== severityFilter) {
      return false;
    }

    return sourceFilters[item.source];
  });

  const sections = SESSION_HEALTH_SEVERITY_ORDER.map((severity) => {
    const items = visibleItems.filter((item) => item.severity === severity);

    return {
      severity,
      count: items.length,
      collapsed: collapsedSections[severity],
      items,
    } satisfies SessionHealthViewSection;
  }).filter((section) => section.count > 0);

  const totalItemCount = health.items.length;
  const visibleItemCount = visibleItems.length;

  return {
    sections,
    totalItemCount,
    visibleItemCount,
    hiddenItemCount: totalItemCount - visibleItemCount,
    filtersActive:
      severityFilter !== "all" ||
      SESSION_HEALTH_SOURCE_ORDER.some((source) => !sourceFilters[source]),
    sourceCounts,
  };
}

export function createDefaultSessionHealthSourceFilters(): SessionHealthSourceFilters {
  return {
    preview: true,
    export: true,
    session: true,
    memory: true,
  };
}

export function createDefaultSessionHealthCollapsedSections(): SessionHealthCollapsedSections {
  return {
    critical: false,
    warning: false,
    info: false,
  };
}
