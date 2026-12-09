import { detectLinuxArchitecture, detectMacArchitecture } from './download';

// The variants are rendered for an unknown architecture; the detected one narrows them.
for (const root of document.querySelectorAll<HTMLElement>('[data-arch-detect]')) {
  const architecture = root.dataset.archDetect === 'mac' ? detectMacArchitecture() : detectLinuxArchitecture();
  root.querySelectorAll<HTMLElement>('[data-arch-show]').forEach((variant) => (variant.hidden = !variant.dataset.archShow!.split(' ').includes(architecture)));
}
