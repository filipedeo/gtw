export function ignoresExerciseShortcut(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return true;
  const target = event.target;
  if (target instanceof HTMLElement && (target.isContentEditable || target.matches('input, textarea, select'))) return true;
  return event.code === 'Space' && target instanceof Element
    && target.closest('button, [role="button"], a[href], summary') !== null;
}
