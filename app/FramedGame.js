"use client";

import { useEffect, useState } from "react";
import {
  FullscreenControls,
  useCanFullscreen,
  useFullscreenFrame,
} from "./fullscreen-frame";

const FRAMED_URL = "https://framed.wtf/";

/* Framed, the daily guess-the-film game, playing inside the corner. The
   owner's call (2026-12-27), made knowing three things: its terms say nothing
   about embedding, it carries ads, and a round ends on a result grid with a
   Share button. That button is Framed's own and is the one exception to the
   no-sharing rule in CLAUDE.md. It is not a precedent for building one here.

   - It loads on a press, not with the page: the ads and cookies come with it,
     so nobody gets them for opening the corner.
   - `sandbox` leaves out top navigation, so an ad inside cannot send the
     club's page somewhere else. New tabs still work.
   - `allow` grants full screen and nothing more: no clipboard, no web share.
   - If Framed ever refuses frames, the browser shows an error in here that
     this page cannot detect. The credit link still goes to the game. */
export default function FramedGame() {
  const [open, setOpen] = useState(false);
  const canFullscreen = useCanFullscreen();
  const { frameRef, refused, goFullscreen } = useFullscreenFrame();

  // The button that was pressed is gone, so focus goes to what replaced it
  useEffect(() => {
    if (open) frameRef.current?.focus({ preventScroll: true });
  }, [open, frameRef]);

  return (
    <section className="framed-game" aria-labelledby="framed-game-title">
      <h3 className="score-ask" id="framed-game-title">
        Guess today&apos;s film.
      </h3>
      <p className="score-how">
        Six frames from one film, and six guesses. There is a new one every day.
      </p>
      <div className={open ? "framed-screen open" : "framed-screen"}>
        {open ? (
          <iframe
            ref={frameRef}
            src={FRAMED_URL}
            title="Framed, the daily guess-the-film game"
            allow="fullscreen"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
          />
        ) : (
          <button
            type="button"
            className="btn-submit"
            onClick={() => setOpen(true)}
          >
            🎬 Play Framed
          </button>
        )}
      </div>
      {open && (
        <FullscreenControls
          canFullscreen={canFullscreen}
          refused={refused}
          onFullscreen={goFullscreen}
          playUrl={FRAMED_URL}
        />
      )}
      <p className="framed-credit">
        Made by{" "}
        <a href={FRAMED_URL} target="_blank" rel="noopener noreferrer">
          Framed
        </a>
        , not by the club. It has its own ads and cookies, so it waits until you
        press play.
      </p>
    </section>
  );
}
