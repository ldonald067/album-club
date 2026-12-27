"use client";

import React, { useState } from "react";

/* An album's cover at whatever size `className` gives it. Some mixes and
   sessions have none on purpose (NO_COVER in scripts/eval-site.mjs), and a link
   can break: either way the album's emoji stands in, as it does on the main
   panel. Use it only where the album is also named in text, so the emoji has
   nothing to say to a screen reader. `alt` is for a cover beside its own name,
   which passes "" rather than say the name twice. */
export default function AlbumSleeve({
  album,
  className = "",
  loading = "lazy",
  alt = `${album.title} by ${album.artist}`,
}) {
  const [failed, setFailed] = useState(false);
  if (!album.image || failed) {
    return (
      <span className={`${className} sleeve-emoji`} aria-hidden="true">
        {album.cover || "💿"}
      </span>
    );
  }
  return (
    <img
      src={album.image}
      alt={alt}
      className={className}
      loading={loading}
      onError={() => setFailed(true)}
    />
  );
}
