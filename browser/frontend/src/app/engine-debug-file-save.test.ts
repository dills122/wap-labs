import { describe, expect, it, vi } from 'vitest';
import { saveEngineDebugCapture } from './engine-debug-file-save';
import { saveTimelineFile } from './timeline-file-save';

vi.mock('./timeline-file-save', () => ({ saveTimelineFile: vi.fn() }));

describe('native Inspector capture export', () => {
  it('reports success only after the selected capture is written', async () => {
    vi.mocked(saveTimelineFile).mockResolvedValueOnce(true);
    const report = vi.fn();
    await saveEngineDebugCapture('{"schemaVersion":1}', report);
    expect(saveTimelineFile).toHaveBeenCalledWith(
      '{"schemaVersion":1}',
      'waves-engine-debug-capture-v1.json'
    );
    expect(report).toHaveBeenCalledWith('saved');
  });

  it('reports cancellation without claiming a save', async () => {
    vi.mocked(saveTimelineFile).mockResolvedValueOnce(false);
    const report = vi.fn();
    await saveEngineDebugCapture('{}', report);
    expect(report).toHaveBeenCalledWith('cancelled');
  });

  it('reports a safe failure without exposing file paths', async () => {
    vi.mocked(saveTimelineFile).mockRejectedValueOnce(new Error('/private/secret'));
    const report = vi.fn();
    await saveEngineDebugCapture('{}', report);
    expect(report).toHaveBeenCalledWith('failed');
  });
});
