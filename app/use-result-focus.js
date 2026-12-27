import { useEffect, useRef } from "react";

/* Voting, or a puzzle's last guess, replaces the control that was pressed
   with the result. A focused control that leaves the page drops keyboard
   focus to the top of it, so a keyboard user had to tab back through the
   banner and the menu after every vote. This hands focus to the result.

   `resultRef` goes on the line that says what happened, with tabIndex={-1}.
   Call `focusResult()` when the press succeeds. It waits until the result is
   on the page (a vote found in another tab shows a loading line first), does
   nothing if focus has gone somewhere else meanwhile, and never scrolls. */
export function useResultFocus() {
  const resultRef = useRef(null);
  const waiting = useRef(false);

  useEffect(() => {
    if (!waiting.current || !resultRef.current) return;
    waiting.current = false;
    const focused = document.activeElement;
    if (focused && focused !== document.body) return;
    resultRef.current.focus({ preventScroll: true });
  });

  const focusResult = () => {
    waiting.current = true;
  };
  return [resultRef, focusResult];
}
