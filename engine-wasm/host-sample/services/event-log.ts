import { projectDiagnosticUrl } from '../../../browser/frontend/src/app/diagnostic-projection';
import type { EngineSnapshot } from '../renderer';

export type EventLogExportFormat = 'txt' | 'json';

export interface EventLogExport {
  filename: string;
  mimeType: string;
  payload: string;
}

const ENTRY_LIMIT = 2_000;

interface ExampleHistory {
  lines: string[];
  droppedCount: number;
}

function orderedLines({ lines, droppedCount }: ExampleHistory): string[] {
  const oldest = droppedCount % ENTRY_LIMIT;
  return oldest === 0 ? lines : lines.slice(oldest).concat(lines.slice(0, oldest));
}

export class ExampleEventLog {
  private readonly logs = new Map<string, ExampleHistory>();
  private readonly lossMarker = document.createTextNode('');
  private sequence = 1;
  private activeExampleKey: string;
  private readonly output: HTMLPreElement;

  constructor(output: HTMLPreElement, activeExampleKey: string) {
    this.output = output;
    this.activeExampleKey = activeExampleKey;
  }

  setActiveExample(key: string): void {
    this.activeExampleKey = key;
    this.renderActive();
  }

  append(action: string, snapshot?: EngineSnapshot): void {
    const timestamp = new Date().toLocaleTimeString('en-CA', { hour12: false });
    const summary = snapshot
      ? `activeCardId=${snapshot.activeCardId} focus=${snapshot.focusedLinkIndex} intent=${projectDiagnosticUrl(snapshot.externalNavigationIntent) ?? '(none)'}`
      : '';
    const line = `${String(this.sequence).padStart(4, '0')} ${timestamp} | ${action}${summary ? ` | ${summary}` : ''}`;
    this.sequence += 1;

    let history = this.logs.get(this.activeExampleKey);
    if (!history) {
      history = { lines: [], droppedCount: 0 };
      this.logs.set(this.activeExampleKey, history);
      this.output.replaceChildren(this.lossMarker);
    }
    if (history.lines.length === ENTRY_LIMIT) {
      history.lines[history.droppedCount % ENTRY_LIMIT] = line;
      history.droppedCount++;
      this.lossMarker.nextSibling?.remove();
      this.updateLossMarker(history.droppedCount);
    } else {
      history.lines.push(line);
    }
    this.output.append(line + '\n');
  }

  clearActive(): void {
    this.logs.delete(this.activeExampleKey);
    this.renderActive();
  }

  private updateLossMarker(droppedCount: number): void {
    this.lossMarker.data = droppedCount ? `Dropped entries: ${droppedCount}\n` : '';
  }

  renderActive(): void {
    const history = this.logs.get(this.activeExampleKey);
    this.updateLossMarker(history?.droppedCount ?? 0);
    if (!history) {
      this.output.textContent = 'No events yet for this example.';
      return;
    }
    this.output.replaceChildren(
      this.lossMarker,
      ...orderedLines(history).map((line) => line + '\n')
    );
  }

  exportActive(format: EventLogExportFormat): EventLogExport | null {
    const history = this.logs.get(this.activeExampleKey);
    if (!history) {
      return null;
    }
    const events = orderedLines(history);
    const exportedAt = new Date().toISOString();
    if (format === 'json') {
      return {
        filename: `wavenav-event-log-${this.activeExampleKey}.json`,
        mimeType: 'application/json;charset=utf-8',
        payload: JSON.stringify(
          {
            exampleKey: this.activeExampleKey,
            exportedAt,
            droppedCount: history.droppedCount,
            events
          },
          null,
          2
        )
      };
    }

    return {
      filename: `wavenav-event-log-${this.activeExampleKey}.txt`,
      mimeType: 'text/plain;charset=utf-8',
      payload: [
        `exampleKey: ${this.activeExampleKey}`,
        `exportedAt: ${exportedAt}`,
        `droppedCount: ${history.droppedCount}`,
        '',
        ...events
      ].join('\n')
    };
  }
}
