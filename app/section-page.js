import ForumPage from "./ForumPage";
import MarginRails from "./MarginRails";
import StaticDay from "./StaticDay";
import { sectionCopy } from "./section-copy";
import { getTodayKey } from "@/lib/albums";
import { getFeaturedAlbum } from "@/lib/daily-picks";
import { dayProps } from "@/lib/page-props";

/* One body and one metadata builder shared by every tab route, so a tab is
   two exported lines in app/<key>/page.js and nothing else.

   Every route renders the same ForumPage — the banner, the tab strip and the
   info bar are the same on every tab, and only the panel below them changes.
   What differs per route is the metadata: a link to /archive should say
   Archive, not repeat today's album, or every tab shares one title in a search
   result and in a chat window. The copy is in app/section-copy.js. */

/* force-dynamic lives on each page.js, not here: an export from this module is
   not a route segment config, and Next would silently ignore it. */
export function sectionMetadata(key) {
  const album = getFeaturedAlbum();
  const { title, description } = sectionCopy(key, album);

  return {
    title,
    description,
    openGraph: { title, description, type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

/* Today's page, from lib/page-props.js. On a server that is the whole story:
   every request renders the day it is asked on.

   The static copy (STATIC_EXPORT, scripts/build-static.mjs) is rendered once,
   at build time, so the day baked into its HTML goes stale at midnight UTC.
   StaticDay renders that baked day first, then moves itself on to the
   visitor's real day from the per-day files the build writes. */
export function SectionPage({ section }) {
  const { forum, day } = dayProps(getTodayKey(), {
    archive: section === "archive",
  });
  if (process.env.STATIC_EXPORT === "1") {
    return <StaticDay section={section} initial={{ forum, day }} />;
  }
  return (
    <ForumPage
      rails={<MarginRails section={section} day={day} />}
      {...forum}
      section={section}
    />
  );
}
