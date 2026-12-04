import type { HostSessionState } from '../../../contracts/transport';
import {
  DIAGNOSTIC_REDACTION_POLICY,
  projectSessionState,
  projectTimelineDetails,
  type DiagnosticSessionState
} from './diagnostic-projection';
import { WAVES_CONFIG } from './waves-config';
import { WAVES_COPY } from './waves-copy';

export interface TimelineEntry {
  seq: number;
  action: string;
  phase: 'start' | 'ok' | 'error' | 'state';
  session: DiagnosticSessionState;
  details?: Record<string, unknown>;
}

export interface TimelineState {
  entries: TimelineEntry[];
  nextSeq: number;
}

export interface TimelineExportPayload {
  schemaVersion: number;
  redactionPolicy: typeof DIAGNOSTIC_REDACTION_POLICY;
  timelineLength: number;
  latestSessionState: DiagnosticSessionState;
  timeline: Array<{
    seq: number;
    action: string;
    phase: TimelineEntry['phase'];
    session: DiagnosticSessionState;
    details?: Record<string, unknown>;
  }>;
}

// Diagnostic chronology is intentionally a rolling window. Two hundred
// projected events retain enough context for a navigation failure while
// keeping the drawer, detached tools state, and JSON export predictably small.
export const TIMELINE_ENTRY_CAPACITY = WAVES_CONFIG.maxTimelineEvents;

export const boundedTimelineRetention = (requested: number): number =>
  Number.isFinite(requested)
    ? Math.max(1, Math.min(Math.trunc(requested), TIMELINE_ENTRY_CAPACITY))
    : TIMELINE_ENTRY_CAPACITY;

export const createTimelineState = (): TimelineState => ({
  entries: [],
  nextSeq: 1
});

export const appendTimelineEntry = (
  state: TimelineState,
  maxEntries: number,
  action: string,
  phase: TimelineEntry['phase'],
  session: HostSessionState,
  details?: Record<string, unknown>
): TimelineState => {
  const retainedEntries = boundedTimelineRetention(maxEntries);
  const projectedDetails = projectTimelineDetails(action, details);
  const entry: TimelineEntry = {
    seq: state.nextSeq,
    action,
    phase,
    session: projectSessionState(session),
    ...(projectedDetails ? { details: projectedDetails } : {})
  };
  const entries = [...state.entries, entry];
  const trimmed =
    entries.length > retainedEntries ? entries.slice(entries.length - retainedEntries) : entries;
  return {
    entries: trimmed,
    nextSeq: state.nextSeq + 1
  };
};

export const clearTimelineState = (): TimelineState => createTimelineState();

export const buildTimelineExport = (
  entries: TimelineEntry[],
  latestSessionState: HostSessionState
): TimelineExportPayload => ({
  schemaVersion: WAVES_CONFIG.timelineSchemaVersion,
  redactionPolicy: DIAGNOSTIC_REDACTION_POLICY,
  timelineLength: entries.length,
  latestSessionState: projectSessionState(latestSessionState),
  timeline: entries.map((entry) => ({
    seq: entry.seq,
    action: entry.action,
    phase: entry.phase,
    session: entry.session,
    ...(entry.details ? { details: entry.details } : {})
  }))
});

export const hasMixedTimelineChronology = (timeline: readonly unknown[]): boolean => {
  const hasState = timeline.some(
    (entry) =>
      typeof entry === 'object' &&
      entry !== null &&
      'phase' in entry &&
      (entry as { phase: string }).phase === 'state'
  );
  const hasAction = timeline.some(
    (entry) =>
      typeof entry === 'object' &&
      entry !== null &&
      'phase' in entry &&
      (entry as { phase: string }).phase !== 'state'
  );
  return hasState && hasAction;
};

export const validateTimelineExport = (payload: { timeline?: unknown }): void => {
  const timeline = payload.timeline;
  if (!Array.isArray(timeline) || timeline.length === 0) {
    throw new Error(WAVES_COPY.errors.timelineRequiresEvent);
  }
  if (!hasMixedTimelineChronology(timeline)) {
    throw new Error(WAVES_COPY.errors.timelineRequiresChronology);
  }
};
