"use client";

import React, { useEffect, useState } from "react";
import ForumPage from "./ForumPage";
import MarginRails from "./MarginRails";
import { sectionCopy } from "./section-copy";
import { getTodayKey } from "@/lib/albums";
import { BASE_PATH } from "@/lib/base-path";
import { installLocalApi } from "@/lib/local-api";

/* The page, for the static copy of the site (docs/restart.md → the static
   copy). Rendered only when app/section-page.js is built with STATIC_EXPORT.

   Two things a server did that a folder of files cannot:

   - It knew what day it was. The HTML here was rendered at build time, so
     this renders that day first (matching the HTML, so hydration is clean),
     then, if the visitor's UTC day is a different one, fetches that day's
     page data from days/<date>.json, which the build writes for weeks
     ahead, and renders it instead. A late or skipped daily build therefore
     never shows yesterday's record for long.
   - It answered /api/. installLocalApi() answers those calls inside the
     browser from this visitor's own votes (lib/local-api.js). It runs here,
     during render, so it is in place before any of ForumPage's effects
     fetch.

   The margins render here too, in the browser, because they have to change
   with the day. MarginRails has no server-only imports, so it can. */
export default function StaticDay({ section, initial }) {
  installLocalApi(BASE_PATH);
  const [data, setData] = useState(initial);
  const dayKey = data.day.dayKey;

  useEffect(() => {
    const today = getTodayKey();
    if (today === dayKey) return undefined;
    let live = true;
    fetch(`${BASE_PATH}/days/${today}.json`)
      .then((res) => (res.ok ? res.json() : null))
      .then((next) => {
        if (!live || !next?.forum?.album) return;
        setData(next);
        document.title = sectionCopy(section, next.forum.album).title;
      })
      // No file for today (the build stopped weeks ago): keep the baked day
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [dayKey, section]);

  return (
    <ForumPage
      key={dayKey}
      rails={<MarginRails section={section} day={data.day} />}
      {...data.forum}
      archiveAlbums={section === "archive" ? data.forum.archiveAlbums : null}
      section={section}
    />
  );
}
