export const isMacPlatform =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);

export const modKeyLabel = isMacPlatform ? '⌘' : 'Ctrl';

export const shiftKeyLabel = isMacPlatform ? '⇧' : 'Shift+';

export function shortcutLabel(key: string, shift = false): string {
  if (isMacPlatform) {
    return `${modKeyLabel}${shift ? shiftKeyLabel : ''}${key.toUpperCase()}`;
  }
  return `${modKeyLabel}+${shift ? shiftKeyLabel : ''}${key.toUpperCase()}`;
}
