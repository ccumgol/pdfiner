// Leaving a tool screen through the mode tabs or the menu, not through its own
// Done button: the tool first finishes its pending edit (a straightening being
// tried, a text being typed), then the next mode opens. If finishing fails the
// tool stays open, so nothing the user saw in the preview is lost.

/** What an open tool does to finish before another mode takes over. */
export type FinishTool = () => Promise<void> | void;

export async function finishThen(finish: FinishTool | undefined, next: () => void, onError: (error: unknown) => void): Promise<void> {
  try {
    await finish?.();
  } catch (error) {
    onError(error);
    return;
  }
  next();
}
