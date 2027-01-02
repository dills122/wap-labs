import { ENGINE_DEBUG_CAPTURE_FILENAME } from './engine-debug-session-controller';
import { saveTimelineFile } from './timeline-file-save';

export const saveEngineDebugCapture = async (
  contents: string,
  report: (outcome: 'saved' | 'cancelled' | 'failed') => void
): Promise<void> => {
  try {
    const saved = await saveTimelineFile(contents, ENGINE_DEBUG_CAPTURE_FILENAME);
    report(saved ? 'saved' : 'cancelled');
  } catch {
    report('failed');
  }
};
