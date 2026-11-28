/**
 * A tiny LIFO stack for the Android hardware back button. Overlays (modals,
 * the welcome guide) push a handler while they are open; the native back
 * listener asks the top-most handler first.
 */
type BackHandler = () => boolean;

const handlers: BackHandler[] = [];

export function pushBackHandler(handler: BackHandler): () => void {
  handlers.push(handler);
  return () => {
    const index = handlers.lastIndexOf(handler);
    if (index >= 0) handlers.splice(index, 1);
  };
}

/** Runs the newest handler that wants the event. */
export function runBackHandler(): boolean {
  for (let index = handlers.length - 1; index >= 0; index -= 1) {
    const handler = handlers[index];
    if (handler()) return true;
  }
  return false;
}

/** Used by tests and by a full reset. */
export function clearBackHandlers(): void {
  handlers.length = 0;
}
