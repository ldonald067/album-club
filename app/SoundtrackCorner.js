"use client";

import React, { useEffect, useMemo, useState } from "react";
import { buildSoundtrackCorner } from "@/lib/soundtrack-corner";
import {
  buildShelves,
  CUE_PICKS,
  readStoredCues,
  readStoredPitches,
  resolveCues,
  resolvePitches,
} from "@/lib/cue-sheet";
import { getGameType, getTodayKey, VIBES } from "@/lib/albums";
import { loadJson } from "@/lib/safe-fetch";
import FramedGame from "./FramedGame";
import SceneBoard from "./SceneBoard";

const GAME_LABELS = {
  guess: "Guess the Album",
  cover: "Cover Art Challenge",
  lyric: "Lyric Challenge",
  heardle: "Heardle",
  scramble: "Artist Scramble",
};

const CUE_NAMES = { game: "game", film: "film", tv: "TV" };

const SHELF_NAMES = {
  game: "Game OST",
  film: "Film score",
  tv: "TV needle drops",
};
// A shelf shows its newest covers and opens to the rest: a year of cues
// would otherwise be a wall
const SHELF_PREVIEW = 12;
const PITCH_PREVIEW = 5;

/* The corner spent its whole life ignoring what the same page collected hours
   earlier. Ratings and vibe words are the one kind of album-specific knowledge
   the generator cannot invent and must not: they are real listeners on this
   exact record, today. Mood words are also scene directions, which is the
   corner's entire subject.

   Both floors are the site's existing ones, not new inventions. The vibes
   table stores one row per mood and everyone picks up to three, so `total` is
   never a headcount — your own submission accounts for exactly your picks, and
   anything past that means somebody else weighed in. Ratings are one row per
   submission, so the same subtraction works there. Below either floor this
   renders nothing rather than quoting a room of one back at itself. */
function ClubRead() {
  const [read, setRead] = useState(null);

  useEffect(() => {
    const todayKey = getTodayKey();
    let myVibeCount = 0;

    try {
      const saved = JSON.parse(
        localStorage.getItem(`aotd_vibed_${todayKey}`) || "[]",
      );
      if (Array.isArray(saved)) {
        myVibeCount = Math.min(saved.length, 3);
      }
    } catch {
      // A malformed entry means we cannot subtract our own rows, so subtract
      // the maximum instead: overshooting hides the block, undershooting
      // reports a lone voter as a room.
      myVibeCount = 3;
    }

    const iRated = localStorage.getItem(`aotd_rated_${todayKey}`) ? 1 : 0;

    Promise.all([
      loadJson("/api/rate").catch(() => null),
      loadJson("/api/vibe").catch(() => null),
    ]).then(([rating, vibes]) =>
      setRead({ rating, vibes, myVibeCount, iRated }),
    );
  }, []);

  if (!read) return null;

  const { rating, vibes, myVibeCount, iRated } = read;
  const moods =
    vibes?.distribution && vibes.total > myVibeCount
      ? Object.entries(vibes.distribution)
          .sort((left, right) => right[1] - left[1])
          .slice(0, 3)
          .map(([label]) => label)
      : [];
  const score =
    rating && rating.total > iRated && rating.average > 0 ? rating : null;

  if (!moods.length && !score) return null;

  return (
    <div className="soundtrack-corner-section">
      <div className="soundtrack-section-title">What the club is hearing</div>
      <p className="soundtrack-club-read">
        {moods.length > 0 && (
          <>
            Today the room keeps reaching for{" "}
            {moods.map((mood, index) => {
              const vibe = VIBES.find((entry) => entry.label === mood);
              return (
                <span key={mood}>
                  {index > 0 && (index === moods.length - 1 ? " and " : ", ")}
                  <strong>
                    <span aria-hidden="true">{vibe?.emoji}</span> {mood}
                  </strong>
                </span>
              );
            })}
            .{" "}
          </>
        )}
        {score && (
          <>
            It is sitting at <strong>{score.average}</strong> across{" "}
            {score.total} {score.total === 1 ? "rating" : "ratings"}.{" "}
          </>
        )}
        {/* Only earned when there are mood words: an average on its own says
            nothing about scene work, and "the room agrees" is a claim a mean
            cannot make — it hides its own spread. */}
        {moods.length > 0 &&
          "Mood words are scene directions. Take them, or argue with them too."}
      </p>
    </div>
  );
}

/* Every cue this browser has cast, each with the album it was cast for and the
   club's call on it, and every pitch with the album it was written for
   (lib/cue-sheet.js). Today's album is known here; past days come from the
   server, fetched only when there are past cues or pitches to name. Null until
   they have, so the shelves never show a partial count. */
function useResolvedCues(album) {
  const [stored, setStored] = useState({ cues: [], pitches: [] });
  const [pastAlbums, setPastAlbums] = useState(null);

  useEffect(() => {
    try {
      setStored({
        cues: readStoredCues(window.localStorage),
        pitches: readStoredPitches(window.localStorage),
      });
    } catch {
      setStored({ cues: [], pitches: [] });
    }
  }, []);

  const todayKey = album.key || getTodayKey();
  const oldestPast = [...stored.cues, ...stored.pitches]
    .map((entry) => entry.date)
    .filter((date) => date < todayKey)
    .sort()[0];

  useEffect(() => {
    if (!oldestPast) return;
    loadJson(`/api/soundtrack/days?since=${oldestPast}`)
      .then((data) =>
        setPastAlbums(
          Object.fromEntries(data.days.map((day) => [day.date, day])),
        ),
      )
      .catch(() => setPastAlbums({}));
  }, [oldestPast]);

  return useMemo(() => {
    if (oldestPast && !pastAlbums) return null;
    const albumsByDate = { ...pastAlbums, [todayKey]: album };
    return {
      cues: resolveCues(stored.cues, albumsByDate),
      pitches: resolvePitches(stored.pitches, albumsByDate),
    };
  }, [stored, pastAlbums, oldestPast, todayKey, album]);
}

/* The old cue sheet. Until 2026-12-27 the corner asked where each album
   belonged, a game, a film or TV; the scene board asks something better, but
   whatever a visitor called back then is still theirs to look through. Nothing
   adds to it now. It lives in this browser only. No copy, export or share control, ever — the
   club is somewhere to have an opinion, not to perform one (CLAUDE.md). */
function CueSheet({ resolved, cards }) {
  const [open, setOpen] = useState({});
  if (!resolved) return null;
  const { cues, pitches } = resolved;
  if (cues.length === 0 && pitches.length === 0) return null;

  const shelves = buildShelves(cues);
  const anyMatched = cues.some((cue) => cue.club === cue.pick);
  const shownPitches = open.pitches ? pitches : pitches.slice(0, PITCH_PREVIEW);

  return (
    <details className="corner-fold">
      <summary>Your old cue sheet</summary>
      <p className="soundtrack-cue-sheet-intro">
        From when the corner asked game, film or TV: every album you called,
        filed where you put it.
        {anyMatched && " A gold edge means the club made the same call."}
      </p>
      {CUE_PICKS.map((pick) => {
        const shelf = shelves[pick];
        const shown = open[pick] ? shelf : shelf.slice(0, SHELF_PREVIEW);
        const icon = cards.find((card) => card.key === pick)?.icon;
        return (
          <div key={pick} className="cue-shelf">
            <div className="cue-shelf-head">
              <span aria-hidden="true">{icon}</span> {SHELF_NAMES[pick]}{" "}
              <span className="cue-shelf-count">{shelf.length}</span>
            </div>
            {shelf.length === 0 ? (
              <p className="cue-shelf-empty">Nothing filed here.</p>
            ) : (
              <ul className="cue-shelf-covers">
                {shown.map(({ date, album, club }) => {
                  const matched = club === pick;
                  const name = `${album.title} by ${album.artist}`;
                  return (
                    <li
                      key={date}
                      className={matched ? "matched" : undefined}
                      title={`${name}, ${date}${club ? ` — the club went ${CUE_NAMES[club]}` : ""}`}
                    >
                      {album.image ? (
                        <img
                          src={album.image}
                          alt={
                            matched ? `${name}, same call as the club` : name
                          }
                          width={44}
                          height={44}
                          loading="lazy"
                        />
                      ) : (
                        <span className="cue-shelf-blank">{name}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {shelf.length > SHELF_PREVIEW && (
              <button
                type="button"
                className="cue-shelf-more"
                aria-expanded={Boolean(open[pick])}
                onClick={() =>
                  setOpen((current) => ({ ...current, [pick]: !current[pick] }))
                }
              >
                {open[pick] ? "Show fewer" : `Show all ${shelf.length}`}
              </button>
            )}
          </div>
        );
      })}
      {/* The days the club made no call and you made one yourself */}
      {pitches.length > 0 && (
        <div className="cue-shelf">
          <div className="cue-shelf-head">
            <span aria-hidden="true">📝</span> Your pitches{" "}
            <span className="cue-shelf-count">{pitches.length}</span>
          </div>
          <ul className="cue-pitch-list">
            {shownPitches.map(({ date, text, album }) => (
              <li key={date}>
                {album.image ? (
                  <img
                    src={album.image}
                    alt=""
                    width={32}
                    height={32}
                    loading="lazy"
                  />
                ) : (
                  <span className="cue-pitch-sleeve" aria-hidden="true" />
                )}
                <div className="cue-pitch-entry">
                  <div className="cue-pitch-album">
                    <strong>{album.title}</strong> by {album.artist}, {date}
                  </div>
                  <div className="cue-pitch-text">
                    I&apos;d cue it under {text}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {pitches.length > PITCH_PREVIEW && (
            <button
              type="button"
              className="cue-shelf-more"
              aria-expanded={Boolean(open.pitches)}
              onClick={() =>
                setOpen((current) => ({
                  ...current,
                  pitches: !current.pitches,
                }))
              }
            >
              {open.pitches ? "Show fewer" : `Show all ${pitches.length}`}
            </button>
          )}
        </div>
      )}
    </details>
  );
}

/* The club's writing on today's album: three pitches, two more angles, what to
   listen for and where to go next. It used to be the page, and for one person
   that was a lot of reading with nothing to do. Now it folds away under the
   scene board. A <details>, so it is in the HTML for a crawler and for find in
   page, and opens without JavaScript. */
function ClubNotes({ album, corner }) {
  const { clubCall } = corner;
  return (
    <details className="corner-fold">
      <summary>Read the club&apos;s notes on {album.title}</summary>
      <p className="soundtrack-intro">{corner.intro}</p>
      {clubCall && (
        <p className="soundtrack-club-call">
          <strong>
            The club hears a{" "}
            {clubCall.pick === "tv" ? "TV show" : clubCall.pick}.
          </strong>{" "}
          {clubCall.why}
        </p>
      )}
      <div className="soundtrack-corner-grid">
        {corner.cards.map((card) => (
          <div key={card.key} className="soundtrack-card">
            <div className="soundtrack-card-meta">
              <span className="soundtrack-card-icon" aria-hidden="true">
                {card.icon}
              </span>
              <span className="soundtrack-card-label">{card.label}</span>
              {clubCall?.pick === card.key && (
                <span className="soundtrack-card-club">
                  The club&apos;s call
                </span>
              )}
            </div>
            <div className="soundtrack-card-title">{card.title}</div>
            <p className="soundtrack-card-copy">{card.body}</p>
          </div>
        ))}
      </div>
      <div className="soundtrack-corner-note">{corner.bridgeNote}</div>
      <div className="soundtrack-corner-section">
        <div className="soundtrack-section-title">
          {corner.extraAnglesHeading}
        </div>
        <div className="soundtrack-angle-grid">
          {corner.extraAngles.map((angle) => (
            <div key={angle.key} className="soundtrack-angle-card">
              <div className="soundtrack-angle-label">{angle.label}</div>
              <div className="soundtrack-angle-title">{angle.title}</div>
              <p className="soundtrack-angle-copy">{angle.body}</p>
            </div>
          ))}
        </div>
      </div>
      <ClubRead />
      <div className="soundtrack-corner-section">
        <div className="soundtrack-section-title">
          {corner.listenForHeading}
        </div>
        <ul className="soundtrack-list">
          {corner.listenFor.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
      <div className="soundtrack-corner-section">
        <div className="soundtrack-section-title">
          {corner.recommendationsHeading}
        </div>
        <p className="soundtrack-recommendations-intro">
          {corner.recommendationsIntro}
        </p>
        <div className="soundtrack-recommendations">
          {corner.recommendations.map((recommendation) => (
            <div
              key={`${recommendation.artist}-${recommendation.title}`}
              className="soundtrack-recommendation"
            >
              <span
                className="soundtrack-recommendation-cover"
                aria-hidden="true"
              >
                {recommendation.cover}
              </span>
              <div className="soundtrack-recommendation-copy">
                <div className="soundtrack-recommendation-title">
                  {recommendation.title}
                </div>
                <div className="soundtrack-recommendation-meta">
                  {recommendation.artist} - {recommendation.year}
                </div>
                <p className="soundtrack-recommendation-reason">
                  {recommendation.reason}
                </p>
                <a
                  href={recommendation.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="soundtrack-recommendation-link"
                >
                  {recommendation.cta}
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>
    </details>
  );
}

export default function SoundtrackCorner({ album, onPlayToday }) {
  const corner = useMemo(() => buildSoundtrackCorner(album), [album]);
  const gameLabel = GAME_LABELS[getGameType()] || "today's game";
  const resolvedCues = useResolvedCues(album);

  return (
    <div className="soundtrack-corner">
      <SceneBoard album={album} listenNow={corner.listenNow} />
      <FramedGame />
      <ClubNotes album={album} corner={corner} />
      <CueSheet resolved={resolvedCues} cards={corner.cards} />
      {onPlayToday && (
        <div className="soundtrack-play-cta">
          <button type="button" className="btn-submit" onClick={onPlayToday}>
            🎯 Done digging? Play today&apos;s {gameLabel}
          </button>
        </div>
      )}
    </div>
  );
}
