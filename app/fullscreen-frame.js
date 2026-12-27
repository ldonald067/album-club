"use client";

import { useEffect, useRef, useState } from "react";

/* Full screen from the site's own chrome, for a game in a frame: the Cozy
   sandbox, Dead Air and Framed. Returns the ref for the iframe, the button's handler,
   and whether the browser turned the request down.

   `fullscreenEnabled` reports permission, not the outcome of a real request:
   an in-app webview or a managed browser can advertise support and still
   refuse the call. Swallowing that left the only full-size path dead and
   silent, so the refusal is recorded and the new-tab fallback uncovered. */
export function useFullscreenFrame() {
  const frameRef = useRef(null);
  const [refused, setRefused] = useState(false);

  // Our stylesheet pins the frame's height, and author styles outrank the UA's
  // sizing for a fullscreen element — left alone the game would letterbox at
  // 620px in the middle of a black screen. Inline styles beat both without a
  // specificity race against the width breakout in globals.css.
  useEffect(() => {
    function fitToScreen() {
      const frame = frameRef.current;
      if (!frame) return;
      const isFull = document.fullscreenElement === frame;
      frame.style.width = isFull ? "100vw" : "";
      frame.style.height = isFull ? "100vh" : "";
      frame.style.borderRadius = isFull ? "0" : "";
    }
    document.addEventListener("fullscreenchange", fitToScreen);
    return () => document.removeEventListener("fullscreenchange", fitToScreen);
  }, []);

  function goFullscreen() {
    const frame = frameRef.current;
    if (!frame?.requestFullscreen) return;
    // Both arms are handled, so a refusal never surfaces as an unhandled
    // rejection and a later success takes the fallback back down.
    frame.requestFullscreen().then(
      () => setRefused(false),
      () => setRefused(true),
    );
  }

  return { frameRef, refused, goFullscreen };
}

/* Fullscreen is the primary full-size path: a second open surface is a second
   live game running beside the first. Only where the browser has no
   fullscreen at all (iOS Safari) is a new tab the one option left, so the
   link appears there and nowhere else. Read after mount — the server has no
   `document`. */
export function useCanFullscreen() {
  const [canFullscreen, setCanFullscreen] = useState(true);
  useEffect(() => {
    setCanFullscreen(Boolean(document.fullscreenEnabled));
  }, []);
  return canFullscreen;
}

export function FullscreenControls({
  canFullscreen,
  refused,
  onFullscreen,
  playUrl,
}) {
  return (
    <div className="cozy-controls">
      {/* The button stays mounted after a refusal rather than being swapped
          out: it is what the player just pressed, so unmounting it would
          drop keyboard focus to the body at the exact moment we owe them an
          explanation. */}
      {canFullscreen && (
        <>
          <button type="button" className="listen-btn" onClick={onFullscreen}>
            Full screen
          </button>
          {/* Both halves earn their place: there is no Esc on a phone, and
              no back gesture on a desktop. */}
          <span className="cozy-controls-note">
            {refused
              ? "This browser turned full screen down — the tab below is the roomier option."
              : "Esc, or your back gesture, brings you back here."}
          </span>
        </>
      )}
      {(!canFullscreen || refused) && (
        <a
          href={playUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="listen-btn"
        >
          <i className="hn hn-play" aria-hidden="true" /> Play in New Tab
        </a>
      )}
    </div>
  );
}
