import { ALBUMS, getDateString } from "./albums.js";
import { getPageData } from "./daily-picks.js";
import { getAlbumFacts } from "./album-facts.js";
import { playsWholeAlbum } from "./full-album-videos.js";
import { songOnRecord } from "./song-videos.js";
import { recordPlays } from "./tonearm.js";

/* Everything one day's page is rendered from: ForumPage's props (`forum`)
   and what the margins write their copy from (`day`, lib/margin-rails.js).

   SERVER-ONLY, like lib/daily-picks.js, which it reads. app/section-page.js
   renders today's from it on every request, and the static copy's build
   (scripts/build-static.mjs) writes one JSON file per day from it, so the two
   can never describe a day differently.

   The picks are decided on the server, from the recorded schedule, and handed
   to the page. The browser used to compute them itself from the catalog it
   was shipped, so a deploy that changed the catalog changed today's games for
   anyone who loaded the new bundle — mid-day, under votes keyed to the date.
   The track count rides along, looked up here, so the 85KB facts file never
   reaches the browser (docs/performance.md). So does whether today's video is
   the whole album, or which one song of it, which decides the turntable
   (lib/full-album-videos.js, lib/song-videos.js). */
export function dayProps(today, { archive = false } = {}) {
  const {
    picks,
    yesterday,
    tomorrow,
    archive: archiveAlbums,
  } = getPageData({ archive, today });
  const facts = getAlbumFacts(picks.album);
  const albumTracks = facts?.tracks ?? null;
  const song = songOnRecord(picks.album, albumTracks);
  return {
    forum: {
      album: picks.album,
      albumTracks,
      playsWholeAlbum: playsWholeAlbum(picks.album),
      albumSong: songOnRecord(picks.album, albumTracks),
      picks,
      yesterdayAlbum: yesterday,
      tomorrowAlbum: tomorrow,
      archiveAlbums,
      // Noon UTC, so no timezone can move the date onto a neighbouring day
      dateString: getDateString(new Date(`${today}T12:00:00Z`)),
    },
    day: {
      dayKey: today,
      album: picks.album,
      facts,
      plays: recordPlays(
        picks.album.youtubeId,
        playsWholeAlbum(picks.album),
        song,
      ),
      song,
      yesterday,
      tomorrow,
      catalogSize: ALBUMS.length,
    },
  };
}
