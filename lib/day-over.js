/* When to move on from a day that ended while its record was still playing.

   ForumPage reloads at midnight UTC, but not in the middle of a song: it
   waits, and asks here every few seconds whether the wait is over. Pure, so
   the clock can be handed in (test/day-over.test.mjs). */

export const CHECK_MS = 3000;

/* A pause holds the page this long. Without an end to it, a record paused
   after midnight kept a tab on the old day, with nothing left to vote on,
   until somebody noticed the button. */
export const PAUSE_HOLD_MINUTES = 15;

/** A function to call with "playing", "paused" or "stopped" and the time in
    milliseconds, which answers whether to turn the page now. */
export function pageTurner() {
  let pausedAt = null;
  let wasStopped = false;
  return (status, now) => {
    if (status === "paused") pausedAt ??= now;
    else pausedAt = null;
    // Twice running: Webamp also reads as stopped between two tracks
    const stopped = status === "stopped" && wasStopped;
    wasStopped = status === "stopped";
    // By the clock on the wall, not by counting calls, which a laptop
    // stops making while it sleeps
    return (
      stopped ||
      (pausedAt !== null && now - pausedAt >= PAUSE_HOLD_MINUTES * 60000)
    );
  };
}
