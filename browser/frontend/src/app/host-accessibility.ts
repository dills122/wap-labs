import type { ApplicationSettingsV1 } from '../../../contracts/application-state';

export type HostAccessibility = Pick<ApplicationSettingsV1, 'highContrast' | 'reducedMotion'>;

export const applyHostAccessibility = (root: HTMLElement, settings: HostAccessibility): void => {
  root.dataset.highContrast = String(settings.highContrast);
  root.dataset.reducedMotion = String(settings.reducedMotion);
};
