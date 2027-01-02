import type { ApplicationSettingsV1 } from '../../../contracts/application-state';

export type HostAccessibility = Pick<
  ApplicationSettingsV1,
  'theme' | 'highContrast' | 'reducedMotion'
>;

export const applyHostAccessibility = (root: HTMLElement, settings: HostAccessibility): void => {
  root.dataset.hostTheme = settings.theme;
  root.dataset.highContrast = String(settings.highContrast);
  root.dataset.reducedMotion = String(settings.reducedMotion);
};
