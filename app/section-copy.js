/* The title and description of each tab, for its metadata. Kept apart from
   app/section-page.js, which is server-only, because the static copy also
   sets the browser tab's title when it moves itself on to a new day
   (app/StaticDay.js).

   Home and Soundtrack Corner are the two tabs that are genuinely about today's
   record, so those two carry it in the title. The rest are about the club. */

import { STATIC_COPY } from "../lib/static-copy.js";

const COPY = {
  home: (album) => ({
    title: `${album.title} by ${album.artist} — Album Of The Day Club`,
    description: `Today's album is ${album.title} by ${album.artist} (${album.year}, ${album.genre}). Rate it, call the vibe, and argue about where it belongs.`,
  }),
  soundtrack: (album) => ({
    title: `Soundtrack Corner: ${album.title} — Album Of The Day Club`,
    description: `Where does ${album.title} by ${album.artist} belong tonight — a game, a film, or a TV show? Cast today's cue, then read the club's case.`,
  }),
  cozy: () => ({
    title: "Cozy Vibes — Album Of The Day Club",
    description:
      "Somewhere to sit between albums. Small, slow browser games with no score to chase and no timer breathing down your neck.",
  }),
  "dead-air": () => ({
    title: "Dead Air — Album Of The Day Club",
    description:
      "A music horror escape room, playable right here. Restore the station systems and find a way out. Sound is optional.",
  }),
  archive: () => ({
    title: "Archive — Album Of The Day Club",
    description:
      "The last 30 days of the club: every album that has aired, and the cues cast for them.",
  }),
  stats: () => ({
    title: "Club Stats — Album Of The Day Club",
    description: STATIC_COPY
      ? "Your own numbers so far: ratings, vibes, puzzle plays and your average."
      : "How the room has voted so far — ratings, vibes, puzzle plays and the long game.",
  }),
  faq: () => ({
    title: "FAQ — Album Of The Day Club",
    description:
      "What this place is, where the albums come from, and why there is nothing to sign up for.",
  }),
};

export const sectionCopy = (key, album) => (COPY[key] || COPY.home)(album);
