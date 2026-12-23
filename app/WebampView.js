"use client";

import React, { useEffect, useEffectEvent, useRef, useState } from "react";
import { getListenUrl } from "@/lib/albums";
import { withBase } from "@/lib/base-path";

/* Webamp (captbaritone/webamp) — a real Winamp 2 reimplementation, MIT
   licensed, embedded as a third view of the album hero.

   ATTRIBUTION AND LICENCE. The code is MIT (© Jordan Eldredge and
   contributors). Its author is explicit that "the Winamp name, interface, and
   sample audio file are surely property of Nullsoft", which is why this is an
   opt-in view rather than the site's default face.

   WHAT IT CANNOT DO, stated plainly because it is the whole shape of this
   component: Webamp plays audio through the Web Audio API, which means audio
   files it can fetch. Today's album is a YouTube video id, and a cross-origin
   YouTube iframe is opaque to Web Audio. So this cannot play the album of the
   day, and no wiring makes it. It opens with an empty playlist and accepts
   files the visitor drags in, which is Webamp's own native behaviour and the
   only honest way to offer it here. The album's own audio plays inline in the
   default Album view instead (app/AlbumPlayback.js).

   WEIGHT, and why this loads from a script tag rather than an import. The
   bundle is ~917KB minified against a home page that ships ~190KB of JS in
   total. Wrapping the component in next/dynamic was NOT enough: Turbopack
   prefetches dynamic chunks, so the 295KB chunk went over the wire on the
   default view for every visitor, including everyone who never opened it —
   measured in production, not assumed. Loading the UMD build from
   /vendor/webamp.bundle.min.js takes the bundler out of it entirely, the same
   way this site already loads the YouTube IFrame API. Nothing is fetched until
   this component mounts. */

const WEBAMP_SRC = withBase("/vendor/webamp.bundle.min.js");

/* One in-flight promise, cleared on failure. The first version looked for an
   existing <script> and, finding one, attached fresh load/error listeners to
   it. That is only correct while the request is still in flight: after a
   failure the element is still in the DOM but both events have already fired,
   so the new listeners never ran and the promise never settled. One transient
   404 therefore turned an honest "failed" state into a spinner that hung for
   the rest of the session. The failed tag is now removed and the cached
   promise dropped, so switching away and back is a real retry. */
let webampPromise = null;

function loadWebamp() {
  if (window.Webamp) return Promise.resolve(window.Webamp);
  if (webampPromise) return webampPromise;

  webampPromise = new Promise((resolve, reject) => {
    const tag = document.createElement("script");
    tag.src = WEBAMP_SRC;
    tag.onload = () => {
      if (window.Webamp) resolve(window.Webamp);
      else reject(new Error("webamp bundle loaded but defined no global"));
    };
    tag.onerror = () => reject(new Error(`failed to load ${WEBAMP_SRC}`));
    document.head.appendChild(tag);
  }).catch((error) => {
    webampPromise = null;
    document.querySelector(`script[src="${WEBAMP_SRC}"]`)?.remove();
    throw error;
  });

  return webampPromise;
}

/* `controlRef` is handed the running Webamp, so the page can ask whether it is
   playing before it reloads at midnight. */
export default function WebampView({ album, onClose, controlRef }) {
  const hostRef = useRef(null);
  const [status, setStatus] = useState("loading");
  // Webamp boots once; its close button calls whatever onClose is current
  const close = useEffectEvent(() => onClose?.());

  useEffect(() => {
    let disposed = false;
    let instance = null;

    async function boot() {
      try {
        const Webamp = await loadWebamp();
        if (disposed || !hostRef.current || !Webamp) return;

        instance = new Webamp({
          // No initialTracks: there is no album audio it could legally or
          // technically be handed. An empty playlist is the honest start.
          zIndex: 1,
        });

        /* Closing Webamp's own window would otherwise leave this view selected
           with nothing on screen and no way back except the dropdown. */
        instance.onClose(() => {
          if (!disposed) close();
        });

        await instance.renderWhenReady(hostRef.current);
        if (disposed) {
          instance.dispose();
          return;
        }
        if (controlRef) controlRef.current = instance;
        setStatus("ready");
      } catch (error) {
        if (!disposed) setStatus("failed");
      }
    }

    boot();

    return () => {
      disposed = true;
      if (controlRef) controlRef.current = null;
      try {
        instance?.dispose();
      } catch {
        // Disposing a half-initialised instance throws; nothing left to clean
      }
    };
  }, [controlRef]);

  return (
    <div className="webamp-view">
      <p className="webamp-note">
        This is <strong>Webamp</strong> — Winamp 2 reimplemented for the browser
        by Jordan Eldredge, used under the MIT licence. It plays audio files you
        drag into it. It cannot play today&apos;s album: that is a YouTube
        video, and YouTube&apos;s audio is sealed off from the browser APIs
        Webamp needs.{" "}
        <a href={getListenUrl(album)} target="_blank" rel="noopener noreferrer">
          {album.title} on YouTube
        </a>
        , or switch the view back to Album, where it plays inline.
      </p>
      <p className="webamp-note">
        It opens as a floating window over the page — drag it by its title bar,
        and close it to come back to the album.
      </p>

      {status === "failed" && (
        <p className="webamp-note" role="alert">
          Webamp failed to load. Switch the view back to Album — today&apos;s
          album still plays there.
        </p>
      )}

      {status === "loading" && (
        <p className="webamp-note" role="status">
          Loading Webamp…
        </p>
      )}

      {/* Webamp appends its own container to document.body and floats its
          windows over the page — it is a desktop-style overlay, not an inline
          embed, and no amount of wrapping changes that. So this is a mount
          point, not a frame: it reserves no height, because nothing renders
          inside it. React must also never render children here; Webamp mutates
          the subtree imperatively, and a React child inside it leaves React
          calling removeChild on a node Webamp already replaced, which throws
          and takes the page to the error boundary. */}
      <div ref={hostRef} className="webamp-host" />
    </div>
  );
}
