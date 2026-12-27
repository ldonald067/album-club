import { useEffect, useRef } from "react";

/* Voting, or a puzzle's last guess, replaces the control that was pressed
   with the result. A focused control that leaves the page drops keyboard
   focus to the top of it, so a keyboard user had to tab back through the
   banner and the menu after every vote. This hands focus to the result.

   `resultRef` goes on the line that says what happened, with tabIndex={-1}.
   Call `focusResult()` when the press succeeds. It waits until the result is
   on the page (a vote found in another tab shows a loading line first), and
   does nothing if focus has gone somewhere else meanwhile. It only scrolls when
   asked to: a vote's result appears where the button was, but the scene board
   answers at the top of a list the visitor may be at the bottom of. */
export function useResultFocus({ scroll = false } = {}) {
  const resultRef = useRef(null);
  const waiting = useRef(false);

  useEffect(() => {
    if (!waiting.current || !resultRef.current) return;
    waiting.current = false;
    const focused = document.activeElement;
    if (focused && focused !== document.body) return;
    resultRef.current.focus({ preventScroll: !scroll });
  });

  const focusResult = () => {
    waiting.current = true;
  };
  return [resultRef, focusResult];
}
