"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useEffectEvent,
  useRef,
  useMemo,
  useSyncExternalStore,
  memo,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SECTIONS, sectionPath } from "./sections";
import {
  getListenUrl,
  getTodayKey,
  getDayOfYear,
  ALBUMS,
  VIBES,
  CAROUSEL_ICONS,
  getPuzzleClues,
  getMarqueeMessage,
  getGameType,
  scrambleArtist,
} from "@/lib/albums";
import { loadJson, postJson } from "@/lib/safe-fetch";
import { withBase } from "@/lib/base-path";
import { STATIC_COPY } from "@/lib/static-copy";
import { installStorageFallback, isTemporary } from "@/lib/storage-fallback";
import { checkAlbumGuess, searchAlbums } from "@/lib/guess-match";
import {
  fillsBlanks,
  lyricHints,
  lyricPuzzle,
  sameTry,
} from "@/lib/lyric-puzzle";
import { CHECK_MS, pageTurner, PAUSE_HOLD_MINUTES } from "@/lib/day-over";
import { songBandGradient, trackBandsGradient } from "@/lib/vinyl-bands";
import { useResultFocus } from "./use-result-focus";
import {
  albumToSong,
  armAngle,
  armClasses,
  angleToward,
  clampDragAngle,
  onRecord,
  onSongTarget,
  progressAtAngle,
  progressAtRadius,
  radiusAtAngle,
  recordPlays,
  recordTurns,
  songAtRadius,
  songLetGo,
  songToAlbum,
  AIM_PX,
  DECK_VARS,
  LABEL_EDGE,
  REST_ANGLE,
} from "@/lib/tonearm";
import { readFullPlays, recordFullPlay } from "@/lib/needle";
import { recordArt, SPIRAL_PATH, ZOETROPE_FRAMES } from "@/lib/record-art";
import { readStoredVote } from "@/lib/stored-vote";
import { getRoomCue } from "@/lib/tallies";
import AlbumPlayback from "./AlbumPlayback";

/* The day's picks — every game's album and both pairs — decided once on the
   server from the recorded schedule (lib/daily-picks.js) and provided here.
   Components used to compute them in the browser from the catalog they were
   shipped, which let a mid-day deploy change today's contest for anyone who
   loaded the new bundle. Read them from here; never recompute. */
const DailyPicksContext = createContext(null);
const useDailyPicks = () => useContext(DailyPicksContext);

/* A plain import: the component is small, and the 917KB Webamp bundle it drives
   is not bundled at all — it is fetched from /vendor at runtime. next/dynamic
   was tried first and was not enough, because Turbopack prefetched the chunk
   onto the default view. See app/WebampView.js. */
import WebampView from "./WebampView";

/* Before anything below reads storage: a browser that blocks it throws, and
   one throw in an effect used to replace the whole site with the error card. */
installStorageFallback();
const neverChanges = () => () => {};

/* ─── Constants ─── */
const SHAKE_MS = 400;
/* Code-split, but server-rendered. `ssr: false` was right while the corner was
   a hidden tab of the one home page — the server had no reason to render a
   panel nobody had opened. It became wrong the day /soundtrack was a route of
   its own: the whole point of that route is being linkable and findable, and a
   crawler was served "Opening Soundtrack Corner..." and nothing else.

   Removing the flag costs the home page nothing. The corner only renders when
   the soundtrack tab is the one being shown, so Home never pulls it either way;
   the dynamic boundary that keeps its weight out of the main chunk is the
   import, not the flag. Measured before and after on a production build. */
const SoundtrackCorner = dynamic(() => import("./SoundtrackCorner"), {
  loading: () => (
    <p className="soundtrack-intro">Opening Soundtrack Corner...</p>
  ),
});

/* ─── Confetti utility (cached dynamic import, respects reduced motion) ─── */
let _confetti = null;
async function fireConfetti(options = {}) {
  if (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return;
  }
  if (!_confetti) _confetti = (await import("canvas-confetti")).default;
  _confetti({
    particleCount: 80,
    spread: 70,
    origin: { y: 0.6 },
    ...options,
  });
}

/* ─── Shared Components ─── */

/** Vote is locked in but community results haven't arrived yet */
function ResultsPending({ label, onRetry }) {
  return (
    <div className="results-pending" role="status">
      <span>{label}</span>
      <button type="button" className="results-pending-retry" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

/** Soundtrack Corner — today's album as game / film / TV cue music */
function SoundtrackCornerPanel({ album }) {
  const router = useRouter();

  return (
    <div className="panel">
      <div className="panel-header">
        <h2 className="panel-title">
          <i className="hn hn-headphones" aria-hidden="true" /> SOUNDTRACK
          CORNER
        </h2>
        <span className="panel-header-note">Game / film / TV</span>
      </div>
      <div className="panel-body">
        <SoundtrackCorner
          album={album}
          /* Home is a route now, so this is a real navigation — which also
             means the scroll reset comes free with it. */
          onPlayToday={() => router.push("/")}
        />
      </div>
    </div>
  );
}

/** Home-page teaser row for the Soundtrack Corner tab */
function SoundtrackMini() {
  const todayKey = getTodayKey();
  const [myPick, setMyPick] = useState(null);
  useEffect(() => {
    setMyPick(localStorage.getItem(`aotd_soundtrack_${todayKey}`));
  }, [todayKey]);

  return (
    <MiniTeaser
      icon="🎧"
      title="Soundtrack Corner"
      subtitle={
        myPick
          ? `You cast it for ${myPick} — read the club's case`
          : "Game, film, or TV? Cast today's cue"
      }
      href={sectionPath("soundtrack")}
    />
  );
}

/** Guess history list */
function GuessHistory({ guesses, checkFn }) {
  return (
    <div className="guess-history">
      {guesses.map((g, i) => (
        <div
          key={i}
          className={`guess-item ${checkFn(g) ? "correct" : "wrong"}`}
        >
          <span className="guess-num">#{i + 1}</span>
          <span className="guess-text">{g}</span>
          <span>{checkFn(g) ? "✅" : "❌"}</span>
        </div>
      ))}
    </div>
  );
}

/** How the room did on today's puzzle. Nothing for a room of one: "0/1
    players solved it today (0%)" is the visitor's own miss read back to them,
    and on the static copy it is all anyone would ever see. */
function GuessCommunity({ stats }) {
  if (!stats || stats.totalPlayers <= 1) return null;
  return (
    <div className="guess-community">
      {stats.totalSolved}/{stats.totalPlayers} players solved it today (
      {Math.round((stats.totalSolved / stats.totalPlayers) * 100)}%)
    </div>
  );
}

/* After a vote nobody else has cast one with. On a server another may land
   later; on the static copy none can, so it does not say to come back. */
const ALONE_LINE = STATIC_COPY
  ? "Locked in for today."
  : "First one in today. Come back later and see whether the room backs you up.";

/** Why a guess was turned away without costing a turn, until the box changes. */
function useGuessNudge(currentGuess) {
  const [nudge, setNudge] = useState(null);
  return [
    nudge?.text === currentGuess ? nudge.message : null,
    (message) => setNudge({ text: currentGuess, message }),
  ];
}

function GuessNudge({ message }) {
  return message ? (
    <p className="submit-error" role="alert">
      {message}
    </p>
  ) : null;
}

function ActivityStatusNote({ children, tone = "default" }) {
  return (
    <div
      className={`activity-status-note${tone !== "default" ? ` ${tone}` : ""}`}
      role="status"
    >
      {children}
    </div>
  );
}

/**
 * A saved game round, or null if the stored value can't be trusted. Takes
 * localStorage.getItem's result as it is: no saved round (null) gives null.
 *
 * JSON.parse only rejects malformed text. Well-formed JSON of the wrong shape —
 * an older build's format, a partial write — used to reach setGuesses() and
 * crash render, unrecoverably: the error boundary's "Try again" re-reads the
 * same key. Checking Array.isArray alone was not enough, because the guesses are
 * later fed through g.toLowerCase(), so ["", null] passes the container check
 * and still throws.
 */
function readSavedRound(raw) {
  try {
    const state = JSON.parse(raw);
    if (!state || typeof state !== "object") return null;
    if (!Array.isArray(state.guesses)) return null;
    if (!state.guesses.every((g) => typeof g === "string")) return null;
    return {
      guesses: state.guesses,
      gameOver: state.gameOver === true,
      solved: state.solved === true,
    };
  } catch {
    return null;
  }
}

/** Album autocomplete input with dropdown suggestions + keyboard navigation */
function AlbumAutocomplete({
  guesses,
  currentGuess,
  onGuessChange,
  onSubmit,
  shaking,
  inputRef,
  nudge,
}) {
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestionIndex, setSuggestionIndex] = useState(-1);

  const filtered = useMemo(
    () => searchAlbums(currentGuess, guesses),
    [currentGuess, guesses],
  );

  return (
    <>
      <GuessNudge message={nudge} />
      <div className={`guess-input-wrap${shaking ? " shaking" : ""}`}>
        <div className="guess-input-container">
          <input
            ref={inputRef}
            type="text"
            className="form-input"
            value={currentGuess}
            aria-label="Guess the album"
            onChange={(e) => {
              onGuessChange(e.target.value);
              setShowSuggestions(true);
              setSuggestionIndex(-1);
            }}
            onFocus={() => setShowSuggestions(true)}
            onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
            placeholder="Type an album name..."
            role="combobox"
            aria-expanded={showSuggestions && filtered.length > 0}
            aria-autocomplete="list"
            aria-controls="album-suggestions"
            aria-activedescendant={
              suggestionIndex >= 0
                ? `album-suggestion-${suggestionIndex}`
                : undefined
            }
            onKeyDown={(e) => {
              if (
                showSuggestions &&
                filtered.length > 0 &&
                e.key === "ArrowDown"
              ) {
                e.preventDefault();
                setSuggestionIndex((prev) =>
                  prev < filtered.length - 1 ? prev + 1 : 0,
                );
              } else if (
                showSuggestions &&
                filtered.length > 0 &&
                e.key === "ArrowUp"
              ) {
                e.preventDefault();
                setSuggestionIndex((prev) =>
                  prev > 0 ? prev - 1 : filtered.length - 1,
                );
              } else if (e.key === "Enter") {
                if (suggestionIndex >= 0 && filtered[suggestionIndex]) {
                  onGuessChange(filtered[suggestionIndex].title);
                  setShowSuggestions(false);
                  setSuggestionIndex(-1);
                } else {
                  onSubmit();
                }
              } else if (e.key === "Escape") {
                setShowSuggestions(false);
                setSuggestionIndex(-1);
              }
            }}
          />
          {showSuggestions && filtered.length > 0 && (
            <div className="suggestions" role="listbox" id="album-suggestions">
              {filtered.map((a, i) => (
                <div
                  key={i}
                  id={`album-suggestion-${i}`}
                  className={`suggestion-item${i === suggestionIndex ? " highlighted" : ""}`}
                  role="option"
                  aria-selected={i === suggestionIndex}
                  onMouseDown={() => {
                    onGuessChange(a.title);
                    setShowSuggestions(false);
                    setSuggestionIndex(-1);
                  }}
                  onMouseEnter={() => setSuggestionIndex(i)}
                >
                  {a.cover} <strong>{a.title}</strong>{" "}
                  <span className="muted-text">— {a.artist}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <button
          className="btn-submit"
          onClick={onSubmit}
          disabled={!currentGuess.trim()}
        >
          Guess
        </button>
      </div>
    </>
  );
}

/* ─── Forum signatures (easter egg) ─── */
const FORUM_SIGS = [
  "— xXMusicFan2004Xx | 'If the bass don't hit, I don't sit'",
  "— vinyl_4_life | 'Albums > playlists, always.'",
  "— StereoPhoenix | 'I rate albums, therefore I am.'",
  "— bassline_queen | 'Turn it up until the neighbors complain.'",
  "— The_Riff_Lord | 'My ears have trust issues with singles.'",
  "— lo-fi_larry | 'Listening is not a passive sport.'",
  "— NightOwlBeats | 'Every album deserves at least one full listen.'",
  "— PixelPunk99 | '128kbps? In this economy?'",
  "— CrateDigger3000 | 'My backlog has a backlog.'",
  "— echo_chamber | 'I don't have a problem, I have a collection.'",
  "— B_Side_Betty | 'The deep cuts are where they hide the truth.'",
  "— TrackTwoTruther | 'Track 2 is always the thesis. Always.'",
  "— sleeve_notes_sam | 'I read the credits like a novel.'",
  "— MiniDiscMartyr | 'I was right and the format war was rigged.'",
  "— gatefold_greg | 'Double albums are a lifestyle choice.'",
  "— hiss_and_pop | 'The crackle is part of the song.'",
  "— skip_no_tracks | 'Sequencing is sacred. Fight me politely.'",
  "— Aux_Cord_Aunt | 'Whoever holds the aux holds the room.'",
  "— midnight_presser | 'Refresh at 00:00 UTC or you're a tourist.'",
  "— liner_note_lore | 'Every album is a rumor until you've heard it twice.'",
  "— FirstPressingFran | 'Remasters are apologies. Sometimes accepted.'",
  "— headphone_hermit | 'Speakers are for sharing. I am not.'",
  "— the_fade_out_fan | 'Cold endings are a crime of cowardice.'",
  "— WalkmanWarrior | 'Side A on the way there, Side B on the way back.'",
];

/* ─── Visit rank (forum-style) ─── */
const VISIT_RANKS = [
  { min: 0, label: "Lurker", icon: "👁️" },
  { min: 3, label: "Newbie", icon: "🌱" },
  { min: 7, label: "Regular", icon: "🎧" },
  { min: 14, label: "Member", icon: "💿" },
  { min: 30, label: "Veteran", icon: "🎸" },
  { min: 60, label: "Elder", icon: "👑" },
  { min: 100, label: "Legend", icon: "⭐" },
];

function getVisitRank() {
  const count = parseInt(localStorage.getItem("aotd_visit_count") || "0", 10);
  let rank = VISIT_RANKS[0];
  let rankIndex = 0;
  for (let i = 0; i < VISIT_RANKS.length; i++) {
    if (count >= VISIT_RANKS[i].min) {
      rank = VISIT_RANKS[i];
      rankIndex = i;
    }
  }
  const nextRank = VISIT_RANKS[rankIndex + 1] || null;
  const progress = nextRank
    ? (count - rank.min) / (nextRank.min - rank.min)
    : 1;
  return { ...rank, count, nextRank, progress };
}

/* ─── Skin picker ───
   Two looks: the default 2004 forum, and a 1990s desktop skin. The skin is a
   data-theme attribute on <html>; all of its styling lives in globals.css, so
   nothing here needs to know what the skin actually changes.

   aotd_theme is a NEW key. Nothing existing was renamed — doing so silently
   discards a visitor's history and looks identical on a fresh profile. */
const THEMES = [
  { value: "default", label: "Default" },
  { value: "vintage", label: "Vintage" },
];

function ThemePicker() {
  const [theme, setTheme] = useState("default");

  useEffect(() => {
    // layout.js already applied the saved skin before paint; read it back so
    // the control agrees with what is on screen.
    const applied = document.documentElement.getAttribute("data-theme");
    setTheme(applied === "vintage" ? "vintage" : "default");
  }, []);

  const changeTheme = (value) => {
    setTheme(value);
    if (value === "vintage") {
      document.documentElement.setAttribute("data-theme", "vintage");
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
    try {
      localStorage.setItem("aotd_theme", value);
    } catch {
      // Private-mode browsers refuse writes; the skin still applies this visit
    }
  };

  return (
    <span className="theme-picker">
      <label htmlFor="aotd-skin">Skin</label>
      <select
        id="aotd-skin"
        className="theme-select"
        value={theme}
        onChange={(event) => changeTheme(event.target.value)}
      >
        {THEMES.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </span>
  );
}

/* ─── Streak milestones ─── */
const STREAK_MILESTONES = [
  { at: 3, msg: "3 days strong! You're building a habit." },
  { at: 7, msg: "A whole week! You're a regular now!" },
  { at: 14, msg: "Two weeks straight — serious dedication." },
  { at: 30, msg: "One month! You belong here." },
  { at: 60, msg: "60 days?! You're practically staff." },
  { at: 100, msg: "LEGEND STATUS ACHIEVED. 100 days." },
];
// Pre-computed: highest milestone first for .find() lookups
const STREAK_MILESTONES_DESC = [...STREAK_MILESTONES].reverse();

function getCelebratedMilestones() {
  try {
    return JSON.parse(
      localStorage.getItem("aotd_milestones_celebrated") || "[]",
    );
  } catch {
    return [];
  }
}

function markMilestoneCelebrated(milestone) {
  const celebrated = getCelebratedMilestones();
  if (!celebrated.includes(milestone)) {
    celebrated.push(milestone);
    localStorage.setItem(
      "aotd_milestones_celebrated",
      JSON.stringify(celebrated),
    );
  }
}

function incrementVisitCount(todayKey) {
  const lastVisit = localStorage.getItem("aotd_last_visit");
  if (lastVisit === todayKey) return; // already counted today
  const count = parseInt(localStorage.getItem("aotd_visit_count") || "0", 10);
  localStorage.setItem("aotd_visit_count", (count + 1).toString());
  localStorage.setItem("aotd_last_visit", todayKey);
}

/* ─── Konami Code detector ─── */
// ⌁ Matrix etchings scratched into a record's runout groove, revealed by
// flipping it. Real pressings carry these; engineers have hidden jokes in them
// since the 60s.
const RUNOUT_ETCHINGS = [
  "PLAY LOUD OR NOT AT ALL",
  "IF YOU CAN READ THIS YOU ARE TOO CLOSE",
  "TRACK 2 KNOWS WHAT IT DID",
  "PRESSED WHILE THE ROOM ARGUED",
  "NO FILLER WAS HARMED",
  "RETURN TO SLEEVE WHEN DONE",
];

// 💿 Shown in the tab title while you're away — the club doesn't stop for you
const AWAY_TITLES = [
  "💿 still spinning — AOTD",
  "💿 nobody paused it — AOTD",
  "💿 side A, unattended — AOTD",
  "💿 the room kept talking — AOTD",
];

const KONAMI_CODE = [
  "ArrowUp",
  "ArrowUp",
  "ArrowDown",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ArrowLeft",
  "ArrowRight",
  "b",
  "a",
];

/* ─── Color utility ─── */
function isLightColor(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.5;
}

/* ─── Rate & Reveal ─── */
function RateReveal({ albumKey }) {
  const [myRating, setMyRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [results, setResults] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [justRevealed, setJustRevealed] = useState(false);
  const [locking, setLocking] = useState(false);
  const [error, setError] = useState(null);
  const [resultRef, focusResult] = useResultFocus();

  const loadResults = () => {
    loadJson("/api/rate")
      .then(setResults)
      .catch(() => setResults(null));
  };

  useEffect(() => {
    const saved = localStorage.getItem(`aotd_rated_${albumKey}`);
    if (saved) {
      setMyRating(parseInt(saved));
      setRevealed(true);
      loadResults();
    }
  }, [albumKey]);

  const submit = async () => {
    if (myRating === 0 || submitting) return;
    // Voted in another tab since this one loaded? Show that vote instead of
    // casting a second one (lib/stored-vote.js).
    const alreadyRated = readStoredVote(`aotd_rated_${albumKey}`);
    if (alreadyRated) {
      setMyRating(parseInt(alreadyRated));
      focusResult();
      setRevealed(true);
      loadResults();
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const data = await postJson("/api/rate", { rating: myRating });
      localStorage.setItem(`aotd_rated_${albumKey}`, myRating.toString());
      window.dispatchEvent(new Event("aotd-activity"));
      setLocking(true);
      await new Promise((r) => setTimeout(r, 600));
      setLocking(false);
      fireConfetti({ particleCount: 40, spread: 50 });
      setResults(data);
      setRevealed(true);
      setJustRevealed(true);
      focusResult();
    } catch (err) {
      setError(err.message || "Something went wrong. Try again.");
    }
    setSubmitting(false);
  };

  const getPercentile = () => {
    if (!results) return 0;
    const below = Object.entries(results.distribution)
      .filter(([r]) => parseInt(r) < myRating)
      .reduce((sum, [, count]) => sum + count, 0);
    return results.total > 0 ? Math.round((below / results.total) * 100) : 0;
  };

  const getHotTake = () => {
    if (!results || results.total <= 1) return null;
    const avg = parseFloat(results.average);
    const diff = myRating - avg;
    const absDiff = Math.abs(diff);
    if (absDiff <= 1)
      return {
        emoji: "\ud83e\udd1d",
        text: "Crowd pleaser \u2014 you and the hive mind agree",
        cls: "crowd",
      };
    if (absDiff >= 4)
      return {
        emoji: "\ud83d\udd25",
        text: `Hot take! You said ${myRating}, crowd says ${avg}`,
        cls: "hot",
      };
    if (diff > 0)
      return {
        emoji: "\ud83d\ude0e",
        text: `Bigger fan \u2014 you went ${myRating} vs the crowd's ${avg}`,
        cls: "hot",
      };
    // Rated 1-4 below the crowd. That's a divergence, same as "Bigger fan" in
    // the other direction, so it takes the same orange styling \u2014 "crowd" is the
    // green badge reserved for actually agreeing with the room.
    return {
      emoji: "\ud83e\uddd0",
      text: `Tough critic \u2014 you went ${myRating} vs the crowd's ${avg}`,
      cls: "hot",
    };
  };

  // Gate on the local flag, never on the fetch — otherwise a slow/failed GET
  // re-shows the voting UI to someone who already voted (double-count risk)
  if (revealed && !results) {
    return (
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <i className="hn hn-star" aria-hidden="true" /> RATE &amp; REVEAL —
            YOUR RESULTS
          </h2>
        </div>
        <div className="panel-body">
          <ResultsPending
            label={`Your ${myRating}/10 is locked in — fetching the room's numbers...`}
            onRetry={loadResults}
          />
        </div>
      </div>
    );
  }

  if (revealed && results) {
    const maxCount = Math.max(...Object.values(results.distribution), 1);
    const hotTake = getHotTake();
    /* Nobody else has rated today. With the audience the site has, that is the
       reveal nearly every visitor gets, and it used to be four stats and a
       histogram that each restated one number: Average 8/10 (theirs), Total
       Ratings 1, Rated Higher Than 0% — a deflating first result on the site —
       and ten bars growing in one after another, nine of them at zero. Vibe
       Check already refuses to quote a room of one ("You and 100% felt Dreamy"
       is just you, restated); this is the same rule. The full view comes back
       on its own once a second rating lands, which is what "check back" means. */
    const alone = results.total <= 1;
    return (
      <div
        className={`panel${justRevealed ? " animate-reveal" : ""}`}
        role="status"
        aria-live="polite"
      >
        <div className="panel-header">
          <h2 className="panel-title" ref={resultRef} tabIndex={-1}>
            <i className="hn hn-star" aria-hidden="true" /> RATE &amp; REVEAL —
            YOUR RESULTS
          </h2>
        </div>
        <div className="panel-body">
          {hotTake && (
            <div className={`hot-take hot-take-${hotTake.cls}`}>
              {hotTake.emoji} {hotTake.text}
            </div>
          )}
          {alone ? (
            <div className="rate-solo">
              <div className="rate-solo-num">
                {myRating}
                <span className="rate-solo-of">/10</span>
              </div>
              <p className="rate-solo-line">
                {STATIC_COPY
                  ? "Locked in. Your ratings add up on the Stats tab."
                  : "First number on the board today. Come back later and see where the room lands around it."}
              </p>
            </div>
          ) : (
            <>
              <div className="rate-summary">
                <div className="rate-stat">
                  <div className="rate-stat-num">{myRating}/10</div>
                  <div className="rate-stat-label">Your Rating</div>
                </div>
                <div className="rate-stat">
                  <div className="rate-stat-num">{results.average}/10</div>
                  <div className="rate-stat-label">Average</div>
                </div>
                <div className="rate-stat">
                  <div className="rate-stat-num">{results.total}</div>
                  <div className="rate-stat-label">Total Ratings</div>
                </div>
                <div className="rate-stat">
                  <div className="rate-stat-num">{getPercentile()}%</div>
                  <div className="rate-stat-label">Rated Higher Than</div>
                </div>
              </div>
              <div className="histogram">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <div key={n} className="histo-col">
                    <div className="histo-bar-wrap">
                      <div
                        className={`histo-bar ${n === myRating ? "mine" : ""}${justRevealed ? " animate-grow" : ""}`}
                        style={{
                          height: `${(results.distribution[n] / maxCount) * 100}%`,
                          animationDelay: justRevealed
                            ? `${n * 80}ms`
                            : undefined,
                        }}
                      />
                    </div>
                    <div
                      className={`histo-count ${n === myRating ? "mine" : ""}`}
                    >
                      {results.distribution[n]}
                    </div>
                    <div
                      className={`histo-label ${n === myRating ? "mine" : ""}`}
                    >
                      {n}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="panel">
      <div className="panel-header">
        <h2 className="panel-title">
          <i className="hn hn-star" aria-hidden="true" /> RATE &amp; REVEAL
        </h2>
      </div>
      <div className="panel-body rate-input">
        <p className="activity-prompt">
          Pick your number and lock it in. No take-backs.
        </p>
        <div className="star-row">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
            <button
              key={n}
              className={`star-lg${n <= (hover || myRating) ? " active" : ""}${locking && n <= myRating ? " pulsing" : ""}`}
              style={
                locking && n <= myRating
                  ? { animationDelay: `${(n - 1) * 50}ms` }
                  : undefined
              }
              onClick={() => !locking && setMyRating(n)}
              onMouseEnter={() => !locking && setHover(n)}
              onMouseLeave={() => setHover(0)}
              aria-label={`Rate ${n} out of 10`}
            >
              <span aria-hidden="true">★</span>
            </button>
          ))}
        </div>
        {myRating > 0 && <div className="score-lg">{myRating}/10</div>}
        {error && (
          <p className="submit-error" role="alert">
            {error}
          </p>
        )}
        <button
          className={`btn-submit${locking ? " locking" : ""}`}
          onClick={submit}
          disabled={myRating === 0 || submitting || locking}
        >
          {locking
            ? "✨ Locking..."
            : submitting
              ? "⏳ Submitting..."
              : "🔒 Lock It In"}
        </button>
      </div>
    </div>
  );
}

/* ─── Playlist Poll ─── */
/** Compute playlist voting streak from localStorage */
function getPlaylistStreak() {
  let addStreak = 0;
  let skipStreak = 0;
  const today = new Date();
  for (let i = 0; i < 60; i++) {
    // Exact 24h steps land on consecutive UTC days (setDate is local and
    // can skip a UTC day across DST shifts)
    const d = new Date(today.getTime() - i * 86400000);
    const key = d.toISOString().split("T")[0];
    const val = localStorage.getItem(`aotd_playlist_${key}`);
    if (!val) break;
    if (i === 0 && val === "yes") {
      addStreak = 1;
    } else if (i === 0 && val === "no") {
      skipStreak = 1;
    } else if (val === "yes" && addStreak > 0) {
      addStreak++;
    } else if (val === "no" && skipStreak > 0) {
      skipStreak++;
    } else {
      break;
    }
  }
  return { addStreak, skipStreak };
}

/** Compute monthly playlist add rate from localStorage */
function getMonthlyAddRate() {
  // UTC to match the aotd_playlist_<key> dates, which come from getTodayKey()
  const now = new Date();
  const monthPrefix = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  let added = 0;
  let total = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key || !key.startsWith("aotd_playlist_")) continue;
    const dateStr = key.replace("aotd_playlist_", "");
    if (!dateStr.startsWith(monthPrefix)) continue;
    total++;
    if (localStorage.getItem(key) === "yes") added++;
  }
  return { added, total };
}

function PlaylistPoll({ albumKey }) {
  const [myVote, setMyVote] = useState(null);
  const [results, setResults] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [locking, setLocking] = useState(false);
  const [justRevealed, setJustRevealed] = useState(false);
  const [error, setError] = useState(null);
  const [resultRef, focusResult] = useResultFocus();

  const loadResults = () => {
    loadJson("/api/playlist")
      .then(setResults)
      .catch(() => setResults(null));
  };

  useEffect(() => {
    const saved = localStorage.getItem(`aotd_playlist_${albumKey}`);
    if (saved) {
      setMyVote(saved === "yes");
      setSubmitted(true);
      loadResults();
    }
  }, [albumKey]);

  const submit = async (vote) => {
    if (submitting || locking) return;
    // Voted in another tab since this one loaded? Show that vote instead of
    // casting a second one (lib/stored-vote.js).
    const alreadyVoted = readStoredVote(`aotd_playlist_${albumKey}`);
    if (alreadyVoted) {
      setMyVote(alreadyVoted === "yes");
      focusResult();
      setSubmitted(true);
      loadResults();
      return;
    }
    setMyVote(vote);
    setSubmitting(true);
    setError(null);
    try {
      const data = await postJson("/api/playlist", { vote });
      localStorage.setItem(`aotd_playlist_${albumKey}`, vote ? "yes" : "no");
      window.dispatchEvent(new Event("aotd-activity"));
      setLocking(true);
      setSubmitting(false);
      await new Promise((r) => setTimeout(r, 500));
      setLocking(false);
      fireConfetti({ particleCount: 30, spread: 40 });
      setResults(data);
      setSubmitted(true);
      setJustRevealed(true);
      focusResult();
    } catch (err) {
      setError(err.message || "Something went wrong. Try again.");
      setMyVote(null);
      setSubmitting(false);
    }
  };

  if (submitted && !results) {
    return (
      <div className="playlist-poll">
        <ResultsPending
          label={`You voted ${myVote ? "Yes" : "Nah"} \u2014 fetching the split...`}
          onRetry={loadResults}
        />
      </div>
    );
  }

  if (submitted && results) {
    const yesPct =
      results.total > 0 ? Math.round((results.yes / results.total) * 100) : 0;
    const noPct = 100 - yesPct;
    const { addStreak, skipStreak } = getPlaylistStreak();
    const monthRate = getMonthlyAddRate();
    const streakMsg =
      addStreak >= 2
        ? `\ud83d\udd25 ${addStreak} adds in a row`
        : skipStreak >= 2
          ? `\ud83e\uddd0 ${skipStreak} skips in a row \u2014 picky listener`
          : null;
    return (
      <div
        className={`playlist-poll${justRevealed ? " animate-reveal" : ""}`}
        role="status"
        aria-live="polite"
      >
        <div className="playlist-question" ref={resultRef} tabIndex={-1}>
          {myVote ? "\ud83c\udfa7" : "\ud83d\udeab"} You voted{" "}
          <strong>{myVote ? "Yes" : "Nah"}</strong>
        </div>
        {/* One vote is your own, as in Album vs Album: a full bar reading
            100% against "(1)" and "(0)" is not a split */}
        {results.total > 1 ? (
          <>
            <div className="playlist-bar-wrap">
              <div
                className={`playlist-bar-yes${justRevealed ? " animate-bar" : ""}`}
                style={{ width: `${yesPct}%` }}
              >
                {yesPct > 15 && `${yesPct}%`}
              </div>
              <div
                className={`playlist-bar-no${justRevealed ? " animate-bar" : ""}`}
                style={{ width: `${noPct}%` }}
              >
                {noPct > 15 && `${noPct}%`}
              </div>
            </div>
            <div className="playlist-labels">
              <span>🎧 Add it ({results.yes})</span>
              <span>🚫 Skip it ({results.no})</span>
            </div>
          </>
        ) : (
          <div className="matchup-alone">{ALONE_LINE}</div>
        )}
        {(streakMsg || monthRate.total >= 2) && (
          <div className="playlist-meta">
            {streakMsg && <span className="playlist-streak">{streakMsg}</span>}
            {monthRate.total >= 2 && (
              <span className="playlist-month-rate">
                This month: {monthRate.added}/{monthRate.total} added (
                {Math.round((monthRate.added / monthRate.total) * 100)}%)
              </span>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="playlist-poll">
      <h2 className="playlist-question">
        Would you add this to your playlist?
      </h2>
      {error && (
        <p className="submit-error" role="alert">
          {error}
        </p>
      )}
      <div className="playlist-buttons">
        <button
          className={`playlist-btn playlist-yes${locking && myVote ? " pulsing" : ""}`}
          onClick={() => submit(true)}
          disabled={submitting || locking}
        >
          {locking && myVote
            ? "\u2728 Locking..."
            : "\ud83c\udfa7 Yeah, add it"}
        </button>
        <button
          className={`playlist-btn playlist-no${locking && !myVote ? " pulsing" : ""}`}
          onClick={() => submit(false)}
          disabled={submitting || locking}
        >
          {locking && !myVote
            ? "\u2728 Locking..."
            : "\ud83d\udeab Nah, skip it"}
        </button>
      </div>
    </div>
  );
}

/* ─── Album vs Album ─── */
const VersusMatchup = memo(function VersusMatchup() {
  const todayKey = getTodayKey();
  const { albumA, albumB } = useDailyPicks().versus;
  const [myPick, setMyPick] = useState(null);
  const [results, setResults] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [justRevealed, setJustRevealed] = useState(false);
  const [error, setError] = useState(null);
  const [resultRef, focusResult] = useResultFocus();

  const loadResults = () => {
    loadJson("/api/matchup?type=versus")
      .then(setResults)
      .catch(() => setResults(null));
  };

  useEffect(() => {
    const saved = localStorage.getItem(`aotd_versus_${todayKey}`);
    if (saved) {
      setMyPick(saved);
      setSubmitted(true);
      loadResults();
    }
  }, [todayKey]);

  const submit = async (pick) => {
    if (submitting) return;
    // Voted in another tab since this one loaded? Show that vote instead of
    // casting a second one (lib/stored-vote.js).
    const alreadyPicked = readStoredVote(`aotd_versus_${todayKey}`);
    if (alreadyPicked) {
      setMyPick(alreadyPicked);
      focusResult();
      setSubmitted(true);
      loadResults();
      return;
    }
    setMyPick(pick);
    setSubmitting(true);
    setError(null);
    try {
      const data = await postJson("/api/matchup", { type: "versus", pick });
      localStorage.setItem(`aotd_versus_${todayKey}`, pick);
      window.dispatchEvent(new Event("aotd-activity"));
      fireConfetti({ particleCount: 25, spread: 35 });
      setResults(data);
      setSubmitted(true);
      setJustRevealed(true);
      focusResult();
    } catch (err) {
      setError(err.message || "Something went wrong.");
      setMyPick(null);
      setSubmitting(false);
    }
  };

  const renderCard = (album, side, btn) => (
    <div className={`versus-card${myPick === side ? " selected" : ""}`}>
      {/* Eager, not lazy: Album vs Album sits in the first screenful, and a
          lazy image there does not fetch until something makes the browser
          re-evaluate — so both covers sat as empty white squares on load. */}
      <img
        src={album.image}
        alt={`${album.title} by ${album.artist}`}
        className="versus-cover"
        loading="eager"
      />
      <div className="versus-info">
        <strong>{album.title}</strong>
        <br />
        {album.artist}
        <br />
        <span className="versus-meta">
          {album.year} &middot; {album.genre}
        </span>
      </div>
      {btn}
    </div>
  );

  if (submitted && !results) {
    return (
      <div className="versus-matchup">
        <ResultsPending
          label={`You picked ${myPick === "A" ? albumA.title : albumB.title} — fetching the room's split...`}
          onRetry={loadResults}
        />
      </div>
    );
  }

  if (submitted && results) {
    const aPct =
      results.total > 0 ? Math.round((results.a / results.total) * 100) : 50;
    const bPct = 100 - aPct;
    return (
      <div
        className={`versus-matchup${justRevealed ? " animate-reveal" : ""}`}
        role="status"
        aria-live="polite"
      >
        <div className="versus-header" ref={resultRef} tabIndex={-1}>
          &#x2694;&#xFE0F; You picked{" "}
          <strong>{myPick === "A" ? albumA.title : albumB.title}</strong>
        </div>
        <div className="versus-cards">
          {renderCard(albumA, "A")}
          <span className="versus-vs">VS</span>
          {renderCard(albumB, "B")}
        </div>
        {/* One vote is your own — a 100%/0% split against "(1)" and "(0)"
            reads as a dead room rather than a result. */}
        {results.total > 1 ? (
          <>
            <div className="matchup-bar-wrap">
              <div
                className={`matchup-bar-a${justRevealed ? " animate-bar" : ""}`}
                style={{ width: `${aPct}%` }}
              >
                {aPct > 15 && `${aPct}%`}
              </div>
              <div
                className={`matchup-bar-b${justRevealed ? " animate-bar" : ""}`}
                style={{ width: `${bPct}%` }}
              >
                {bPct > 15 && `${bPct}%`}
              </div>
            </div>
            <div className="matchup-labels">
              <span>
                {albumA.title} ({results.a})
              </span>
              <span>
                {albumB.title} ({results.b})
              </span>
            </div>
          </>
        ) : (
          <div className="matchup-alone">{ALONE_LINE}</div>
        )}
      </div>
    );
  }

  return (
    <div className="versus-matchup">
      <h2 className="versus-header">
        &#x2694;&#xFE0F; Album vs Album &mdash; pick your favorite
      </h2>
      {error && (
        <p className="submit-error" role="alert">
          {error}
        </p>
      )}
      <div className="versus-cards">
        {renderCard(
          albumA,
          "A",
          <button
            className="versus-btn"
            onClick={() => submit("A")}
            disabled={submitting}
            aria-label={`Pick ${albumA.title}`}
          >
            Pick this one
          </button>,
        )}
        <span className="versus-vs">VS</span>
        {renderCard(
          albumB,
          "B",
          <button
            className="versus-btn"
            onClick={() => submit("B")}
            disabled={submitting}
            aria-label={`Pick ${albumB.title}`}
          >
            Pick this one
          </button>,
        )}
      </div>
    </div>
  );
});

/* ─── Blind Taste Test ─── */
const BlindTasteTest = memo(function BlindTasteTest() {
  const todayKey = getTodayKey();
  const { albumA, albumB } = useDailyPicks().taste;
  const [myPick, setMyPick] = useState(null);
  const [results, setResults] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [justRevealed, setJustRevealed] = useState(false);
  const [error, setError] = useState(null);
  const [resultRef, focusResult] = useResultFocus();

  const [listenedA, setListenedA] = useState(false);
  const [listenedB, setListenedB] = useState(false);
  const [playingA, setPlayingA] = useState(false);
  const [playingB, setPlayingB] = useState(false);
  /* Asked to play, not yet heard. "Playing" and the one-minute timer used to
     start the instant playVideo() was called — but a phone blocks sound that
     no tap started, and the first tap here only builds the players, so the
     clip was asked for from onReady, outside any tap. The button then said
     "Playing…" over silence, stayed disabled so the visitor could not tap
     again, and credited the clip as heard a minute later. Now only YouTube
     reporting PLAYING shows "Playing" and starts the minute; until then the
     button stays pressable, and a second tap is a real gesture that plays. */
  const [startingA, setStartingA] = useState(false);
  const [startingB, setStartingB] = useState(false);
  const playerARef = useRef(null);
  const playerBRef = useRef(null);
  const timerARef = useRef(null);
  const timerBRef = useRef(null);
  const [readyA, setReadyA] = useState(false);
  const [readyB, setReadyB] = useState(false);
  /* Either clip refused by the embedded player. There was no onError here, so
     a dead id left its button on "Loading audio..." for good — and voting
     needs both clips heard, so the whole test could not be finished. Measured
     on 2026-09-24: 13 of 135 stored ids were dead, which put a dead clip in the
     pair on 59 of 365 days of 2026. The test does not swap in another pair:
     the room's votes are keyed to the day, and a visitor on a substitute pair
     would pour a different contest into the same tally. It says so instead. */
  const [clipFailed, setClipFailed] = useState(false);

  /* The two clips are not fetched until someone asks for one.

     Both players used to be built on mount, which put two full cross-origin
     YouTube embeds on the home page of every visitor — measured on a production
     build: iframes for both clip albums before any interaction, on a page that
     otherwise pulls 212KB. They are the heaviest thing here by a wide margin,
     they are invisible in our own byte counts because they are cross-origin,
     and on most days nobody plays either one.

     `armed` flips on the first Play click and the effect below builds the
     players then. `pendingSideRef` remembers which button was pressed so the
     clip starts by itself once its player reports ready — the click still means
     "play this", it just waits for the thing it is playing. */
  const [armed, setArmed] = useState(false);
  const pendingSideRef = useRef(null);

  const loadResults = () => {
    loadJson("/api/matchup?type=taste")
      .then(setResults)
      .catch(() => setResults(null));
  };

  useEffect(() => {
    const saved = localStorage.getItem(`aotd_taste_${todayKey}`);
    if (saved) {
      setMyPick(saved);
      setSubmitted(true);
      loadResults();
    }
  }, [todayKey]);

  /* The minute counts from real playback. A pause or stop from anywhere —
     the other clip starting, the phone locking, a call — clears it, so only a
     clip actually heard for a minute is credited. Buffering is not a stop. */
  const onClipState = (side, state) => {
    const YTState = window.YT?.PlayerState;
    if (!YTState || state === YTState.BUFFERING) return;
    const player = side === "A" ? playerARef.current : playerBRef.current;
    const timerRef = side === "A" ? timerARef : timerBRef;
    const setPlaying = side === "A" ? setPlayingA : setPlayingB;
    const setStarting = side === "A" ? setStartingA : setStartingB;
    const setListened = side === "A" ? setListenedA : setListenedB;

    if (state === YTState.PLAYING) {
      setStarting(false);
      setPlaying(true);
      if (!timerRef.current) {
        timerRef.current = setTimeout(() => {
          timerRef.current = null;
          setListened(true);
          try {
            player?.pauseVideo();
          } catch {}
        }, 60000);
      }
      return;
    }
    setPlaying(false);
    if (state === YTState.PAUSED || state === YTState.ENDED) setStarting(false);
    clearTimeout(timerRef.current);
    timerRef.current = null;
  };

  const startClip = (side) => {
    const player = side === "A" ? playerARef.current : playerBRef.current;
    const timerRef = side === "A" ? timerARef : timerBRef;
    const otherPlayer = side === "A" ? playerBRef.current : playerARef.current;
    const otherTimerRef = side === "A" ? timerBRef : timerARef;
    if (!player) return;
    pendingSideRef.current = null;

    // Pause other player. Its timer has to go too: pausing does not cancel it,
    // so it would still fire a minute later and mark that clip listened —
    // crediting a clip the visitor switched away from after a few seconds.
    if (otherPlayer?.pauseVideo) {
      try {
        otherPlayer.pauseVideo();
      } catch {}
    }
    clearTimeout(otherTimerRef.current);
    otherTimerRef.current = null;
    if (side === "A") {
      setPlayingB(false);
      setStartingB(false);
    } else {
      setPlayingA(false);
      setStartingA(false);
    }

    // Each play is a fresh minute from the top; onClipState starts it once
    // YouTube confirms the sound is actually playing.
    clearTimeout(timerRef.current);
    timerRef.current = null;
    if (side === "A") setStartingA(true);
    else setStartingB(true);
    player.seekTo(0, true);
    player.playVideo();
  };

  // Load YouTube IFrame API + two players — only once a clip has been asked for
  useEffect(() => {
    if (submitted || !armed) return;
    let cancelled = false;

    function initPlayers() {
      if (cancelled) return;
      if (!playerARef.current) {
        playerARef.current = new window.YT.Player("taste-player-a", {
          height: "0",
          width: "0",
          videoId: albumA.youtubeId,
          // playsinline: iOS otherwise hands a video to its fullscreen player
          playerVars: {
            autoplay: 0,
            controls: 0,
            disablekb: 1,
            fs: 0,
            playsinline: 1,
          },
          events: {
            onReady: () => {
              if (cancelled) return;
              setReadyA(true);
              if (pendingSideRef.current === "A") startClip("A");
            },
            onStateChange: (event) => {
              if (!cancelled) onClipState("A", event.data);
            },
            onError: () => {
              if (cancelled) return;
              pendingSideRef.current = null;
              // A clip already playing is removed with the players; its
              // one-minute "heard" timer should not outlive it
              clearTimeout(timerARef.current);
              clearTimeout(timerBRef.current);
              setClipFailed(true);
            },
          },
        });
      }
      if (!playerBRef.current) {
        playerBRef.current = new window.YT.Player("taste-player-b", {
          height: "0",
          width: "0",
          videoId: albumB.youtubeId,
          // playsinline: iOS otherwise hands a video to its fullscreen player
          playerVars: {
            autoplay: 0,
            controls: 0,
            disablekb: 1,
            fs: 0,
            playsinline: 1,
          },
          events: {
            onReady: () => {
              if (cancelled) return;
              setReadyB(true);
              if (pendingSideRef.current === "B") startClip("B");
            },
            onStateChange: (event) => {
              if (!cancelled) onClipState("B", event.data);
            },
            onError: () => {
              if (cancelled) return;
              pendingSideRef.current = null;
              // A clip already playing is removed with the players; its
              // one-minute "heard" timer should not outlive it
              clearTimeout(timerARef.current);
              clearTimeout(timerBRef.current);
              setClipFailed(true);
            },
          },
        });
      }
    }

    if (window.YT && window.YT.Player) {
      initPlayers();
    } else {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (prev) prev();
        initPlayers();
      };
      if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
        const tag = document.createElement("script");
        tag.src = "https://www.youtube.com/iframe_api";
        document.head.appendChild(tag);
      }
    }

    return () => {
      cancelled = true;
      // Timer ids, not nodes: the one live at teardown is the one to clear
      [timerARef, timerBRef].forEach((ref) => clearTimeout(ref.current));
      [playerARef, playerBRef].forEach((ref) => {
        if (ref.current?.destroy) {
          try {
            ref.current.destroy();
          } catch {}
        }
        ref.current = null;
      });
    };
  }, [armed, submitted, albumA.youtubeId, albumB.youtubeId]);

  /* First click builds the players and remembers what to do when they arrive;
     every later click plays immediately. */
  const playClip = (side) => {
    pendingSideRef.current = side;
    if (!armed) {
      setArmed(true);
      return;
    }
    startClip(side);
  };

  const submit = async (pick) => {
    if (submitting) return;
    // Voted in another tab since this one loaded? Show that vote instead of
    // casting a second one (lib/stored-vote.js).
    const alreadyPicked = readStoredVote(`aotd_taste_${todayKey}`);
    if (alreadyPicked) {
      setMyPick(alreadyPicked);
      focusResult();
      setSubmitted(true);
      loadResults();
      return;
    }
    setMyPick(pick);
    setSubmitting(true);
    setError(null);
    // Stop any playback
    [playerARef, playerBRef].forEach((ref) => {
      if (ref.current?.pauseVideo) {
        try {
          ref.current.pauseVideo();
        } catch {}
      }
    });
    try {
      const data = await postJson("/api/matchup", { type: "taste", pick });
      localStorage.setItem(`aotd_taste_${todayKey}`, pick);
      window.dispatchEvent(new Event("aotd-activity"));
      fireConfetti({ particleCount: 40, spread: 50 });
      setResults(data);
      setSubmitted(true);
      setJustRevealed(true);
      focusResult();
    } catch (err) {
      setError(err.message || "Something went wrong.");
      setMyPick(null);
      setSubmitting(false);
    }
  };

  if (submitted && !results) {
    return (
      <div className="taste-test">
        <ResultsPending
          label={`You picked Clip ${myPick} — fetching the room's split...`}
          onRetry={loadResults}
        />
      </div>
    );
  }

  if (submitted && results) {
    const aPct =
      results.total > 0 ? Math.round((results.a / results.total) * 100) : 50;
    const bPct = 100 - aPct;
    return (
      <div
        className={`taste-test${justRevealed ? " animate-reveal" : ""}`}
        role="status"
        aria-live="polite"
      >
        <div className="taste-header" ref={resultRef} tabIndex={-1}>
          &#x1F3A7; The reveal &mdash; you picked{" "}
          <strong>
            {myPick === "A" ? "Clip A" : "Clip B"} (
            {myPick === "A" ? albumA.title : albumB.title})
          </strong>
        </div>
        <div className="taste-reveal">
          <div
            className={`taste-reveal-card${myPick === "A" ? " selected" : ""}`}
          >
            <img
              src={albumA.image}
              alt={`${albumA.title} by ${albumA.artist}`}
              className="versus-cover"
              loading="lazy"
            />
            <div className="versus-info">
              <strong>{albumA.title}</strong>
              <br />
              {albumA.artist}
            </div>
          </div>
          <div
            className={`taste-reveal-card${myPick === "B" ? " selected" : ""}`}
          >
            <img
              src={albumB.image}
              alt={`${albumB.title} by ${albumB.artist}`}
              className="versus-cover"
              loading="lazy"
            />
            <div className="versus-info">
              <strong>{albumB.title}</strong>
              <br />
              {albumB.artist}
            </div>
          </div>
        </div>
        {results.total > 1 ? (
          <>
            <div className="matchup-bar-wrap">
              <div
                className={`matchup-bar-a${justRevealed ? " animate-bar" : ""}`}
                style={{ width: `${aPct}%` }}
              >
                {aPct > 15 && `${aPct}%`}
              </div>
              <div
                className={`matchup-bar-b${justRevealed ? " animate-bar" : ""}`}
                style={{ width: `${bPct}%` }}
              >
                {bPct > 15 && `${bPct}%`}
              </div>
            </div>
            <div className="matchup-labels">
              <span>Clip A ({results.a})</span>
              <span>Clip B ({results.b})</span>
            </div>
          </>
        ) : (
          <div className="matchup-alone">{ALONE_LINE}</div>
        )}
      </div>
    );
  }

  const canPick = listenedA && listenedB;

  if (clipFailed) {
    return (
      <div className="taste-test">
        <h2 className="taste-header">
          &#x1F3A7; Blind Taste Test &mdash; listen, then pick
        </h2>
        <ActivityStatusNote>
          One of today&apos;s clips won&apos;t play in the embedded player, and
          a blind test with one side silent isn&apos;t a test. It sits this one
          out &mdash; back tomorrow with a new pair.
        </ActivityStatusNote>
      </div>
    );
  }

  return (
    <div className="taste-test">
      <h2 className="taste-header">
        &#x1F3A7; Blind Taste Test &mdash; listen, then pick
      </h2>
      <p className="taste-desc">
        Two 1-minute mystery clips. Listen to both, then pick your favorite. No
        peeking!
      </p>
      {error && (
        <p className="submit-error" role="alert">
          {error}
        </p>
      )}
      {/* Inert: YouTube titles each iframe with its video's name, which told a
          screen reader what both clips were */}
      <div inert style={{ position: "absolute", left: -9999 }}>
        <div id="taste-player-a" />
        <div id="taste-player-b" />
      </div>
      <div className="taste-players">
        <div className="taste-player">
          <button
            className={`taste-play-btn${playingA ? " playing" : ""}`}
            onClick={() => playClip("A")}
            disabled={playingA || (armed && !readyA)}
          >
            {playingA
              ? "\u23F8 Playing..."
              : armed && !readyA
                ? "Loading audio..."
                : startingA
                  ? "Starting... tap if silent"
                  : "\u25B6 Play Clip A"}
          </button>
          {listenedA && <span className="taste-heard">✓ heard</span>}
        </div>
        <div className="taste-player">
          <button
            className={`taste-play-btn${playingB ? " playing" : ""}`}
            onClick={() => playClip("B")}
            disabled={playingB || (armed && !readyB)}
          >
            {playingB
              ? "\u23F8 Playing..."
              : armed && !readyB
                ? "Loading audio..."
                : startingB
                  ? "Starting... tap if silent"
                  : "\u25B6 Play Clip B"}
          </button>
          {listenedB && <span className="taste-heard">✓ heard</span>}
        </div>
      </div>
      {!canPick && (
        <p className="taste-hint">Listen to both clips to unlock voting</p>
      )}
      <div className="taste-pick-btns">
        <button
          className="versus-btn"
          onClick={() => submit("A")}
          disabled={!canPick || submitting}
        >
          &#x1F44D; Clip A
        </button>
        <button
          className="versus-btn"
          onClick={() => submit("B")}
          disabled={!canPick || submitting}
        >
          &#x1F44D; Clip B
        </button>
      </div>
    </div>
  );
});

/* ─── Vibe Check ─── */

/* A stored Vibe Check record, or null. roomHasOthers subtracts
   selected.length from the row count, so a bad restore doesn't just lose your
   picks — it makes a lone voter look like a crowd. Only trust a well-formed
   1-3 entry list of real vibe labels. Shared by the restore on load and the
   re-check at submit. */
function parseVibeRecord(saved) {
  if (!saved) return null;
  try {
    const parsed = JSON.parse(saved);
    const labels = VIBES.map((v) => v.label);
    if (
      Array.isArray(parsed) &&
      parsed.length >= 1 &&
      parsed.length <= 3 &&
      new Set(parsed).size === parsed.length &&
      parsed.every((v) => labels.includes(v))
    ) {
      return parsed;
    }
  } catch {
    // Unparseable: treated as no record
  }
  return null;
}

function VibeCheck({ albumKey }) {
  const [selected, setSelected] = useState([]);
  const [submitted, setSubmitted] = useState(false);
  const [results, setResults] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [justSubmitted, setJustSubmitted] = useState(false);
  const [justToggledVibe, setJustToggledVibe] = useState(null);
  const [atLimit, setAtLimit] = useState(false);
  const [error, setError] = useState(null);
  const [resultRef, focusResult] = useResultFocus();

  const loadResults = () => {
    loadJson("/api/vibe")
      .then(setResults)
      .catch(() => setResults(null));
  };

  useEffect(() => {
    /* One try around the whole restore. It used to guard only the JSON parse,
       so three bare localStorage calls sat outside it — and a browser that
       blocks site data throws on access, not on parse, which would have taken
       the whole page to the error boundary before Vibe Check ever rendered.
       The draft hook these keys were added alongside wraps every access; this
       path did not, and the inconsistency was the bug. */
    let saved = null;
    try {
      saved = localStorage.getItem(`aotd_vibed_${albumKey}`);
    } catch {
      return; // No storage: an unvoted Vibe Check is the correct render
    }
    if (saved) {
      const restored = parseVibeRecord(saved);
      if (restored) {
        setSelected(restored);
        setSubmitted(true);
        loadResults();
        // A submitted record supersedes any draft of the same day
        try {
          localStorage.removeItem(`aotd_draft_vibes_${albumKey}`);
        } catch {
          // Readable but not writable; the draft is superseded either way
        }
        return;
      }
      // Unreadable participation record — start clean rather than report a
      // room we can't actually measure.
      try {
        localStorage.removeItem(`aotd_vibed_${albumKey}`);
      } catch {
        // As above
      }
    }

    /* Picks made but not yet submitted. ForumPage unmounts on every tab
       change now, so two chosen vibes used to vanish the moment someone
       followed the Soundtrack Corner row sitting directly below them — and
       Vibe Check is the worst case for that, because it asks for up to three
       picks and then a separate Submit. Validated on the way in exactly like
       the submitted record above: a draft is still untrusted input. */
    try {
      const draft = JSON.parse(
        localStorage.getItem(`aotd_draft_vibes_${albumKey}`) || "null",
      );
      const labels = VIBES.map((v) => v.label);
      if (Array.isArray(draft)) {
        const clean = [...new Set(draft)]
          .filter((v) => labels.includes(v))
          .slice(0, 3);
        if (clean.length) setSelected(clean);
      }
    } catch {
      // Private mode or a mangled entry — an empty selection is fine
    }
  }, [albumKey]);

  const toggle = (label) => {
    if (submitted) return;
    const isAdding = !selected.includes(label);
    if (isAdding && selected.length >= 3) {
      setAtLimit(true);
      setTimeout(() => setAtLimit(false), 600);
      return;
    }
    setSelected((prev) => {
      const next = prev.includes(label)
        ? prev.filter((v) => v !== label)
        : [...prev, label];
      try {
        if (next.length) {
          localStorage.setItem(
            `aotd_draft_vibes_${albumKey}`,
            JSON.stringify(next),
          );
        } else {
          localStorage.removeItem(`aotd_draft_vibes_${albumKey}`);
        }
      } catch {
        // The draft is a convenience; never let storage break the activity
      }
      return next;
    });
    if (isAdding) {
      setJustToggledVibe(label);
      setTimeout(() => setJustToggledVibe(null), 300);
    }
  };

  const submit = async () => {
    if (selected.length === 0 || submitting) return;
    // Voted in another tab since this one loaded? Show that vote instead of
    // casting a second one (lib/stored-vote.js).
    const alreadyVibed = parseVibeRecord(
      readStoredVote(`aotd_vibed_${albumKey}`),
    );
    if (alreadyVibed) {
      setSelected(alreadyVibed);
      focusResult();
      setSubmitted(true);
      loadResults();
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const data = await postJson("/api/vibe", { vibes: selected });
      localStorage.setItem(`aotd_vibed_${albumKey}`, JSON.stringify(selected));
      // The real record exists now; the draft would only shadow it
      localStorage.removeItem(`aotd_draft_vibes_${albumKey}`);
      window.dispatchEvent(new Event("aotd-activity"));
      setResults(data);
      setSubmitted(true);
      setJustSubmitted(true);
      focusResult();
    } catch (err) {
      setError(err.message || "Something went wrong. Try again.");
    }
    setSubmitting(false);
  };

  const maxCount = results
    ? Math.max(...Object.values(results.distribution), 1)
    : 1;

  // Compute top vibe narrative
  const topVibe = useMemo(
    () =>
      submitted && results?.distribution
        ? Object.entries(results.distribution).sort((a, b) => b[1] - a[1])[0]
        : null,
    [submitted, results],
  );
  const topVibePct =
    topVibe && results?.total > 0
      ? Math.round((topVibe[1] / results.total) * 100)
      : 0;
  const topVibeData = topVibe
    ? VIBES.find((v) => v.label === topVibe[0])
    : null;
  // The vibes table stores one row per mood, not per person, so total can't be
  // read as a headcount. Your own submission accounts for exactly
  // selected.length of those rows — anything beyond it means someone else
  // weighed in. Below that, percentages would just be your picks restated.
  const roomHasOthers = !!results && results.total > selected.length;

  // Voted, community numbers still loading (or a load failed) — offer retry
  // instead of a misleading all-zero results view (matches the siblings)
  if (submitted && !results) {
    return (
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <i className="hn hn-headphones" aria-hidden="true" /> VIBE CHECK —
            RESULTS
          </h2>
        </div>
        <div className="panel-body">
          <ResultsPending
            label="Your vibes are in — fetching the room..."
            onRetry={loadResults}
          />
        </div>
      </div>
    );
  }

  return (
    <div className={`panel${justSubmitted ? " animate-reveal" : ""}`}>
      <div className="panel-header">
        <h2
          className="panel-title"
          ref={submitted ? resultRef : undefined}
          tabIndex={submitted ? -1 : undefined}
        >
          <i className="hn hn-headphones" aria-hidden="true" />{" "}
          {submitted ? "VIBE CHECK — RESULTS" : "VIBE CHECK"}
        </h2>
        {submitted && results && (
          <span className="panel-header-note">{results.total} vibes cast</span>
        )}
      </div>
      <div
        className="panel-body"
        role={submitted ? "status" : undefined}
        aria-live={submitted ? "polite" : undefined}
      >
        {!submitted && (
          <p className="activity-prompt">
            Pick up to 3 moods that actually fit the record.
          </p>
        )}
        {submitted && topVibeData && roomHasOthers && (
          <div className="vibe-narrative">
            <img
              src={withBase(topVibeData.icon)}
              alt=""
              className="vibe-narrative-icon"
              aria-hidden="true"
            />
            <span>
              Top Vibe: <strong>{topVibeData.label}</strong> — {topVibePct}% of
              today&apos;s vibes
            </span>
          </div>
        )}
        {/* "You and 100% felt Dreamy" is just you, restated. Needs a room.
            The percentage is a share of vibes cast, NOT of people: the vibes
            table stores one row per mood and everyone picks up to three, so a
            mood chosen unanimously reads as ~33%. The copy says what the number
            actually measures rather than implying a headcount we can't take. */}
        {submitted && results?.distribution && roomHasOthers && (
          <div className="vibe-agreement">
            {selected.map((s) => {
              const count = results.distribution[s] || 0;
              const pct = Math.round((count / results.total) * 100);
              const v = VIBES.find((vb) => vb.label === s);
              return (
                <span key={s} className="vibe-agree-item">
                  {v?.emoji} {s} — <strong>{pct}%</strong>
                  {" of today's vibes"}
                </span>
              );
            })}
          </div>
        )}
        {submitted && results && !roomHasOthers && (
          <div className="vibe-agreement">
            <span className="vibe-agree-item">
              {STATIC_COPY
                ? "Called it. Your moods add up on the Stats tab."
                : "You're first to call it today."}
            </span>
          </div>
        )}
        <div className="vibe-grid">
          {VIBES.map((v, idx) => {
            const count = results?.distribution?.[v.label] || 0;
            const pct =
              maxCount > 0 && submitted ? (count / maxCount) * 100 : 0;
            return (
              <button
                key={v.label}
                className={`vibe-btn${selected.includes(v.label) ? " selected" : ""}${submitted ? " locked" : ""}${justToggledVibe === v.label ? " just-selected" : ""}${!submitted && selected.length >= 3 && !selected.includes(v.label) ? " capped" : ""}`}
                style={{
                  backgroundColor: selected.includes(v.label)
                    ? v.color
                    : `${v.color}40`,
                }}
                onClick={() => toggle(v.label)}
                disabled={submitted}
                aria-label={`${v.label}${selected.includes(v.label) ? ", selected" : ""}`}
                aria-pressed={selected.includes(v.label)}
              >
                <img
                  src={withBase(v.icon)}
                  alt=""
                  className="vibe-pixel-icon"
                  aria-hidden="true"
                  draggable={false}
                />
                <span className="vibe-label">{v.label}</span>
                {selected.includes(v.label) && !submitted && (
                  <span className="vibe-check" aria-hidden="true">
                    ✓
                  </span>
                )}
                {submitted && (
                  <div className="vibe-bar-wrap">
                    <div
                      className={`vibe-bar${justSubmitted ? " animate-slide" : ""}`}
                      style={{
                        width: `${pct}%`,
                        animationDelay: justSubmitted
                          ? `${idx * 50}ms`
                          : undefined,
                      }}
                    />
                    <span className="vibe-count">{count}</span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
        {error && (
          <p className="submit-error" role="alert">
            {error}
          </p>
        )}
        {!submitted && (
          <div className="activity-footer">
            <span className={`activity-hint${atLimit ? " at-limit" : ""}`}>
              {atLimit
                ? "Max 3 vibes! Deselect one first."
                : selected.length === 0
                  ? "Pick at least 1 vibe"
                  : `${selected.length}/3 selected`}
            </span>
            <button
              className="btn-submit"
              onClick={submit}
              disabled={selected.length === 0 || submitting}
            >
              {submitting ? "⏳ Vibing..." : "🎭 Submit Vibes"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* A day-scoped draft of an answer nobody has submitted yet.

   Every tab is a route now, so ForumPage unmounts whenever someone follows the
   nav or one of the teaser rows — and a half-typed guess went with it.
   Submitted work always survived, because it is written to localStorage on
   submit; unsubmitted work was component state only, and the home page
   actively invites you to leave mid-activity. Reproduced by typing a guess,
   opening the Archive, and coming back to an empty box.

   Restored once on mount, written on every keystroke, and removed the moment
   the answer is submitted or the game ends. A draft is a convenience, so every
   access is wrapped: Safari private mode throws on localStorage. */
function useDraft(key, value, setValue, active) {
  const restored = useRef(false);

  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    if (!active) return;
    try {
      const saved = localStorage.getItem(key);
      // Only trust a draft of the shape this caller actually holds — a
      // hand-edited entry should be ignored, never fed into state.
      if (typeof saved === "string" && typeof value === "string") {
        setValue(saved);
      }
    } catch {
      // Private mode, or a cleared profile — an empty box is a fine answer
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (!restored.current) return;
    try {
      if (active && value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
    } catch {
      // As above: never let a storage failure break the activity itself
    }
  }, [key, value, active]);
}

/* ─── Guess the Album ─── */
function GuessGame() {
  const todayKey = getTodayKey();
  const { puzzle: puzzleAlbum } = useDailyPicks();
  const clues = useMemo(() => getPuzzleClues(puzzleAlbum), [puzzleAlbum]);

  const [cluesRevealed, setCluesRevealed] = useState(2);
  const [guesses, setGuesses] = useState([]);
  const [currentGuess, setCurrentGuess] = useState("");
  const [nudge, turnAway] = useGuessNudge(currentGuess);
  const [gameOver, setGameOver] = useState(false);
  useDraft(
    `aotd_draft_guess_${todayKey}`,
    currentGuess,
    setCurrentGuess,
    !gameOver,
  );
  const [solved, setSolved] = useState(false);
  const [resultRef, focusResult] = useResultFocus();
  const [stats, setStats] = useState(null);
  const [shaking, setShaking] = useState(false);
  const [justRevealedClue, setJustRevealedClue] = useState(-1);
  const inputRef = useRef(null);

  useEffect(() => {
    const state = readSavedRound(
      localStorage.getItem(`aotd_guess_${todayKey}`),
    );
    if (state) {
      setGuesses(state.guesses);
      setCluesRevealed(Math.min(state.guesses.length + 2, 6));
      setGameOver(state.gameOver);
      setSolved(state.solved);
    }
    loadJson("/api/guess")
      .then((d) => setStats(d.stats))
      .catch(() => {});
  }, [todayKey]);

  const saveState = (newGuesses, isGameOver, isSolved) => {
    localStorage.setItem(
      `aotd_guess_${todayKey}`,
      JSON.stringify({
        guesses: newGuesses,
        gameOver: isGameOver,
        solved: isSolved,
      }),
    );
    if (isGameOver) window.dispatchEvent(new Event("aotd-activity"));
  };

  const postResult = (attempts, isSolved) =>
    postJson("/api/guess", { attempts, solved: isSolved })
      .then((d) => setStats(d.stats))
      .catch(() => {});

  const submitGuess = async () => {
    if (!currentGuess.trim() || gameOver) return;
    const { title: guess, problem } = checkAlbumGuess(currentGuess, guesses);
    if (problem) {
      turnAway(problem);
      inputRef.current?.focus();
      return;
    }

    const newGuesses = [...guesses, guess];
    setGuesses(newGuesses);
    setCurrentGuess("");

    const isCorrect = guess.toLowerCase() === puzzleAlbum.title.toLowerCase();

    if (isCorrect) {
      setSolved(true);
      setGameOver(true);
      focusResult();
      saveState(newGuesses, true, true);
      postResult(newGuesses.length, true);
      fireConfetti({ particleCount: 120, spread: 90, startVelocity: 30 });
    } else if (newGuesses.length >= 6) {
      setGameOver(true);
      focusResult();
      saveState(newGuesses, true, false);
      postResult(6, false);
      setShaking(true);
      setTimeout(() => setShaking(false), SHAKE_MS);
    } else {
      const nextClue = Math.min(newGuesses.length + 2, 6);
      setCluesRevealed(nextClue);
      setJustRevealedClue(nextClue - 1);
      setTimeout(() => setJustRevealedClue(-1), 400);
      saveState(newGuesses, false, false);
      setShaking(true);
      setTimeout(() => setShaking(false), SHAKE_MS);
      inputRef.current?.focus();
    }
  };

  const isCorrectGuess = (g) =>
    g.toLowerCase() === puzzleAlbum.title.toLowerCase();

  return (
    <div className="panel">
      <div className="panel-header">
        <h2 className="panel-title">
          <i className="hn hn-question" aria-hidden="true" /> GUESS THE ALBUM —
          DAILY PUZZLE
        </h2>
        <span className="panel-header-note">
          {gameOver
            ? solved
              ? `Solved in ${guesses.length}/6`
              : "Better luck tomorrow"
            : `Guess ${guesses.length + 1}/6`}
        </span>
      </div>
      <div className="panel-body">
        {!gameOver && guesses.length === 0 && (
          <p
            className="activity-prompt"
            style={{ margin: "0 0 8px", fontSize: "11px" }}
          >
            Start broad, then tighten up. Every miss turns over another clue.
          </p>
        )}
        {/* Clues */}
        <div className="clues-grid">
          {clues.map((clue, i) => (
            <div
              key={i}
              className={`clue ${i < cluesRevealed ? "revealed" : "hidden"}${i === justRevealedClue ? " just-revealed" : ""}`}
            >
              <span className="clue-label">{clue.label}:</span>
              <span className="clue-value">
                {i < cluesRevealed ? clue.value : "???"}
              </span>
            </div>
          ))}
        </div>

        {/* Guess history */}
        {guesses.length > 0 && (
          <GuessHistory guesses={guesses} checkFn={isCorrectGuess} />
        )}

        {/* Input */}
        {!gameOver && (
          <AlbumAutocomplete
            guesses={guesses}
            currentGuess={currentGuess}
            onGuessChange={setCurrentGuess}
            onSubmit={submitGuess}
            shaking={shaking}
            inputRef={inputRef}
            nudge={nudge}
          />
        )}

        {/* Game over */}
        {gameOver && (
          <div
            ref={resultRef}
            tabIndex={-1}
            className={`guess-result ${solved ? "solved" : "failed"}`}
            role="status"
            aria-live="polite"
          >
            {solved ? (
              <span>
                🎉 You got it in <strong>{guesses.length}/6</strong>!
              </span>
            ) : (
              <span>
                The answer was: <strong>{puzzleAlbum.title}</strong> by{" "}
                {puzzleAlbum.artist}
              </span>
            )}

            {/* Listen link on failure */}
            {!solved && (
              <a
                href={getListenUrl(puzzleAlbum)}
                target="_blank"
                rel="noopener noreferrer"
                className="listen-btn guess-listen-btn"
              >
                ▶ Listen on YouTube
              </a>
            )}

            <GuessCommunity stats={stats} />

            {/* Attempt distribution chart */}
            {stats && stats.totalPlayers > 1 && stats.attemptDist && (
              <div className="attempt-chart">
                <div className="attempt-chart-title">Solve Distribution</div>
                {[1, 2, 3, 4, 5, 6].map((n) => {
                  const count = stats.attemptDist[n] || 0;
                  const maxCount = Math.max(
                    ...Object.values(stats.attemptDist),
                    1,
                  );
                  const pct = maxCount > 0 ? (count / maxCount) * 100 : 0;
                  const isYou = solved && guesses.length === n;
                  return (
                    <div key={n} className="attempt-row">
                      <span className="attempt-num">{n}</span>
                      <div className="attempt-bar-wrap">
                        <div
                          className={`attempt-bar${isYou ? " yours" : ""}`}
                          style={{
                            transform: `scaleX(${Math.max(pct, count > 0 ? 5 : 0) / 100})`,
                          }}
                        />
                      </div>
                      <span className="attempt-count">{count}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Cover Art Challenge ─── */
const BLUR_LEVELS = [2, 1.5, 1, 0.5, 0];

function CoverChallenge({ fallbackNote = null }) {
  const todayKey = getTodayKey();
  const { cover: puzzleAlbum } = useDailyPicks();

  const [guesses, setGuesses] = useState([]);
  const [currentGuess, setCurrentGuess] = useState("");
  const [nudge, turnAway] = useGuessNudge(currentGuess);
  const [gameOver, setGameOver] = useState(false);
  useDraft(
    `aotd_draft_cover_${todayKey}`,
    currentGuess,
    setCurrentGuess,
    !gameOver,
  );
  const [solved, setSolved] = useState(false);
  const [resultRef, focusResult] = useResultFocus();
  const [stats, setStats] = useState(null);
  const [shaking, setShaking] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    const state = readSavedRound(
      localStorage.getItem(`aotd_cover_${todayKey}`),
    );
    if (state) {
      setGuesses(state.guesses);
      setGameOver(state.gameOver);
      setSolved(state.solved);
    }
    loadJson(`/api/guess?type=cover`)
      .then((d) => setStats(d.stats))
      .catch(() => {});
  }, [todayKey]);

  const saveState = (newGuesses, isGameOver, isSolved) => {
    localStorage.setItem(
      `aotd_cover_${todayKey}`,
      JSON.stringify({
        guesses: newGuesses,
        gameOver: isGameOver,
        solved: isSolved,
      }),
    );
    if (isGameOver) window.dispatchEvent(new Event("aotd-activity"));
  };

  const postResult = (attempts, isSolved) =>
    postJson("/api/guess", { attempts, solved: isSolved, type: "cover" })
      .then((d) => setStats(d.stats))
      .catch(() => {});

  const submitGuess = () => {
    if (!currentGuess.trim() || gameOver) return;
    const { title: guess, problem } = checkAlbumGuess(currentGuess, guesses);
    if (problem) {
      turnAway(problem);
      inputRef.current?.focus();
      return;
    }

    const newGuesses = [...guesses, guess];
    setGuesses(newGuesses);
    setCurrentGuess("");

    const isCorrect = guess.toLowerCase() === puzzleAlbum.title.toLowerCase();

    if (isCorrect) {
      setSolved(true);
      setGameOver(true);
      focusResult();
      saveState(newGuesses, true, true);
      postResult(newGuesses.length, true);
      fireConfetti({ particleCount: 120, spread: 90, startVelocity: 30 });
    } else if (newGuesses.length >= 5) {
      setGameOver(true);
      focusResult();
      saveState(newGuesses, true, false);
      postResult(5, false);
      setShaking(true);
      setTimeout(() => setShaking(false), SHAKE_MS);
    } else {
      saveState(newGuesses, false, false);
      setShaking(true);
      setTimeout(() => setShaking(false), SHAKE_MS);
      inputRef.current?.focus();
    }
  };

  const blurLevel = gameOver
    ? 0
    : BLUR_LEVELS[Math.min(guesses.length, BLUR_LEVELS.length - 1)];

  const isCorrectGuess = (g) =>
    g.toLowerCase() === puzzleAlbum.title.toLowerCase();

  return (
    <div className="panel">
      <div className="panel-header">
        <h2 className="panel-title">
          <i className="hn hn-star" aria-hidden="true" /> COVER ART CHALLENGE
        </h2>
        <span className="panel-header-note">
          {gameOver
            ? solved
              ? `Solved in ${guesses.length}/5`
              : "Better luck tomorrow"
            : `Guess ${guesses.length + 1}/5`}
        </span>
      </div>
      <div className="panel-body">
        {fallbackNote ? (
          <ActivityStatusNote>{fallbackNote}</ActivityStatusNote>
        ) : null}
        <p className="activity-prompt" style={{ textAlign: "center" }}>
          Can you identify the album from its blurred cover art? Each wrong
          guess clears the blur a little more.
        </p>

        {/* Blurred cover */}
        <div className="cover-challenge-img-wrap">
          <img
            src={puzzleAlbum.image}
            alt={
              gameOver ? `${puzzleAlbum.title} cover` : "Mystery album cover"
            }
            className="cover-challenge-img"
            style={{
              filter: `blur(${blurLevel}px)`,
              transition: "filter 0.6s ease",
            }}
            draggable={false}
          />
          {!gameOver && (
            <div className="cover-challenge-overlay">
              <span className="cover-challenge-q">?</span>
            </div>
          )}
        </div>

        {/* Guess history */}
        {guesses.length > 0 && (
          <GuessHistory guesses={guesses} checkFn={isCorrectGuess} />
        )}

        {/* Input */}
        {!gameOver && (
          <AlbumAutocomplete
            guesses={guesses}
            currentGuess={currentGuess}
            onGuessChange={setCurrentGuess}
            onSubmit={submitGuess}
            shaking={shaking}
            inputRef={inputRef}
            nudge={nudge}
          />
        )}

        {/* Game over */}
        {gameOver && (
          <div
            ref={resultRef}
            tabIndex={-1}
            className={`guess-result ${solved ? "solved" : "failed"}`}
            role="status"
            aria-live="polite"
          >
            {solved ? (
              <span>
                🎉 You got it in <strong>{guesses.length}/5</strong>!
              </span>
            ) : (
              <span>
                The answer was: <strong>{puzzleAlbum.title}</strong> by{" "}
                {puzzleAlbum.artist}
              </span>
            )}
            {!solved && (
              <a
                href={getListenUrl(puzzleAlbum)}
                target="_blank"
                rel="noopener noreferrer"
                className="listen-btn guess-listen-btn"
              >
                ▶ Listen on YouTube
              </a>
            )}
            <GuessCommunity stats={stats} />
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Heardle / Audio Intro ─── */
const HEARDLE_CLIP_LENGTHS = [1, 2, 4, 8, 16, 30];

function HeardleGame() {
  const todayKey = getTodayKey();
  const { heardle: puzzleAlbum } = useDailyPicks();
  const hasYouTube = !!puzzleAlbum.youtubeId;
  /* A video id is not a playable video. An audit on 2026-09-24 found 13 of 135
     stored ids refused by the embedded player (error 150 — embedding blocked,
     usually a label claim on a full-album upload), and this game had no
     onError, so a dead id meant a clip that never played and a puzzle nobody
     could solve — 6 of 73 Heardle days in 2026. Ids keep dying after they are
     written, so this is a standing guard rather than a one-off cleanup: the
     game takes the same Cover Art fallback it already had for a missing id. */
  const [videoFailed, setVideoFailed] = useState(false);

  const [guesses, setGuesses] = useState([]);
  const [currentGuess, setCurrentGuess] = useState("");
  const [nudge, turnAway] = useGuessNudge(currentGuess);
  const [gameOver, setGameOver] = useState(false);
  useDraft(
    `aotd_draft_heardle_${todayKey}`,
    currentGuess,
    setCurrentGuess,
    !gameOver,
  );
  const [solved, setSolved] = useState(false);
  const [resultRef, focusResult] = useResultFocus();
  const [stats, setStats] = useState(null);
  const [shaking, setShaking] = useState(false);
  /* Asked to play, not yet heard — the same two states, for the same reason,
     as Blind Taste Test's. The timer used to start at the click, so the time
     YouTube takes to start came out of the clip: about 0.6s of the first "1s"
     one was heard, and none on a phone that blocked the first play. */
  const [starting, setStarting] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [playerReady, setPlayerReady] = useState(false);
  const inputRef = useRef(null);
  const playerRef = useRef(null);
  const timerRef = useRef(null);
  // Seconds asked for by the play button; 0 when it has asked for nothing
  const clipRef = useRef(0);

  useEffect(() => {
    const state = readSavedRound(
      localStorage.getItem(`aotd_heardle_${todayKey}`),
    );
    if (state) {
      setGuesses(state.guesses);
      setGameOver(state.gameOver);
      setSolved(state.solved);
    }
    loadJson(`/api/guess?type=heardle`)
      .then((d) => setStats(d.stats))
      .catch(() => {});
  }, [todayKey]);

  /* Every guess ends the clip. Leaving the timer pending let it fire after the
     next, longer clip had already started and pause it early; `playing` also
     stayed true until then, so the play button did nothing in the meantime. */
  const stopClip = () => {
    clearTimeout(timerRef.current);
    timerRef.current = null;
    clipRef.current = 0;
    try {
      playerRef.current?.pauseVideo?.();
    } catch {}
    setStarting(false);
    setPlaying(false);
  };

  const onClipState = useEffectEvent((state) => {
    const YTState = window.YT?.PlayerState;
    if (state === YTState?.PLAYING) {
      // Sound nobody asked for: a keyboard's play key, or a guess entered
      // while the clip was still starting. Not a free listen.
      if (!clipRef.current) return stopClip();
      setStarting(false);
      setPlaying(true);
      timerRef.current ??= setTimeout(stopClip, clipRef.current * 1000);
    } else if (
      timerRef.current &&
      (state === YTState?.PAUSED || state === YTState?.ENDED)
    ) {
      // Paused from outside the page mid-clip. Without a timer running it is
      // only the seek back to the start, and the clip is still on its way.
      stopClip();
    }
  });

  // Load YouTube IFrame API
  useEffect(() => {
    if (!hasYouTube) return;

    let cancelled = false;

    function initPlayer() {
      if (cancelled || playerRef.current) return;
      playerRef.current = new window.YT.Player("heardle-player", {
        height: "0",
        width: "0",
        videoId: puzzleAlbum.youtubeId,
        playerVars: {
          autoplay: 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          modestbranding: 1,
          // iOS otherwise hands the video to its fullscreen player, which
          // shows the answer
          playsinline: 1,
        },
        events: {
          onReady: () => !cancelled && setPlayerReady(true),
          onStateChange: (event) => !cancelled && onClipState(event.data),
          onError: () => !cancelled && setVideoFailed(true),
        },
      });
    }

    if (window.YT && window.YT.Player) {
      initPlayer();
    } else {
      // Chain the global callback — BlindTasteTest shares it on heardle days
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (prev) prev();
        initPlayer();
      };
      if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
        const tag = document.createElement("script");
        tag.src = "https://www.youtube.com/iframe_api";
        document.head.appendChild(tag);
      }
    }

    return () => {
      cancelled = true;
      clearTimeout(timerRef.current);
      if (playerRef.current?.destroy) {
        try {
          playerRef.current.destroy();
        } catch {}
      }
      playerRef.current = null;
    };
  }, [hasYouTube, puzzleAlbum.youtubeId]);

  const clipLength =
    HEARDLE_CLIP_LENGTHS[
      Math.min(guesses.length, HEARDLE_CLIP_LENGTHS.length - 1)
    ];

  // Asks; onClipState starts the clock once there is sound. Pressable again
  // until then, because on a phone a second tap may be what starts it.
  const playClip = () => {
    if (!playerRef.current || playing) return;
    clipRef.current = clipLength;
    setStarting(true);
    playerRef.current.seekTo(0, true);
    playerRef.current.playVideo();
  };

  const saveState = (newGuesses, isGameOver, isSolved) => {
    localStorage.setItem(
      `aotd_heardle_${todayKey}`,
      JSON.stringify({
        guesses: newGuesses,
        gameOver: isGameOver,
        solved: isSolved,
      }),
    );
    if (isGameOver) window.dispatchEvent(new Event("aotd-activity"));
  };

  const postResult = (attempts, isSolved) =>
    postJson("/api/guess", { attempts, solved: isSolved, type: "heardle" })
      .then((d) => setStats(d.stats))
      .catch(() => {});

  const submitGuess = () => {
    if (!currentGuess.trim() || gameOver) return;
    const { title: guess, problem } = checkAlbumGuess(currentGuess, guesses);
    if (problem) {
      turnAway(problem);
      inputRef.current?.focus();
      return;
    }

    const newGuesses = [...guesses, guess];
    setGuesses(newGuesses);
    setCurrentGuess("");

    const isCorrect = guess.toLowerCase() === puzzleAlbum.title.toLowerCase();

    if (isCorrect) {
      setSolved(true);
      setGameOver(true);
      focusResult();
      saveState(newGuesses, true, true);
      postResult(newGuesses.length, true);
      fireConfetti({ particleCount: 120, spread: 90, startVelocity: 30 });
      stopClip();
    } else if (newGuesses.length >= 6) {
      setGameOver(true);
      focusResult();
      saveState(newGuesses, true, false);
      postResult(6, false);
      setShaking(true);
      setTimeout(() => setShaking(false), SHAKE_MS);
      stopClip();
    } else {
      saveState(newGuesses, false, false);
      setShaking(true);
      setTimeout(() => setShaking(false), SHAKE_MS);
      stopClip();
      inputRef.current?.focus();
    }
  };

  // If no YouTube ID, make the fallback explicit instead of silently swapping modes
  if (!hasYouTube || videoFailed) {
    return (
      <CoverChallenge
        fallbackNote={
          videoFailed ? (
            <>
              <strong>Heardle switched formats.</strong> Today&apos;s clip
              won&apos;t play in the embedded player, so this slot rolls over to
              Cover Art Challenge rather than leave you guessing at silence.
            </>
          ) : (
            <>
              <strong>Heardle switched formats.</strong> Today&apos;s puzzle
              album does not have a stable YouTube source in the rotation yet,
              so this slot rolls over to Cover Art Challenge.
            </>
          )
        }
      />
    );
  }

  const isCorrectGuess = (g) =>
    g.toLowerCase() === puzzleAlbum.title.toLowerCase();

  return (
    <div className="panel">
      <div className="panel-header">
        <h2 className="panel-title">
          <i className="hn hn-sound-on" aria-hidden="true" /> HEARDLE — NAME
          THAT TUNE
        </h2>
        <span className="panel-header-note">
          {gameOver
            ? solved
              ? `Solved in ${guesses.length}/6`
              : "Better luck tomorrow"
            : `Guess ${guesses.length + 1}/6`}
        </span>
      </div>
      <div className="panel-body">
        <p className="activity-prompt" style={{ textAlign: "center" }}>
          The intro gets longer every round. Hold your nerve or let the{" "}
          {clipLength}s clip give you one more clue.
        </p>

        {/* Hidden YouTube player. Inert, because YouTube titles its iframe
            with the video's name: a screen reader read out the answer, and
            Tab stopped on it. */}
        <div
          inert
          style={{ position: "absolute", opacity: 0, pointerEvents: "none" }}
        >
          <div id="heardle-player" />
        </div>

        {/* Play button */}
        <div className="heardle-controls">
          <button
            className="btn-submit heardle-play-btn"
            onClick={playClip}
            disabled={!playerReady || playing || gameOver}
          >
            {playing
              ? `🔊 Playing ${clipLength}s...`
              : starting
                ? "Starting... tap if silent"
                : `▶ Play ${clipLength}s clip`}
          </button>
          <div className="heardle-timeline">
            {HEARDLE_CLIP_LENGTHS.map((len, i) => (
              <div
                key={len}
                className={`heardle-tick${i <= guesses.length ? " active" : ""}${i === guesses.length && !gameOver ? " current" : ""}`}
              >
                {len}s
              </div>
            ))}
          </div>
        </div>

        {/* Guess history */}
        {guesses.length > 0 && (
          <GuessHistory guesses={guesses} checkFn={isCorrectGuess} />
        )}

        {/* Input */}
        {!gameOver && (
          <AlbumAutocomplete
            guesses={guesses}
            currentGuess={currentGuess}
            onGuessChange={setCurrentGuess}
            onSubmit={submitGuess}
            shaking={shaking}
            inputRef={inputRef}
            nudge={nudge}
          />
        )}

        {/* Game over */}
        {gameOver && (
          <div
            ref={resultRef}
            tabIndex={-1}
            className={`guess-result ${solved ? "solved" : "failed"}`}
            role="status"
            aria-live="polite"
          >
            {solved ? (
              <span>
                🎉 You got it in <strong>{guesses.length}/6</strong>!
              </span>
            ) : (
              <span>
                The answer was: <strong>{puzzleAlbum.title}</strong> by{" "}
                {puzzleAlbum.artist}
              </span>
            )}
            {!solved && (
              <a
                href={getListenUrl(puzzleAlbum)}
                target="_blank"
                rel="noopener noreferrer"
                className="listen-btn guess-listen-btn"
              >
                ▶ Listen on YouTube
              </a>
            )}
            <GuessCommunity stats={stats} />
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Lyric Fill-in-the-Blank ─── */
function LyricGame() {
  const todayKey = getTodayKey();
  const { lyric: dailyLyricAlbum } = useDailyPicks();
  const [puzzleAlbum, setPuzzleAlbum] = useState(null);
  const [lyrics, setLyrics] = useState(null);
  const [loading, setLoading] = useState(true);

  const [guesses, setGuesses] = useState([]);
  const [currentGuess, setCurrentGuess] = useState("");
  const [nudge, turnAway] = useGuessNudge(currentGuess);
  const [gameOver, setGameOver] = useState(false);
  useDraft(
    `aotd_draft_lyric_${todayKey}`,
    currentGuess,
    setCurrentGuess,
    !gameOver,
  );
  const [solved, setSolved] = useState(false);
  const [resultRef, focusResult] = useResultFocus();
  const [stats, setStats] = useState(null);
  const [shaking, setShaking] = useState(false);
  const inputRef = useRef(null);

  // Load lyrics data
  useEffect(() => {
    import("@/lib/lyrics.json")
      .then((mod) => {
        const data = mod.default || mod;
        // Which album is the server's call (the recorded schedule); this
        // only loads its lines
        const lyricAlbum = dailyLyricAlbum;

        setPuzzleAlbum(lyricAlbum);
        setLyrics(
          lyricAlbum
            ? data[`${lyricAlbum.artist} - ${lyricAlbum.title}`] || null
            : null,
        );
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [dailyLyricAlbum]);

  useEffect(() => {
    const state = readSavedRound(
      localStorage.getItem(`aotd_lyric_${todayKey}`),
    );
    if (state) {
      setGuesses(state.guesses);
      setGameOver(state.gameOver);
      setSolved(state.solved);
    }
    loadJson(`/api/guess?type=lyric`)
      .then((d) => setStats(d.stats))
      .catch(() => {});
  }, [todayKey]);

  // If no lyrics are available, fall back with a clear explanation.
  if (!loading && (!lyrics || !puzzleAlbum)) {
    return (
      <CoverChallenge
        fallbackNote={
          <>
            <strong>Lyric Challenge took the day off.</strong> We do not have a
            clean lyric pull for today&apos;s rotating pick, so this slot swaps
            to Cover Art Challenge instead.
          </>
        }
      />
    );
  }
  if (loading) {
    return (
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <i className="hn hn-music" aria-hidden="true" /> LYRIC CHALLENGE
          </h2>
        </div>
        <div
          className="panel-body"
          style={{ textAlign: "center", padding: 30 }}
        >
          Pulling a lyric line from the crates...
        </div>
      </div>
    );
  }

  // Pick a lyric line deterministically based on day
  const dayOfYear = getDayOfYear();
  const lineIndex = dayOfYear % lyrics.lines.length;
  const fullLine = lyrics.lines[lineIndex];

  // Which words go, and what counts as finding them (lib/lyric-puzzle.js)
  const { blankedLine, answers } = lyricPuzzle(
    fullLine,
    dayOfYear,
    puzzleAlbum.title,
  );
  const checkAnswer = (guess) => fillsBlanks(guess, answers);

  const saveState = (newGuesses, isGameOver, isSolved) => {
    localStorage.setItem(
      `aotd_lyric_${todayKey}`,
      JSON.stringify({
        guesses: newGuesses,
        gameOver: isGameOver,
        solved: isSolved,
      }),
    );
    if (isGameOver) window.dispatchEvent(new Event("aotd-activity"));
  };

  const postResult = (attempts, isSolved) =>
    postJson("/api/guess", { attempts, solved: isSolved, type: "lyric" })
      .then((d) => setStats(d.stats))
      .catch(() => {});

  const submitGuess = () => {
    const guess = currentGuess.trim();
    if (!guess || gameOver) return;
    if (guesses.some((g) => sameTry(g, guess))) {
      turnAway("You already tried that one. No guess spent.");
      inputRef.current?.focus();
      return;
    }

    const newGuesses = [...guesses, guess];
    setGuesses(newGuesses);
    setCurrentGuess("");

    if (checkAnswer(guess)) {
      setSolved(true);
      setGameOver(true);
      focusResult();
      saveState(newGuesses, true, true);
      postResult(newGuesses.length, true);
      fireConfetti({ particleCount: 80, spread: 60 });
    } else if (newGuesses.length >= 4) {
      setGameOver(true);
      focusResult();
      saveState(newGuesses, true, false);
      postResult(4, false);
      setShaking(true);
      setTimeout(() => setShaking(false), SHAKE_MS);
    } else {
      saveState(newGuesses, false, false);
      setShaking(true);
      setTimeout(() => setShaking(false), SHAKE_MS);
      inputRef.current?.focus();
    }
  };

  const hints = gameOver
    ? []
    : lyricHints(answers, guesses.length, puzzleAlbum.title);

  return (
    <div className="panel">
      <div className="panel-header">
        <h2 className="panel-title">
          <i className="hn hn-music" aria-hidden="true" /> LYRIC CHALLENGE
        </h2>
        <span className="panel-header-note">
          {gameOver
            ? solved
              ? `Solved in ${guesses.length}/4`
              : "Better luck tomorrow"
            : `Guess ${guesses.length + 1}/4`}
        </span>
      </div>
      <div className="panel-body">
        <p className="activity-prompt" style={{ textAlign: "center" }}>
          Fill in the missing word or phrase. Four swings, then the answer
          drops.
        </p>

        {/* Lyric display */}
        <div className="lyric-display">
          <span className="lyric-quote">&ldquo;</span>
          <span className="lyric-text">{blankedLine}</span>
          <span className="lyric-quote">&rdquo;</span>
        </div>

        {/* Hints */}
        {hints.length > 0 && (
          <div className="lyric-hints">
            {hints.map((h, i) => (
              <div key={i} className="lyric-hint">
                💡 {h}
              </div>
            ))}
          </div>
        )}

        {/* Guess history */}
        {guesses.length > 0 && (
          <GuessHistory guesses={guesses} checkFn={checkAnswer} />
        )}

        {/* Input */}
        {!gameOver && <GuessNudge message={nudge} />}
        {!gameOver && (
          <div className={`guess-input-wrap${shaking ? " shaking" : ""}`}>
            <input
              ref={inputRef}
              type="text"
              className="form-input"
              value={currentGuess}
              aria-label="Guess the missing lyrics"
              onChange={(e) => setCurrentGuess(e.target.value)}
              placeholder="Type the missing word(s)..."
              onKeyDown={(e) => {
                if (e.key === "Enter") submitGuess();
              }}
            />
            <button
              className="btn-submit"
              onClick={submitGuess}
              disabled={!currentGuess.trim()}
            >
              Guess
            </button>
          </div>
        )}

        {/* Game over */}
        {gameOver && (
          <div
            ref={resultRef}
            tabIndex={-1}
            className={`guess-result ${solved ? "solved" : "failed"}`}
            role="status"
            aria-live="polite"
          >
            {solved ? (
              <span>
                🎉 You got it in <strong>{guesses.length}/4</strong>!
              </span>
            ) : (
              <span>
                The answer was: <strong>{answers.join(", ")}</strong>
              </span>
            )}
            {/* Win or lose: solving it used to leave you never knowing
                whose line it was */}
            <br />
            <em style={{ fontSize: 11 }}>
              From &ldquo;{puzzleAlbum.title}&rdquo; by {puzzleAlbum.artist}
            </em>
            <GuessCommunity stats={stats} />
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Artist Scramble ─── */
function ScrambleGame() {
  const todayKey = getTodayKey();
  const { scramble: puzzleAlbum } = useDailyPicks();
  const scrambled = useMemo(
    () => scrambleArtist(puzzleAlbum.artist, getDayOfYear()),
    [puzzleAlbum],
  );

  const [guesses, setGuesses] = useState([]);
  const [currentGuess, setCurrentGuess] = useState("");
  const [nudge, turnAway] = useGuessNudge(currentGuess);
  const [gameOver, setGameOver] = useState(false);
  useDraft(
    `aotd_draft_scramble_${todayKey}`,
    currentGuess,
    setCurrentGuess,
    !gameOver,
  );
  const [solved, setSolved] = useState(false);
  const [resultRef, focusResult] = useResultFocus();
  const [stats, setStats] = useState(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestionIndex, setSuggestionIndex] = useState(-1);
  const [shaking, setShaking] = useState(false);
  const inputRef = useRef(null);

  const maxAttempts = 5;

  // Hints revealed after each wrong guess
  const hints = useMemo(() => {
    return [
      { label: "Genre", value: puzzleAlbum.genre },
      { label: "Decade", value: `${Math.floor(puzzleAlbum.year / 10) * 10}s` },
      {
        label: "Title starts with",
        value: `"${puzzleAlbum.title[0]}"`,
      },
      { label: "Year", value: puzzleAlbum.year.toString() },
    ];
  }, [puzzleAlbum]);

  useEffect(() => {
    const state = readSavedRound(
      localStorage.getItem(`aotd_scramble_${todayKey}`),
    );
    if (state) {
      setGuesses(state.guesses);
      setGameOver(state.gameOver);
      setSolved(state.solved);
    }
    loadJson(`/api/guess?type=scramble`)
      .then((d) => setStats(d.stats))
      .catch(() => {});
  }, [todayKey]);

  const saveState = (newGuesses, isGameOver, isSolved) => {
    localStorage.setItem(
      `aotd_scramble_${todayKey}`,
      JSON.stringify({
        guesses: newGuesses,
        gameOver: isGameOver,
        solved: isSolved,
      }),
    );
    if (isGameOver) window.dispatchEvent(new Event("aotd-activity"));
  };

  const postResult = (attempts, isSolved) =>
    postJson("/api/guess", { attempts, solved: isSolved, type: "scramble" })
      .then((d) => setStats(d.stats))
      .catch(() => {});

  const submitGuess = async () => {
    if (!currentGuess.trim() || gameOver) return;
    const { title: guess, problem } = checkAlbumGuess(currentGuess, guesses);
    if (problem) {
      turnAway(problem);
      inputRef.current?.focus();
      return;
    }

    const newGuesses = [...guesses, guess];
    setGuesses(newGuesses);
    setCurrentGuess("");
    setShowSuggestions(false);

    const isCorrect = guess.toLowerCase() === puzzleAlbum.title.toLowerCase();

    if (isCorrect) {
      setSolved(true);
      setGameOver(true);
      focusResult();
      saveState(newGuesses, true, true);
      postResult(newGuesses.length, true);
      fireConfetti({ particleCount: 120, spread: 90, startVelocity: 30 });
    } else if (newGuesses.length >= maxAttempts) {
      setGameOver(true);
      focusResult();
      saveState(newGuesses, true, false);
      postResult(maxAttempts, false);
      setShaking(true);
      setTimeout(() => setShaking(false), SHAKE_MS);
    } else {
      saveState(newGuesses, false, false);
      setShaking(true);
      setTimeout(() => setShaking(false), SHAKE_MS);
      inputRef.current?.focus();
    }
  };

  const filtered = useMemo(
    () => searchAlbums(currentGuess, guesses),
    [currentGuess, guesses],
  );

  return (
    <div className="panel">
      <div className="panel-header">
        <h2 className="panel-title">
          <i className="hn hn-question" aria-hidden="true" /> ARTIST SCRAMBLE
        </h2>
        <span className="panel-header-note">
          {gameOver
            ? solved
              ? `Solved in ${guesses.length}/${maxAttempts}`
              : "Better luck tomorrow"
            : `Guess ${guesses.length + 1}/${maxAttempts}`}
        </span>
      </div>
      <div className="panel-body">
        <p className="activity-prompt">
          Unscramble the artist, then name the album before the extra clues do
          the heavy lifting.
        </p>

        {/* Scrambled artist name */}
        <div className="scramble-display">{scrambled}</div>

        {/* Hints — revealed progressively after wrong guesses */}
        {guesses.length > 0 && (
          <div className="clues-grid">
            {hints.map((hint, i) => (
              <div
                key={i}
                className={`clue ${i < guesses.length ? "revealed" : "hidden"}`}
              >
                <span className="clue-label">{hint.label}:</span>
                <span className="clue-value">
                  {i < guesses.length ? hint.value : "???"}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Guess history */}
        {guesses.length > 0 && (
          <div className="guess-history">
            {guesses.map((g, i) => (
              <div key={i} className="guess-row">
                <span className="guess-num">#{i + 1}</span>
                <span className="guess-text">{g}</span>
                <span className="guess-icon">
                  {g.toLowerCase() === puzzleAlbum.title.toLowerCase()
                    ? "\u2705"
                    : "\u274c"}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Input */}
        {!gameOver && <GuessNudge message={nudge} />}
        {!gameOver && (
          <div className="guess-input" style={{ position: "relative" }}>
            <input
              ref={inputRef}
              type="text"
              aria-label="Guess the album"
              placeholder="Type an album name..."
              value={currentGuess}
              role="combobox"
              aria-expanded={showSuggestions && filtered.length > 0}
              aria-autocomplete="list"
              aria-controls="scramble-suggestions"
              aria-activedescendant={
                suggestionIndex >= 0
                  ? `scramble-suggestion-${suggestionIndex}`
                  : undefined
              }
              onChange={(e) => {
                setCurrentGuess(e.target.value);
                setShowSuggestions(true);
                setSuggestionIndex(-1);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setSuggestionIndex((prev) =>
                    Math.min(prev + 1, filtered.length - 1),
                  );
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setSuggestionIndex((prev) => Math.max(prev - 1, -1));
                } else if (e.key === "Enter") {
                  if (suggestionIndex >= 0 && filtered[suggestionIndex]) {
                    setCurrentGuess(filtered[suggestionIndex].title);
                    setShowSuggestions(false);
                  } else {
                    submitGuess();
                  }
                }
              }}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
              onFocus={() => currentGuess.trim() && setShowSuggestions(true)}
              className={shaking ? "shaking" : ""}
            />
            <button onClick={submitGuess} disabled={!currentGuess.trim()}>
              Guess
            </button>
            {showSuggestions && filtered.length > 0 && (
              <div
                className="suggestions"
                role="listbox"
                id="scramble-suggestions"
              >
                {filtered.map((a, i) => (
                  <div
                    key={a.title}
                    id={`scramble-suggestion-${i}`}
                    role="option"
                    aria-selected={i === suggestionIndex}
                    className={`suggestion-item${i === suggestionIndex ? " active" : ""}`}
                    onMouseDown={() => {
                      setCurrentGuess(a.title);
                      setShowSuggestions(false);
                    }}
                  >
                    {a.cover} {a.title} &mdash; {a.artist}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Game over results */}
        {gameOver && (
          <div
            ref={resultRef}
            tabIndex={-1}
            className="guess-result"
            role="status"
            aria-live="polite"
          >
            {solved ? (
              <div className="guess-correct">
                {"\ud83c\udf89"} You got it in {guesses.length}/{maxAttempts}!
              </div>
            ) : (
              <div className="guess-wrong">
                The answer was: <strong>{puzzleAlbum.title}</strong> by{" "}
                {puzzleAlbum.artist}
              </div>
            )}
            {!solved && puzzleAlbum.youtubeId && (
              <a
                href={`https://www.youtube.com/watch?v=${puzzleAlbum.youtubeId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="listen-link"
              >
                {"\u25b6"} Listen on YouTube
              </a>
            )}
            {gameOver && (
              <div className="scramble-reveal">
                {scrambled} {"\u2192"} {puzzleAlbum.artist}
              </div>
            )}
            <GuessCommunity stats={stats} />
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Yesterday's Results ─── */
function YesterdayRecap() {
  const [expanded, setExpanded] = useState(false);
  const [yesterdayData, setYesterdayData] = useState(null);
  const [hasData, setHasData] = useState(false);

  // Compute yesterday in UTC to match getTodayKey() which uses toISOString (UTC)
  const yesterday = useMemo(() => {
    const now = new Date();
    return new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1),
    );
  }, []);
  const yesterdayKey = yesterday.toISOString().split("T")[0];
  const { yesterdayAlbum } = useDailyPicks();

  useEffect(() => {
    const rated = localStorage.getItem(`aotd_rated_${yesterdayKey}`);
    const vibed = localStorage.getItem(`aotd_vibed_${yesterdayKey}`);
    const guessRaw = localStorage.getItem(`aotd_guess_${yesterdayKey}`);
    const coverRaw = localStorage.getItem(`aotd_cover_${yesterdayKey}`);
    const heardleRaw = localStorage.getItem(`aotd_heardle_${yesterdayKey}`);
    const lyricRaw = localStorage.getItem(`aotd_lyric_${yesterdayKey}`);
    const scrambleRaw = localStorage.getItem(`aotd_scramble_${yesterdayKey}`);

    if (
      !rated &&
      !vibed &&
      !guessRaw &&
      !coverRaw &&
      !heardleRaw &&
      !lyricRaw &&
      !scrambleRaw
    )
      return;
    setHasData(true);

    const data = {
      myRating: rated ? parseInt(rated) : null,
      myVibes: null,
      myGuess: null,
    };
    data.myVibes = parseVibeRecord(vibed);
    for (const raw of [guessRaw, coverRaw, heardleRaw, lyricRaw, scrambleRaw]) {
      if (raw) {
        try {
          data.myGuess = JSON.parse(raw);
          break;
        } catch {}
      }
    }

    // Fetch community data
    Promise.all([
      loadJson(`/api/rate?key=${yesterdayKey}`).catch(() => null),
      loadJson(`/api/vibe?key=${yesterdayKey}`).catch(() => null),
    ]).then(([rateData, vibeData]) => {
      // Only once someone else is in it. One row is one mood, not one person,
      // so the room's vibes start past the ones cast here (see VibeCheck).
      const othersRated = (rateData?.total ?? 0) > (rated ? 1 : 0);
      const othersVibed = (vibeData?.total ?? 0) > (data.myVibes?.length ?? 0);
      data.communityAvg = othersRated ? rateData.average : null;
      data.communityTotal = rateData?.total ?? 0;
      data.topVibe = othersVibed
        ? Object.entries(vibeData.distribution).sort(
            (a, b) => b[1] - a[1],
          )[0]?.[0]
        : null;
      setYesterdayData(data);
    });
  }, [yesterdayKey]);

  if (!hasData) return null;

  return (
    <div className="panel yesterday-recap">
      <div
        className="panel-header"
        style={{ cursor: "pointer" }}
        onClick={() => setExpanded(!expanded)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault(); // Space would scroll the page as well as toggle
            setExpanded(!expanded);
          }
        }}
        aria-expanded={expanded}
      >
        <span>
          <i className="hn hn-calender" aria-hidden="true" /> YESTERDAY&apos;S
          RECAP — {yesterdayAlbum.title}
        </span>
        <span style={{ fontSize: "14px" }}>{expanded ? "▾" : "▸"}</span>
      </div>
      {expanded && yesterdayData && (
        <div className="panel-body yesterday-body">
          <div className="yesterday-album-row">
            <span className="yesterday-emoji">{yesterdayAlbum.cover}</span>
            <div>
              <strong>{yesterdayAlbum.title}</strong>
              <div className="muted-text" style={{ fontSize: 11 }}>
                by {yesterdayAlbum.artist} · {yesterdayAlbum.genre} ·{" "}
                {yesterdayAlbum.year}
              </div>
            </div>
          </div>
          <div className="yesterday-stats-row">
            {yesterdayData.myRating && (
              <div className="yesterday-stat">
                <div className="yesterday-stat-num">
                  ⭐ {yesterdayData.myRating}/10
                </div>
                <div className="yesterday-stat-label">Your Rating</div>
              </div>
            )}
            {yesterdayData.communityAvg !== null && (
              <div className="yesterday-stat">
                <div className="yesterday-stat-num">
                  📊 {yesterdayData.communityAvg}/10
                </div>
                <div className="yesterday-stat-label">
                  Community ({yesterdayData.communityTotal} votes)
                </div>
              </div>
            )}
            {!yesterdayData.topVibe && yesterdayData.myVibes && (
              <div className="yesterday-stat">
                <div className="yesterday-stat-num">
                  {yesterdayData.myVibes
                    .map((v) => VIBES.find((vb) => vb.label === v)?.emoji)
                    .join(" ")}{" "}
                  {yesterdayData.myVibes.join(", ")}
                </div>
                <div className="yesterday-stat-label">Your Vibes</div>
              </div>
            )}
            {yesterdayData.topVibe && (
              <div className="yesterday-stat">
                <div className="yesterday-stat-num">
                  {VIBES.find((v) => v.label === yesterdayData.topVibe)
                    ?.emoji || "🎵"}{" "}
                  {yesterdayData.topVibe}
                </div>
                <div className="yesterday-stat-label">Top Vibe</div>
              </div>
            )}
            {yesterdayData.myGuess && (
              <div className="yesterday-stat">
                <div className="yesterday-stat-num">
                  {yesterdayData.myGuess.solved ? "✅" : "❌"}{" "}
                  {yesterdayData.myGuess.solved
                    ? `${yesterdayData.myGuess.guesses.length} tries`
                    : "Missed"}
                </div>
                <div className="yesterday-stat-label">Puzzle</div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Archive Section ─── */

/* Words, not the vote's emoji. In an 11px table the pair "🎮🎬" is a cipher:
   nothing on screen says which glyph is the room and which is you, and the
   distinction was carrying entirely on a title attribute. Two labeled columns
   make agreement and disagreement legible at a glance, which is the whole
   point of putting it in a table. */
const CUE_NAMES = { game: "Game", film: "Film", tv: "TV" };

/** One cue cell: a medium, or a mark that nothing is on record. */
function ArchiveCue({ pick }) {
  if (!pick) {
    return (
      <span className="archive-cue-empty" aria-label="Nothing on record">
        ·
      </span>
    );
  }

  return <span className="archive-cue">{CUE_NAMES[pick]}</span>;
}

function ArchiveSection() {
  const { archiveAlbums } = useDailyPicks();
  const [history, setHistory] = useState(null);
  const [myCues, setMyCues] = useState(null);

  const rows = useMemo(() => {
    const fmt = new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
    // The server sends the last 30 featured albums, recorded where the
    // schedule has them — computing them here from the shipped catalog is how
    // one added album used to relabel every row
    return (archiveAlbums || []).map((album) => ({
      ...album,
      dateStr: fmt.format(new Date(`${album.key}T12:00:00Z`)),
    }));
  }, [archiveAlbums]);

  useEffect(() => {
    loadJson("/api/soundtrack/history")
      .then((data) => setHistory(data.days || {}))
      .catch(() => setHistory({}));
  }, []);

  useEffect(() => {
    const mine = {};
    for (const row of rows) {
      const pick = localStorage.getItem(`aotd_soundtrack_${row.key}`);
      if (pick) mine[row.key] = pick;
    }
    setMyCues(mine);
  }, [rows]);

  /* At this site's traffic the room rarely reaches two votes on a day, and a
     column of "·" thirty rows deep is worse than no column: it reads as a
     broken feature rather than a quiet one. Each half of the cue log appears
     only once it has something to say. Decided after the history request
     settles (it resolves to {} on failure) so the table does not shuffle its
     own columns mid-load. */
  const showRoom =
    history !== null && rows.some((row) => getRoomCue(history[row.key]));
  const showMine = myCues !== null && rows.some((row) => myCues[row.key]);
  const showCueLog = showRoom || showMine;

  return (
    <div className="panel">
      <div className="panel-header">
        <h2 className="panel-title">
          <i className="hn hn-calender" aria-hidden="true" /> ARCHIVE — RECENT
          ALBUMS
        </h2>
        <span className="panel-header-note">
          Last 30 days{showCueLog ? " · cue log" : ""}
        </span>
      </div>
      <div className="panel-body" style={{ padding: 0 }}>
        <table className="archive-table">
          <thead>
            {/* scope="col" on every header: 30 rows of eight columns is exactly
                the shape where a screen reader needs to be told which header
                belongs to which cell, and it cannot infer it. */}
            <tr>
              <th scope="col">Date</th>
              <th scope="col">
                <span className="sr-only">Cover</span>
              </th>
              <th scope="col">Album</th>
              <th scope="col">Artist</th>
              <th scope="col" className="archive-hide-mobile">
                Genre
              </th>
              <th scope="col" className="archive-hide-mobile">
                Year
              </th>
              {showRoom && (
                <th scope="col" className="archive-cue-head">
                  Room
                </th>
              )}
              {showMine && (
                <th
                  scope="col"
                  className="archive-cue-head archive-hide-mobile"
                >
                  You
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row.key} className={i % 2 === 0 ? "even" : ""}>
                <td className="archive-date">{row.dateStr}</td>
                <td className="archive-emoji">{row.cover}</td>
                <td className="archive-title">{row.title}</td>
                <td className="archive-artist">{row.artist}</td>
                <td className="archive-genre archive-hide-mobile">
                  {row.genre}
                </td>
                <td className="archive-year archive-hide-mobile">{row.year}</td>
                {showRoom && (
                  <td className="archive-cue-cell">
                    <ArchiveCue pick={getRoomCue(history[row.key])} />
                  </td>
                )}
                {showMine && (
                  <td className="archive-cue-cell archive-hide-mobile">
                    <ArchiveCue pick={myCues[row.key]} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ─── Stats Section ─── */
function StatsSection() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadJson("/api/stats")
      .then((data) => {
        setStats(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <i className="hn hn-trending" aria-hidden="true" /> SITE STATISTICS
          </h2>
        </div>
        <div className="panel-body">
          <p className="activity-prompt stats-state-copy">
            Adding up the room, the puzzle board, and the long game...
          </p>
        </div>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <i className="hn hn-trending" aria-hidden="true" /> SITE STATISTICS
          </h2>
        </div>
        <div className="panel-body">
          <ActivityStatusNote tone="error">
            The stats board is taking a breather. Give it another shot in a
            minute.
          </ActivityStatusNote>
        </div>
      </div>
    );
  }

  const solveRate =
    stats.totalPuzzlePlayed > 0
      ? Math.round((stats.totalPuzzleSolved / stats.totalPuzzlePlayed) * 100)
      : 0;

  return (
    <>
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <i className="hn hn-trending" aria-hidden="true" /> SITE STATISTICS
          </h2>
        </div>
        <div className="panel-body">
          {/* The static copy has no server adding up the room, so every
              number here is this browser's own (lib/local-api.js) */}
          {STATIC_COPY ? (
            <ActivityStatusNote tone="subtle">
              This copy of the club runs without a server, so these numbers are
              yours alone: your ratings, your vibes, your puzzles.
            </ActivityStatusNote>
          ) : null}
          {stats.totalRatings === 0 ? (
            <ActivityStatusNote tone="subtle">
              {STATIC_COPY
                ? "Nothing on the board yet. Rate today's album to start it."
                : "Fresh sheet today. Be the first to rate the album and wake the board up."}
            </ActivityStatusNote>
          ) : null}
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-num">{stats.totalRatings}</div>
              <div className="stat-label">
                {STATIC_COPY ? "Your Ratings" : "Total Ratings"}
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-num">
                {stats.totalRatings > 0 ? `${stats.avgRating}/10` : "–"}
              </div>
              <div className="stat-label">
                {STATIC_COPY ? "Your Average" : "Global Average"}
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-num">{stats.albumsRated}</div>
              <div className="stat-label">Albums Rated</div>
            </div>
            <div className="stat-card">
              <div className="stat-num">{ALBUMS.length}</div>
              <div className="stat-label">In Rotation</div>
            </div>
            <div className="stat-card">
              <div className="stat-num">{stats.totalPuzzlePlayed}</div>
              <div className="stat-label">Puzzles Played</div>
            </div>
            <div className="stat-card">
              <div className="stat-num">
                {stats.totalPuzzlePlayed > 0 ? `${solveRate}%` : "–"}
              </div>
              <div className="stat-label">Puzzle Solve Rate</div>
            </div>
          </div>
        </div>
      </div>

      {stats.topVibes.length > 0 && (
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">
              <i className="hn hn-headphones" aria-hidden="true" /> TOP VIBES —
              ALL TIME
            </h2>
          </div>
          <div className="panel-body">
            <div className="top-vibes-list">
              {stats.topVibes.map((v, i) => {
                const vibeData = VIBES.find((vb) => vb.label === v.vibe);
                const maxCount = stats.topVibes[0].count;
                const pct = (v.count / maxCount) * 100;
                return (
                  <div key={v.vibe} className="top-vibe-row">
                    <span className="top-vibe-rank">#{i + 1}</span>
                    <img
                      src={withBase(
                        vibeData?.icon ||
                          "/pixel-icons/music-notes-music-1.svg",
                      )}
                      alt=""
                      className="top-vibe-pixel-icon"
                      aria-hidden="true"
                    />
                    <span className="top-vibe-name">{v.vibe}</span>
                    <div className="top-vibe-bar-wrap">
                      <div
                        className="top-vibe-bar"
                        style={{ transform: `scaleX(${pct / 100})` }}
                      />
                    </div>
                    <span className="top-vibe-count">{v.count}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ─── FAQ Section ─── */
const FAQ_ITEMS = [
  {
    q: "How does the daily album work?",
    a: `Every day at midnight UTC, the club flips to one album from a ${ALBUMS.length}-record rotation. The shuffle is seeded, so the same date always lands on the same pick, but the order still feels pleasantly unruly. It is meant to bounce between canon, curveballs, and records that deserve a second argument.`,
  },
  {
    q: "What is Rate & Reveal?",
    a: STATIC_COPY
      ? "Rate the daily album from 1-10. It's permanent — no take-backs. This copy of the club runs without a server, so nobody else's ratings can reach it: yours stay in your browser and add up to your own average on the Stats tab."
      : "Rate the daily album from 1-10, then see how everyone else rated it. Your rating is anonymous and permanent — no take-backs. Once someone else has rated too, you'll see the full distribution histogram and where you stand.",
  },
  {
    q: "What are Vibes?",
    a: STATIC_COPY
      ? "Vibes let you describe how the album made you feel. Pick up to 3 moods (like Melancholy, Energetic, Dreamy, etc.). The ones you reach for most collect on the Stats tab."
      : "Vibes let you describe how the album made you feel. Pick up to 3 moods (like Melancholy, Energetic, Dreamy, etc.) and see what everyone else felt. It's a collective emotional fingerprint for each album.",
  },
  {
    q: "How does the daily puzzle work?",
    a: "Five games take turns, one a day: Guess the Album (clues), Cover Art Challenge (a blurred cover), Lyric Challenge (a line with words missing), Heardle (the opening seconds) and Artist Scramble (a jumbled name). You get four to six guesses, and every miss gives you more to go on. The puzzle album is always different from the featured album.",
  },
  {
    q: "Do I need an account?",
    a: "No. It stays anonymous on purpose. Your browser remembers whether you already rated, vibed, or guessed today, but the site does not ask for accounts, inboxes, or a little origin story first.",
  },
  {
    q: "When does the album change?",
    a: "Midnight UTC, every day. All ratings, vibes, and puzzle progress reset with the new album.",
  },
  {
    q: "What kind of albums are in the rotation?",
    a: "A broad, slightly opinionated mix: all-timers, deep cuts, DJ sets, ambient records, mixtape-adjacent oddities, bedroom-pop essentials, soundtracks, live sessions, vaporwave, and plenty that is not in the usual canon starter pack. Variety matters more here than prestige.",
  },
];

/* A real anchor now that tabs are routes. It used to be a div wearing
   role="button" with a hand-rolled Enter/Space handler, because there was
   nowhere to link to; pointing it at a URL gets keyboard activation, the status
   bar preview, middle-click and open-in-new-tab back for free, and deletes the
   handler that was imitating them. */
function MiniTeaser({ icon, title, subtitle, href }) {
  return (
    <Link href={href} className="mini-teaser">
      <span className="mini-teaser-icon" aria-hidden="true">
        {icon}
      </span>
      <div className="mini-teaser-text">
        <span className="mini-teaser-title">{title}</span>
        <span className="mini-teaser-sub">{subtitle}</span>
      </div>
      <span className="mini-teaser-chevron" aria-hidden="true">
        ›
      </span>
    </Link>
  );
}

// ─── Cozy Vibes ───
// Deliberately not on the home page: that page already renders ~25 blocks, and
// game iframes are the heaviest thing we could put there. These are the
// anti-activity — no score, no timer — so they get their own room rather than
// competing with the daily loop.

// itch.io's widget honours colour params, so the cards can be dressed in the
// site's own palette instead of arriving as black rectangles on a cream page.
// These are the literal values of --bg-panel / --text-primary / --text-link /
// --border-light; the widget is a third-party iframe and can't read our CSS vars.
const ITCH_THEME =
  "bg_color=fefcf5&fg_color=333333&link_color=2a4570&border_color=c4b998";

// Add a game by appending here. `embedId` is the number in itch.io's embed URL
// (Share → Embed on the game's page), NOT the game's own URL slug.
const COZY_GAMES = [
  {
    id: "pixelfun",
    title: "Night Desk Terrarium",
    byline: "made in-house",
    blurb:
      "Pour sand and water, light a hearth, grow moss and moonlit flowers. Saves your scene.",
    // Self-hosted, so this one gets a full playable frame. The src is the
    // poster page — pointing at the site root would pull ~9 MB on page load.
    embedUrl: "https://pixelfun.littlealbumclub.net/embed.html",
    playUrl: "https://pixelfun.littlealbumclub.net/",
    featured: true,
  },
  {
    id: "peggys-post",
    title: "Peggy's Post",
    byline: "digitarium",
    blurb:
      "Sort the mail, mind the stamps, keep the little post office ticking.",
    embedId: 2048296,
  },
  {
    id: "beach-simulator",
    title: "Pixel Island's Beach Simulator",
    byline: "Pixel Island",
    blurb:
      "A shoreline that asks nothing of you. Watch the tide, stay a while.",
    embedId: 4801550,
  },
  {
    id: "tiny-toy-theatre",
    title: "The Tiny Toy Theatre Imagination Kit",
    byline: "bibliomancer",
    blurb: "A pocket stage and a box of players. Make something up.",
    embedId: 4805776,
  },
  {
    id: "welcome-to-kagemi",
    title: "Welcome to Kagemi",
    byline: "rainbowpudding",
    blurb:
      "A town that can't agree what year it is. Talk to everyone, solve its puzzles, decide about the last train.",
    embedId: 5062300,
  },
];

/* Full screen from the site's own chrome, for a game in a frame — the Cozy
   sandbox and Dead Air. Returns the ref for the iframe, the button's handler,
   and whether the browser turned the request down.

   `fullscreenEnabled` reports permission, not the outcome of a real request:
   an in-app webview or a managed browser can advertise support and still
   refuse the call. Swallowing that left the only full-size path dead and
   silent, so the refusal is recorded and the new-tab fallback uncovered. */
function useFullscreenFrame() {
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
function useCanFullscreen() {
  const [canFullscreen, setCanFullscreen] = useState(true);
  useEffect(() => {
    setCanFullscreen(Boolean(document.fullscreenEnabled));
  }, []);
  return canFullscreen;
}

function FullscreenControls({ canFullscreen, refused, onFullscreen, playUrl }) {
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

// The game has its own fullscreen button, but only its wide desktop layout puts
// it on screen. In a frame narrower than ~1180px the layout stacks and that
// control lands ~535px below the frame's own fold, reachable only by scrolling
// inside the iframe — measured at 700x620, not assumed. So the site offers
// fullscreen from its own chrome, where it is visible at every width.
function CozyFeaturedGame({ game, canFullscreen }) {
  const { frameRef, refused, goFullscreen } = useFullscreenFrame();

  return (
    <div className="cozy-featured">
      <div className="cozy-game-title">
        {game.title}
        <span className="cozy-byline">{game.byline}</span>
      </div>
      <p className="cozy-blurb">{game.blurb}</p>
      {/* The sandbox is a night scene, so it loads dark. Framed like a lit
          window rather than left as a black rectangle on a cream page, with a
          caption so the darkness reads as intent. */}
      <div className="cozy-window">
        <div className="cozy-frame">
          <iframe
            ref={frameRef}
            src={game.embedUrl}
            title={`${game.title} — a cozy pixel sandbox`}
            allow="autoplay; fullscreen"
            loading="lazy"
          />
        </div>
        <div className="cozy-sill">
          🕯️ It&apos;s night in there. Click to light the lamp.
        </div>
      </div>
      <FullscreenControls
        canFullscreen={canFullscreen}
        refused={refused}
        onFullscreen={goFullscreen}
        playUrl={game.playUrl}
      />
    </div>
  );
}

function CozyVibesSection() {
  const featured = COZY_GAMES.filter((g) => g.featured);
  const cards = COZY_GAMES.filter((g) => !g.featured);
  // A second open surface would be a second live simulation diverging from
  // the same autosave — see useCanFullscreen
  const canFullscreen = useCanFullscreen();

  return (
    <div className="panel cozy-panel">
      <div className="panel-header">
        <h2 className="panel-title">
          <i className="hn hn-play" aria-hidden="true" /> COZY VIBES
        </h2>
      </div>
      <div className="panel-body cozy-body">
        <p className="activity-prompt" style={{ textAlign: "center" }}>
          Somewhere to sit between albums. No score to chase, no timer breathing
          down your neck, just a little room to exhale.
        </p>

        {featured.map((game) => (
          <CozyFeaturedGame
            key={game.id}
            game={game}
            canFullscreen={canFullscreen}
          />
        ))}

        {cards.length > 0 && (
          <>
            <div className="cozy-shelf-label">More on the shelf</div>
            <div className="cozy-shelf">
              {cards.map((game) => (
                <div key={game.id} className="cozy-card">
                  <div className="cozy-game-title">
                    {game.title}
                    {game.byline && (
                      <span className="cozy-byline">by {game.byline}</span>
                    )}
                  </div>
                  {game.blurb && <p className="cozy-blurb">{game.blurb}</p>}
                  <div className="cozy-card-frame">
                    <iframe
                      src={`https://itch.io/embed/${game.embedId}?${ITCH_THEME}`}
                      title={`${game.title} by ${game.byline} on itch.io`}
                      loading="lazy"
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="cozy-credit">
              Shelf games are hosted on itch.io by their creators — clicking a
              card loads it from there.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function CozyMini() {
  return (
    <MiniTeaser
      icon="🕯️"
      title="Cozy Vibes"
      subtitle="Somewhere to sit between albums"
      href={sectionPath("cozy")}
    />
  );
}

// ─── Dead Air ───
// A music horror escape room with its own repo and deploy (dead-air). The site
// only frames it; no game code lives here. The frame loads the game itself
// rather than a poster page, as Cozy's sandbox needs: the whole game, Three.js
// included, is ~250 kB on the wire. It saves in its own origin's storage. Since
// 2026-12-10 it lives on Cloudflare Pages, a different site from this one, so
// browsers keep the frame's save apart from a direct visit's.
const DEAD_AIR_URL = "https://dead-air-2dx.pages.dev/";

/* A dark game on a cream page, dressed as a dead radio set — the game's own
   charcoal and violet rule — so the black reads as intended rather than as a
   broken embed. The copy promises only what is true of the whole game and
   gives nothing away: no answers or puzzle hints anywhere public. Sound stays
   off until the player turns it on inside the frame. */
function DeadAirSection() {
  const canFullscreen = useCanFullscreen();
  const { frameRef, refused, goFullscreen } = useFullscreenFrame();

  return (
    <div className="panel deadair-panel">
      <div className="panel-header">
        <h2 className="panel-title">
          <i className="hn hn-sound-mute" aria-hidden="true" /> DEAD AIR
        </h2>
      </div>
      <div className="panel-body deadair-body">
        <p className="activity-prompt" style={{ textAlign: "center" }}>
          A music horror escape room. Restore the station systems and find a way
          out. Clues are saved in your journal. Sound is optional.
        </p>
        <p className="deadair-note">
          Content note: an abandoned station, low drones, unsettling crew logs
          and blood running down the walls. No jump scares or timers.
        </p>
        <div className="deadair-set">
          <iframe
            ref={frameRef}
            src={DEAD_AIR_URL}
            title="Dead Air — a music horror escape room"
            allow="autoplay; fullscreen"
            loading="lazy"
          />
          <div className="deadair-caption">
            📻 The station’s gone quiet. Click inside to tune in.
          </div>
        </div>
        <FullscreenControls
          canFullscreen={canFullscreen}
          refused={refused}
          onFullscreen={goFullscreen}
          playUrl={DEAD_AIR_URL}
        />
      </div>
    </div>
  );
}

function FAQSection() {
  return (
    <div className="panel">
      <div className="panel-header">
        <h2 className="panel-title">
          <i className="hn hn-question" aria-hidden="true" /> FREQUENTLY ASKED
          QUESTIONS
        </h2>
      </div>
      <div className="panel-body" style={{ padding: 0 }}>
        {FAQ_ITEMS.map((item, i) => (
          <div key={i} className="faq-thread">
            <h3 className="faq-question">
              <span className="faq-icon">Q:</span>
              <span>{item.q}</span>
            </h3>
            <div className="faq-answer">
              <span className="faq-icon faq-icon-a">A:</span>
              <span>{item.a}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ─── Countdown to next album ─── */
const NextAlbumCountdown = memo(function NextAlbumCountdown() {
  const [timeLeft, setTimeLeft] = useState("");

  useEffect(() => {
    function update() {
      const now = new Date();
      const tomorrow = new Date(now);
      tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
      tomorrow.setUTCHours(0, 0, 0, 0);
      const diff = tomorrow - now;
      if (diff <= 0) {
        setTimeLeft("Any moment now\u2026");
        return;
      }
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      if (h > 0) setTimeLeft(`${h}h ${m}m`);
      else if (m >= 5) setTimeLeft(`${m}m`);
      else setTimeLeft(`${m}m ${s}s`);
    }
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="wrap-countdown">
      Next album in <span className="countdown-time">{timeLeft}</span>
    </div>
  );
});

/* ─── Personal stats from localStorage ─── */
function computePersonalStats() {
  let ratedCount = 0;
  let ratingSum = 0;
  let puzzlesSolved = 0;
  let puzzlesAttempted = 0;
  const vibeCounts = {};

  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key || !key.startsWith("aotd_")) continue;

    if (key.startsWith("aotd_rated_")) {
      const val = parseInt(localStorage.getItem(key), 10);
      if (val > 0 && val <= 10) {
        ratedCount++;
        ratingSum += val;
      }
    } else if (key.startsWith("aotd_vibed_")) {
      try {
        const vibes = JSON.parse(localStorage.getItem(key));
        if (Array.isArray(vibes)) {
          vibes.forEach((v) => {
            vibeCounts[v] = (vibeCounts[v] || 0) + 1;
          });
        }
      } catch {}
    } else if (
      key.startsWith("aotd_guess_") ||
      key.startsWith("aotd_cover_") ||
      key.startsWith("aotd_heardle_") ||
      key.startsWith("aotd_lyric_") ||
      key.startsWith("aotd_scramble_")
    ) {
      try {
        const state = JSON.parse(localStorage.getItem(key));
        if (state && state.gameOver) {
          puzzlesAttempted++;
          if (state.solved) puzzlesSolved++;
        }
      } catch {}
    }
  }

  let favoriteVibe = null;
  let maxVibeCount = 0;
  for (const [label, count] of Object.entries(vibeCounts)) {
    if (count > maxVibeCount) {
      maxVibeCount = count;
      favoriteVibe = label;
    }
  }

  const favoriteVibeObj = favoriteVibe
    ? VIBES.find((v) => v.label === favoriteVibe)
    : null;

  return {
    ratedCount,
    avgRating: ratedCount > 0 ? (ratingSum / ratedCount).toFixed(1) : null,
    puzzlesSolved,
    puzzlesAttempted,
    // Albums heard all the way through on the hero's turntable (lib/needle.js)
    fullPlays: readFullPlays().length,
    favoriteVibe: favoriteVibeObj
      ? {
          emoji: favoriteVibeObj.emoji,
          label: favoriteVibeObj.label,
          count: maxVibeCount,
        }
      : null,
  };
}

/* ─── Streak utility ─── */
function getStreak() {
  try {
    const raw = localStorage.getItem("aotd_streak");
    if (!raw) return { count: 0, lastDate: null };
    return JSON.parse(raw);
  } catch {
    return { count: 0, lastDate: null };
  }
}

function updateStreak(todayKey) {
  const streak = getStreak();
  if (streak.lastDate === todayKey) return streak; // already counted today

  const yesterday = new Date(Date.now() - 86400000);
  const yesterdayKey = yesterday.toISOString().split("T")[0];

  const newCount = streak.lastDate === yesterdayKey ? streak.count + 1 : 1;
  const best = Math.max(newCount, streak.best || 0);
  const newStreak = { count: newCount, lastDate: todayKey, best };

  localStorage.setItem("aotd_streak", JSON.stringify(newStreak));
  return newStreak;
}

/* A returning visitor's greeting, held outside the component. Whether to greet
   is read off the streak, and reading it also moves the streak on to today, so
   only the first mount could ever tell. The static copy mounts twice when its
   HTML was built the day before (app/StaticDay.js), and arriving on another
   tab spends the mount on a page with no banner: both lost the greeting. */
let greeting = null;

/* ─── Main Page ─── */
/* Puts back the real page title after a temporary one — the "now spinning"
   title and the tab-away title both borrow it. The ref means "a temporary
   title is on screen right now", so restoring clears it.

   Clearing it is the whole point. It used to keep whatever title was captured
   on the first spin, forever, which was harmless while ForumPage never
   unmounted. Each tab is a route now, so ForumPage unmounts on every
   navigation, and a stale ref would have the unmount cleanup paint the
   previous tab's title over the one the new route had just set. */
function restoreTitle(ref) {
  if (ref.current === null) return;
  document.title = ref.current;
  ref.current = null;
}

const SECRET_TAGLINES = [
  "“One album. One day. A thousand opinions.”",
  "“Zero ads. Zero logins. One album.”",
  "“Arguing about music since EST. 2004.”",
  "“All killer, one filler — you decide which.”",
  "“The B-side of the internet.”",
  "“Powered by ForumEngine™ and pure conviction.”",
  "“Sequenced on purpose. Like all good things.”",
  "“Your streak misses you already.”",
];

/* `section` is the URL, not state. It was useState("home") for a long time,
   which is what made the whole site one address: no tab could be linked to,
   bookmarked, or reached again after a reload, the back button left the site,
   and a crawler only ever saw Home. The route decides now — app/sections.js
   maps each key to its folder — and this component just renders the one it is
   told to. */
export default function ForumPage({
  album,
  albumTracks = null,
  playsWholeAlbum = false,
  albumSong = null,
  picks,
  yesterdayAlbum,
  tomorrowAlbum,
  archiveAlbums,
  dateString,
  section = "home",
  // The margins' 2004 sidebar junk, rendered on the server (app/MarginRails.js)
  rails = null,
}) {
  const activeSection = section;

  const [imgError, setImgError] = useState(false);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [allDone, setAllDone] = useState(false);
  const [visitRank, setVisitRank] = useState(null);
  const [activeMilestone, setActiveMilestone] = useState(null);
  const [welcomeBack, setWelcomeBack] = useState(null);
  const [konamiTriggered, setKonamiTriggered] = useState(false);
  const [vinylSpinning, setVinylSpinning] = useState(false);
  const [vinylFlipped, setVinylFlipped] = useState(false);

  /* 💿 The record turns while the record plays.

     The hero's vinyl used to move only as an easter egg — click it, hover it —
     while the one thing it depicts, today's album playing, left it standing
     still. `deck` comes from AlbumPlayback: "playing" slides the disc out of
     the sleeve and spins it at a real 33⅓ rpm (one turn per 1.8s), "paused"
     leaves it parked out and still, "off" puts it away.

     The speed changes are ramped rather than switched. A CSS loop removed on
     pause snaps back to 0° and a paused one freezes mid-turn; a platter does
     neither, it winds up and spins down. So `turning` (the class that keeps the
     animation running) lags `deck` by the length of the spin-down, and the ramp
     drives the running animation's playbackRate in between. With reduced motion
     the site switches every animation off, getAnimations() comes back empty,
     the ramp does nothing, and the parked-out disc is the whole signal. */
  const [deck, setDeck] = useState("off");
  const [onDeck, setOnDeck] = useState(false);
  const [turning, setTurning] = useState(false);
  // The load-time greeting spin; dropped once played (see .vinyl-intro)
  const [vinylIntro, setVinylIntro] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setVinylIntro(false), 1600);
    return () => clearTimeout(t);
  }, []);
  const vinylRef = useRef(null);
  /* The turntable — deck, tonearm, needle drops — whenever today's record
     has something to play: the owner's rule (2026-10-09) is that if a song
     or the album plays, the arm plays it. What the record claims depends on
     what the video is:
     - the whole album (lib/full-album-videos.js): the arm sweeps every song
       ring, and the run-out and "heard all the way through" wait at the end;
     - one song the audit placed (lib/song-videos.js, 2026-10-08): the arm
       plays only that song's band, lit and named;
     - anything else — a song it could not place, a film, a clip — is played
       as a single: one unbroken groove, so the record carries no song rings
       and the arm crosses all of it. Nobody knows which band the video is,
       and an arm crossing the album's rings during one track would say the
       whole album was playing (the 2026-10-07 fix).
     Decided once, by recordPlays (lib/tonearm.js), and only read below. */
  const plays = recordPlays(album.youtubeId, playsWholeAlbum, albumSong);
  const wholeAlbum = plays === "album";
  const song = plays === "song" ? albumSong : null;
  const single = plays === "single";
  const hasDeck = plays !== null;
  const vinylBands = single ? null : trackBandsGradient(albumTracks);
  const songBand = song ? songBandGradient(song.of, song.track) : null;
  const songName = song
    ? `track ${song.track} of ${song.of}, ${song.title}`
    : null;
  /* The player counts in fractions of its video; the record in fractions of
     the album. The same on a whole-album day; on a song day the video is one
     band of the album (lib/tonearm.js). */
  const toAlbum = (p) => (song ? songToAlbum(song, p) : p);
  /* The tonearm follows playback (lib/tonearm.js). Written straight to a
     custom property on every 500ms tick rather than held in state: this
     component renders every game on the page, and re-rendering all of it
     twice a second to move one arm would be the expensive way round. */
  const tonearmRef = useRef(null);
  const setArmAngle = (angle) =>
    tonearmRef.current?.style.setProperty("--arm-angle", `${angle}deg`);
  const moveTonearm = (progress) => {
    // The hand wins while it holds the arm; the next tick after it lets go
    // carries on from wherever it put the needle down
    if (!armDragRef.current) setArmAngle(armAngle(toAlbum(progress)));
  };

  /* 🎯 The record as the controls. AlbumPlayback hands over drop / lift /
     stop through playbackRef; the grooves and the arm call them.

     A click on the grooves drops the needle there — its distance from the
     spindle is how far through the album it is (lib/tonearm.js). The label
     still spins the record, the old easter egg, and so does any click while
     the record is in its sleeve or the player is not ready — and, on a song
     day, a click well off that song's band, where there is nothing to play.
     Near it counts: the band is a few pixels wide, so the hand aims at a
     target a fingertip or a mouse can hit, spread across the song
     (songTarget, lib/tonearm.js). */
  const playbackRef = useRef(null);
  // The width a hand can aim at, in radii of the record: a fingertip's on a
  // touch screen, a mouse pointer's otherwise
  const aimWidth = (e) => {
    // From the native event: React's click carries no pointerType
    const type = e.nativeEvent?.pointerType;
    const touch = type
      ? type !== "mouse"
      : window.matchMedia?.("(pointer: coarse)").matches;
    const radius = (vinylRef.current?.offsetWidth || 2) / 2;
    return (touch ? AIM_PX.touch : AIM_PX.mouse) / radius;
  };
  const dropNeedleAt = (e) => {
    const control = playbackRef.current;
    const el = vinylRef.current;
    if (!hasDeck || !onDeck || !control?.ready || !el || e.detail === 0) {
      return false;
    }
    // The bounding box of a turning disc grows, but its centre stays put
    const box = el.getBoundingClientRect();
    const r =
      Math.hypot(
        e.clientX - (box.left + box.width / 2),
        e.clientY - (box.top + box.height / 2),
      ) /
      (el.offsetWidth / 2);
    if (r < LABEL_EDGE || r > 1) return false;
    if (song) {
      const aim = aimWidth(e);
      if (!onSongTarget(song, r, aim)) return false;
      const fraction = songAtRadius(song, r, aim);
      setArmAngle(armAngle(songToAlbum(song, fraction)));
      control.drop(fraction);
      return true;
    }
    const progress = progressAtRadius(r);
    setArmAngle(armAngle(progress));
    control.drop(progress);
    return true;
  };

  /* The arm in the hand. Picking it up lifts the needle (pauses); it follows
     the pointer between its rest and the last song; letting go on the record
     drops the needle there, and letting go off it — back on the rest — stops
     the record, as lifting the arm off does. Picked up from the rest with the
     record in its sleeve, it can be put straight down on the platter to
     start the album from that point. `armHeld` keeps it where it was let go
     for the moment before the player reports PLAYING, rather than swinging
     home and back. On a song day it moves freely too and is let down in the
     song's band: picked up off the record, moved through the song by as far
     as the hand moved it across the song's target, so a tap puts it back
     where it was; picked up from the rest, where a click would play
     (songLetGo, lib/tonearm.js). */
  const armDragRef = useRef(null);
  const [armDragging, setArmDragging] = useState(false);
  const [armHeld, setArmHeld] = useState(false);
  // How long a needle put down by hand waits for the player to start
  const ARM_WAIT_MS = 4000;
  useEffect(() => {
    if (!armHeld) return undefined;
    if (deck !== "off") {
      setArmHeld(false);
      return undefined;
    }
    // A drop the player never starts (blocked, failed) lets the arm go home
    const t = setTimeout(() => setArmHeld(false), ARM_WAIT_MS);
    return () => clearTimeout(t);
  }, [armHeld, deck]);
  /* Lifting the arm stops the music, not the motor: picked up off a turning
     record, the platter keeps turning in the hand and until the needle is
     back down and playing — rather than winding down and up again around
     every scrub. Let go off the record, cancelled, or a drop the player
     never starts, and it winds down. */
  const [armSpin, setArmSpin] = useState(false);
  useEffect(() => {
    if (!armSpin || armDragging) return undefined;
    if (deck === "playing") {
      setArmSpin(false);
      return undefined;
    }
    const t = setTimeout(() => setArmSpin(false), ARM_WAIT_MS);
    return () => clearTimeout(t);
  }, [armSpin, armDragging, deck]);

  const armGrab = (e) => {
    const control = playbackRef.current;
    const arm = tonearmRef.current;
    const base = arm?.querySelector(".tonearm-base");
    if (!control?.ready || !base) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const b = base.getBoundingClientRect();
    const wasOnDeck = deck !== "off";
    // Where it is now, so a tap without a move puts it back down there
    const angle = wasOnDeck
      ? parseFloat(getComputedStyle(arm).getPropertyValue("--arm-angle"))
      : REST_ANGLE;
    armDragRef.current = {
      px: b.left + b.width / 2,
      py: b.top + b.height / 2,
      wasOnDeck,
      angle,
      // And where it was picked up, for a drag the browser cancels
      start: angle,
      // On a song day, the point of the song it was lifted from
      from:
        song && wasOnDeck ? albumToSong(song, progressAtAngle(angle)) : null,
    };
    control.lift();
    setArmHeld(false);
    setArmSpin(recordTurns(deck, plays));
    setArmDragging(true);
  };
  const armMove = (e) => {
    const drag = armDragRef.current;
    if (!drag) return;
    drag.angle = clampDragAngle(
      angleToward(e.clientX - drag.px, e.clientY - drag.py),
    );
    setArmAngle(drag.angle);
  };
  const armRelease = (e) => {
    const drag = armDragRef.current;
    armDragRef.current = null;
    if (!drag) return;
    setArmDragging(false);
    const control = playbackRef.current;
    if (onRecord(drag.angle)) {
      const fraction = song
        ? songLetGo(
            song,
            radiusAtAngle(drag.angle),
            aimWidth(e),
            drag.from,
            radiusAtAngle(drag.start),
          )
        : progressAtAngle(drag.angle);
      if (song) setArmAngle(armAngle(songToAlbum(song, fraction)));
      /* Held until the record starts under it whenever the deck is off now,
         not only when it was at the grab: an arm picked up in the run-out
         and held past its end found the deck off when let go, and swung
         toward its rest and back before the player started. */
      if (!drag.wasOnDeck || deck === "off") setArmHeld(true);
      control?.drop(fraction);
    } else {
      setArmSpin(false);
      if (drag.wasOnDeck) control?.stop();
    }
  };
  /* A drag the browser takes back — a phone's system gesture, a call coming
     in — is not a hand letting go. Treated as one, an arm caught off the
     record pressed Stop and forgot the needle and the listening toward a
     full play. It goes back where it was picked up instead, the record
     paused there. */
  const armCancel = () => {
    const drag = armDragRef.current;
    armDragRef.current = null;
    if (!drag) return;
    setArmDragging(false);
    setArmSpin(false);
    if (drag.wasOnDeck) setArmAngle(drag.start);
  };

  /* 💿 Heard all the way through: when an album ends having actually been
     listened to (lib/needle.js), the run-out etching on side A appears and
     the album joins this browser's private tally. An album already heard
     through shows its etching from the start. Whole albums only: one song
     heard out is not the album heard through. */
  const albumIdentity = `${album.artist}::${album.title}`;
  const [fullPlay, setFullPlay] = useState(null);
  useEffect(() => {
    const list = readFullPlays();
    if (wholeAlbum && list.includes(albumIdentity)) {
      setFullPlay({ count: list.length });
    }
  }, [albumIdentity, wholeAlbum]);
  const handlePlayedThrough = (heard) => {
    if (heard && wholeAlbum) {
      setFullPlay({ count: recordFullPlay(albumIdentity) });
    }
  };

  const rampRef = useRef(null);
  const putAwayRef = useRef(null);

  useEffect(() => {
    const el = vinylRef.current;
    cancelAnimationFrame(rampRef.current);
    /* A put-away still sliding home is a script animation, and those outrank
       CSS ones — left running, it dragged a record the visitor had just
       pressed Play on back toward the sleeve for the rest of its 450ms. */
    putAwayRef.current?.cancel();
    putAwayRef.current = null;
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const spin = () =>
      el?.getAnimations?.().find((a) => a.animationName === "vinylPlay");

    // Ramps start from the rate the platter is actually at, so pressing Play
    // halfway through a spin-down picks the speed up rather than jumping it.
    const ramp = (to, ms, done) => {
      const from = spin()?.playbackRate ?? (to > 0 ? 0.2 : 1);
      const start = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - start) / ms);
        // ease-out: quick at first and settling at the end, like a platter
        const rate = from + (to - from) * (1 - (1 - t) * (1 - t));
        spin()?.updatePlaybackRate(Math.max(rate, 0.01));
        if (t < 1) rampRef.current = requestAnimationFrame(step);
        else done?.();
      };
      rampRef.current = requestAnimationFrame(step);
    };

    /* Back into the sleeve. Explicit rather than left to the transform
       transition: removing the running animation and the on-deck class in the
       same commit did not transition at all in Chrome — it snapped 40px home,
       measured. Starting from the live transform also unwinds whatever angle
       the platter stopped at, so the label comes home upright. A script
       animation is not covered by the site's reduced-motion rule, so that
       preference is checked here by hand. */
    const putAway = () => {
      const from = el ? getComputedStyle(el).transform : "none";
      setOnDeck(false);
      if (el?.animate && !reduce && from !== "none") {
        putAwayRef.current = el.animate(
          [{ transform: from }, { transform: "none" }],
          { duration: 450, easing: "ease-in-out" },
        );
      }
    };

    /* In the run-out after the last song the record is still turning. Only
       an album has one: at the end of a song or a single the platter winds
       down under a lifted needle (below), rather than turning on in silence
       with the needle parked on the next song's edge (adversarial review,
       2026-10-13). */
    if (armSpin || recordTurns(deck, plays)) {
      setOnDeck(true);
      setTurning(true);
      ramp(1, 500);
    } else if (turning) {
      // Paused or stopped mid-spin: wind down first, on the deck
      /* The rate is left where the spin-down ends. Resetting it to 1 here
         meant the next Play read 1 as its starting speed and "wound up" from
         full speed to full speed — a jump, on every resume. A put-away
         discards the animation anyway, so nothing else needs it reset. */
      ramp(0, 900, () => {
        setTurning(false);
        if (deck === "off") putAway();
      });
    } else if (deck === "paused") {
      // Paused without ever turning: a needle remembered from earlier today
      // (lib/needle.js) puts the record back on the platter, still
      setOnDeck(true);
    } else if (deck === "off" && onDeck) {
      putAway();
    }
    return () => cancelAnimationFrame(rampRef.current);
    // `turning` and `onDeck` are read, never triggers: the ramp flips them
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deck, armSpin]);
  /* Which face the album hero wears. Read on mount rather than during render:
     the server has no localStorage, and guessing here is how you get a
     hydration mismatch. "album" is the default and the fallback. */
  const [albumView, setAlbumView] = useState("album");
  useEffect(() => {
    try {
      /* "player" was a third view — the Club Player — and it is gone. Anyone
         still carrying it in storage falls through to the album, which now
         does the one thing that view uniquely did. */
      if (localStorage.getItem("aotd_album_view") === "webamp") {
        setAlbumView("webamp");
      }
    } catch {
      // Private mode: the default view is a perfectly good answer
    }
  }, []);

  const chooseAlbumView = (value) => {
    setAlbumView(value);
    try {
      localStorage.setItem("aotd_album_view", value);
    } catch {
      // Preference lost, view still switched for this session
    }
  };
  const [estHover, setEstHover] = useState(false);
  const [forumSig, setForumSig] = useState("");
  const [taglineIdx, setTaglineIdx] = useState(0);
  const [eggToast, setEggToast] = useState(null);

  const konamiRef = useRef([]);
  const spinTimerRef = useRef(null);
  const pageTitleRef = useRef(null);
  const lastSpinAtRef = useRef(0);

  // 🎂 Round-number album birthday (UTC year on server and client alike)
  const albumAge = new Date().getUTCFullYear() - album.year;
  const isAlbumBirthday = albumAge > 0 && albumAge % 5 === 0;

  /* 🌀 What the record wears on a day with nothing to play (lib/record-art.js):
     a zoetrope, a spiral or a picture disc, taking turns by date, the first
     two in a changing ink. Never on a turntable day — that record is busy
     being played. The picture disc needs a cover that loaded, and gives way
     on an anniversary, whose coloured vinyl it would hide. */
  const art = album.youtubeId ? null : recordArt(album.key);
  const artPattern =
    art?.pattern === "picture" && (!album.image || imgError || isAlbumBirthday)
      ? "zoetrope"
      : art?.pattern;
  const artHint = {
    zoetrope: "a zoetrope disc: spin it and it comes alive — ",
    spiral: "an op-art disc — ",
    picture: "a picture disc — ",
  }[artPattern];

  const spinVinyl = () => {
    // ⌁ The Runout Groove — spin it again while it's still turning and you
    // flip the record, revealing the matrix etching scratched into the runout.
    const now = Date.now();
    const isFlip = now - lastSpinAtRef.current < 400;
    lastSpinAtRef.current = now;

    setVinylSpinning(true);
    setVinylFlipped(isFlip);
    // "Now spinning" tab title while the record turns
    if (pageTitleRef.current === null) pageTitleRef.current = document.title;
    document.title = `▶ ${album.title} — now spinning`;
    clearTimeout(spinTimerRef.current);
    spinTimerRef.current = setTimeout(() => {
      setVinylSpinning(false);
      setVinylFlipped(false);
      restoreTitle(pageTitleRef);
    }, 3000);

    if (isFlip) {
      // The flip is the same gesture continued, not a second spin — counting it
      // would make the 33⅓ Club farmable by double-clicking.
      if (!localStorage.getItem("aotd_runout_seen")) {
        localStorage.setItem("aotd_runout_seen", "1");
        setEggToast(
          "💿 You flipped it. Side B is where the album stops performing.",
        );
        setTimeout(() => setEggToast(null), 5000);
      }
      return;
    }

    // The 33⅓ Club — 33 lifetime spins earns an induction
    const spins =
      parseInt(localStorage.getItem("aotd_vinyl_spins") || "0", 10) + 1;
    localStorage.setItem("aotd_vinyl_spins", String(spins));
    if (spins === 33) {
      fireConfetti({ particleCount: 120, spread: 100 });
      setEggToast(
        "💿 33 spins — welcome to the 33⅓ RPM Club. Membership is permanent.",
      );
      setTimeout(() => setEggToast(null), 5000);
    }
  };

  // Deterministic per album, so a record always carries the same scratch and a
  // regular slowly learns them.
  const etchingSeed = album.year + album.title.length + album.artist.length;
  const runoutEtching = RUNOUT_ETCHINGS[etchingSeed % RUNOUT_ETCHINGS.length];
  // Side A's run-out, found by hearing the album through: a different
  // scratch from side B's, since each side of a real record has its own
  const sideAEtching =
    RUNOUT_ETCHINGS[(etchingSeed + 3) % RUNOUT_ETCHINGS.length];

  const todayKey = getTodayKey();

  // Tomorrow's album for the teaser (genre only) — decided on the server

  // Personal stats — recompute when allDone changes to capture latest data,
  // and when the album is heard through, so "Your Stats" agrees with the
  // run-out etching's count rather than lagging it until a reload
  const personalStats = useMemo(() => {
    if (typeof window === "undefined") return null;
    return computePersonalStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allDone, fullPlay]);

  /* Reload at UTC midnight so a long-open tab rolls to the new day cleanly.
     Fixes the whole stale-memo class: album, puzzle/pair, gameType and the
     localStorage keys all re-derive together instead of drifting apart.

     Not while something is playing: midnight UTC is early evening in America,
     and the reload cut the record off mid-song. Then the day is over but the
     page waits for Stop, the end of the record, or the button. The activities
     come down while it waits, because a vote cast now would be filed under the
     new day's album. Once waiting, a pause holds it for a while longer
     (lib/day-over.js); a record already paused at midnight does not. */
  const webampRef = useRef(null);
  const [dayOver, setDayOver] = useState(false);
  const playback = useEffectEvent(() => {
    if (albumView === "webamp") {
      const status = webampRef.current?.getMediaStatus?.();
      if (status === "PLAYING") return "playing";
      return status === "PAUSED" ? "paused" : "stopped";
    }
    if (deck === "off") return "stopped";
    return deck === "paused" && !playbackRef.current?.listening?.()
      ? "paused"
      : "playing";
  });
  const endDay = useEffectEvent(() => {
    if (playback() === "playing") setDayOver(true);
    else window.location.reload();
  });
  useEffect(() => {
    const now = new Date();
    const msToMidnight =
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) -
      now.getTime();
    const t = setTimeout(() => endDay(), msToMidnight + 1500);
    return () => clearTimeout(t);
  }, []);
  // The record being put away turns the page at once...
  useEffect(() => {
    if (dayOver && albumView !== "webamp" && deck === "off")
      window.location.reload();
  }, [dayOver, albumView, deck]);
  // ...but Webamp announces nothing, and a pause has to run out, so ask
  useEffect(() => {
    if (!dayOver) return undefined;
    const turn = pageTurner();
    const t = setInterval(() => {
      if (turn(playback(), Date.now())) window.location.reload();
    }, CHECK_MS);
    return () => clearInterval(t);
  }, [dayOver]);

  // Never on the server's HTML, which cannot know
  const storageBlocked = useSyncExternalStore(
    neverChanges,
    () => isTemporary(window.localStorage),
    () => false,
  );

  useEffect(() => {
    // Visit rank tracking
    incrementVisitCount(todayKey);
    setVisitRank(getVisitRank());

    // Random forum signature
    setForumSig(FORUM_SIGS[Math.floor(Math.random() * FORUM_SIGS.length)]);

    // Konami code listener
    const handleKey = (e) => {
      konamiRef.current.push(e.key);
      konamiRef.current = konamiRef.current.slice(-KONAMI_CODE.length);
      if (konamiRef.current.join(",") === KONAMI_CODE.join(",")) {
        setKonamiTriggered(true);
        fireConfetti({ particleCount: 200, spread: 160, origin: { y: 0.3 } });
        setTimeout(
          () =>
            fireConfetti({
              particleCount: 100,
              spread: 120,
              origin: { y: 0.5 },
            }),
          300,
        );
        setTimeout(() => setKonamiTriggered(false), 5000);
      }
    };
    window.addEventListener("keydown", handleKey);

    // Check streak
    const oldStreak = getStreak();
    const s = updateStreak(todayKey);
    setStreak(s.count);
    setBestStreak(s.best || s.count);

    // Welcome-back detection: user was away > 1 day and had a previous streak
    if (
      s.count === 1 &&
      oldStreak.lastDate &&
      oldStreak.lastDate !== todayKey &&
      (oldStreak.best || oldStreak.count) > 1 &&
      !sessionStorage.getItem("aotd_welcome_back_dismissed")
    ) {
      const last = new Date(oldStreak.lastDate + "T00:00:00");
      const today = new Date(todayKey + "T00:00:00");
      const daysAway = Math.round((today - last) / 86400000);
      if (daysAway > 1) {
        greeting = {
          dayKey: todayKey,
          daysAway,
          bestStreak: s.best || oldStreak.best || oldStreak.count,
        };
      }
    }
    if (greeting?.dayKey === todayKey) setWelcomeBack(greeting);

    // Check if all activities completed (check all game type keys)
    const checkDone = () => {
      const rated = localStorage.getItem(`aotd_rated_${todayKey}`);
      const vibed = localStorage.getItem(`aotd_vibed_${todayKey}`);
      let guessDone = false;
      for (const gk of ["guess", "cover", "heardle", "lyric", "scramble"]) {
        const raw = localStorage.getItem(`aotd_${gk}_${todayKey}`);
        if (raw) {
          try {
            if (JSON.parse(raw).gameOver === true) {
              guessDone = true;
              break;
            }
          } catch {}
        }
      }
      const done = !!rated && !!vibed && guessDone;
      setAllDone((prev) => (prev === done ? prev : done));
    };
    checkDone();

    // Listen for activity completions instead of blind polling
    const onActivity = () => checkDone();
    window.addEventListener("aotd-activity", onActivity);
    // Fallback poll for edge cases (tab regain focus, etc.)
    const interval = setInterval(checkDone, 10000);

    // 💿 Still Spinning — tab away and the club keeps playing without you.
    // Text only, so it lands the same for reduced-motion and screen-reader
    // users. The line is fixed for the day so it reads as the room's state
    // rather than a slot machine.
    let awaySince = 0;
    const onVisibility = () => {
      if (document.hidden) {
        // A pending spin-restore would otherwise clobber the hidden title.
        // Both vinyl states have to go: that timer is the only thing that
        // clears `vinylFlipped`, so cancelling it while a Runout Groove flip is
        // showing would strand the etching on screen until the next click.
        clearTimeout(spinTimerRef.current);
        setVinylSpinning(false);
        setVinylFlipped(false);
        if (pageTitleRef.current === null)
          pageTitleRef.current = document.title;
        awaySince = Date.now();
        document.title = AWAY_TITLES[getDayOfYear() % AWAY_TITLES.length];
      } else {
        restoreTitle(pageTitleRef);
        const awayMs = awaySince ? Date.now() - awaySince : 0;
        awaySince = 0;
        // Only for a real listening-length absence, and only ever once
        if (awayMs >= 15 * 60000 && !localStorage.getItem("aotd_away_seen")) {
          localStorage.setItem("aotd_away_seen", "1");
          setEggToast(
            `You were gone ${Math.round(awayMs / 60000)} minutes. The needle rode the locked groove the whole time. No judgement.`,
          );
          setTimeout(() => setEggToast(null), 6000);
        }
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      clearInterval(interval);
      window.removeEventListener("aotd-activity", onActivity);
      window.removeEventListener("keydown", handleKey);
      document.removeEventListener("visibilitychange", onVisibility);
      // Never leave a borrowed title behind on unmount — but only ever one
      // that is actually showing, or navigating between tabs would restore the
      // title of the tab being left.
      restoreTitle(pageTitleRef);
    };
  }, [todayKey]);

  // Milestone celebration when daily wrap-up triggers
  useEffect(() => {
    if (!allDone || streak < 3) return;
    const milestone = STREAK_MILESTONES_DESC.find((m) => streak >= m.at);
    if (!milestone) return;
    const celebrated = getCelebratedMilestones();
    if (celebrated.includes(milestone.at)) {
      // Already celebrated — still show message, no confetti
      setActiveMilestone(milestone);
      return;
    }
    // First time hitting this milestone!
    setActiveMilestone(milestone);
    markMilestoneCelebrated(milestone.at);
    fireConfetti({ particleCount: 200, spread: 140, origin: { y: 0.4 } });
    setTimeout(() => {
      fireConfetti({ particleCount: 120, spread: 100, origin: { y: 0.5 } });
    }, 400);
  }, [allDone, streak]);

  const accentColor = isLightColor(album.color) ? "#2a4570" : album.color;
  const gameType = useMemo(() => getGameType(), []);

  // Server-chosen picks for every game, read through useDailyPicks()
  const dailyPicks = useMemo(
    () => ({ ...picks, yesterdayAlbum, archiveAlbums }),
    [picks, yesterdayAlbum, archiveAlbums],
  );

  return (
    <DailyPicksContext.Provider value={dailyPicks}>
      <a href="#page-content" className="sr-only">
        Skip to main content
      </a>
      {/* Banner */}
      <div className="banner">
        <div className="banner-inner">
          <div
            className="banner-est"
            onMouseEnter={() => setEstHover(true)}
            onMouseLeave={() => setEstHover(false)}
            title="Or is it?"
          >
            {estHover ? "♫ just kidding, est. 2025 ♫" : "♫ EST. 2004 ♫"}
          </div>
          <h1 className="banner-title">💿 Album Of The Day Club 💿</h1>
          <div
            className="banner-tagline"
            role="button"
            tabIndex={0}
            title="Click for an alternate motto"
            onClick={() =>
              setTaglineIdx((i) => (i + 1) % SECRET_TAGLINES.length)
            }
            onKeyDown={(e) => {
              // Space activates a native button; a role="button" has to do it
              // by hand, and must preventDefault or the page scrolls too.
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setTaglineIdx((i) => (i + 1) % SECRET_TAGLINES.length);
              }
            }}
          >
            {SECRET_TAGLINES[taglineIdx]}
          </div>
        </div>
        {/* Links, not buttons. Each tab is a URL (app/sections.js), so these
            can be opened in a new tab, copied, and followed by a crawler —
            none of which a button could do. aria-current is what tells a
            screen reader which one you are on now that "active" is a route
            rather than a pressed state. Next scrolls to top on navigation, so
            the old manual scrollTo went with the button.

            `prefetch={false}`, and explicitly rather than by omission —
            omitting the prop leaves Link on its default, which still prefetches
            links in the viewport. It was set to true here on the theory that it
            made a tab click free, and measuring proved otherwise: every page
            load fired five prefetch requests, one per other tab, and each came
            back ~235 bytes against a 54KB document — these routes are
            force-dynamic with no loading boundary, so there is nothing for a
            prefetch to usefully fill. The click issued its own RSC request
            regardless. Turning it off drops one per other tab on every visit, costs
            the click nothing. (The earlier claim that clicks made no request
            came from resource timing, which does not record them; the browser's
            own network log does.) */}
        <nav className="nav" aria-label="Sections">
          {SECTIONS.map((item) => (
            <Link
              key={item.key}
              href={item.path}
              prefetch={false}
              className={`nav-item ${activeSection === item.key ? "active" : ""}`}
              aria-current={activeSection === item.key ? "page" : undefined}
            >
              <i className={item.icon} aria-hidden="true" /> {item.label}
            </Link>
          ))}
        </nav>
      </div>

      {/* Konami easter egg */}
      {konamiTriggered && (
        <div className="konami-banner">
          You found the secret code! You are a true music nerd.
        </div>
      )}

      {/* Easter-egg toast (33⅓ Club and friends) */}
      {eggToast && (
        <div className="konami-banner" role="status">
          {eggToast}
        </div>
      )}

      {/* Info bar */}
      <div className="info-bar">
        <span>
          <i className="hn hn-calender" aria-hidden="true" /> {dateString}
        </span>
        {streak > 0 && (
          <span className="streak-badge">
            {streak >= 3 ? "\ud83d\udd25" : "\ud83d\udcc5"} <b>{streak}</b>-day
            streak{bestStreak > streak ? ` (best: ${bestStreak})` : ""}
          </span>
        )}
        {visitRank && (
          <span
            className="rank-badge"
            title={`${visitRank.count} days visited`}
          >
            {visitRank.icon} {visitRank.label}
            {visitRank.nextRank && (
              <span className="rank-progress">
                <span className="rank-progress-bar">
                  <span
                    className="rank-progress-fill"
                    style={{
                      transform: `scaleX(${visitRank.progress})`,
                    }}
                  />
                </span>
                <span className="rank-progress-text">
                  {/* Name the next rank. The icon alone read as "1/3 to 🌱",
                      which does not say what you are working towards. */}
                  {visitRank.count}/{visitRank.nextRank.min} to{" "}
                  {visitRank.nextRank.icon} {visitRank.nextRank.label}
                </span>
              </span>
            )}
          </span>
        )}
        <ThemePicker />
      </div>

      {/* A real landmark, not a div with an id. The skip link worked either way,
          but landmark navigation found only the nav — a screen reader had no
          "main" to jump to on any of the routes. */}
      <main
        className="content"
        id="main-content"
        style={{
          "--accent-color": accentColor,
          "--accent-light": `${accentColor}30`,
        }}
      >
        {rails}
        {/* Where "Skip to main content" lands: past the margin rails, which
            come first in <main> and are ten tab stops of parody */}
        <span id="page-content" />
        {storageBlocked && (
          <ActivityStatusNote>
            Your browser is blocking site data. The club still works, but your
            votes, games and streak are forgotten when this page reloads or
            closes.
          </ActivityStatusNote>
        )}
        {activeSection === "home" && (
          <>
            {/* Marquee */}
            <div className="marquee-bar" aria-hidden="true">
              <div className="marquee-track">
                <span className="marquee-text">{getMarqueeMessage(album)}</span>
              </div>
            </div>
            <p className="sr-only">{getMarqueeMessage(album)}</p>

            {/* Welcome-back banner */}
            {welcomeBack && (
              <div className="welcome-back-banner" role="status">
                <span>
                  Welcome back! You were away for {welcomeBack.daysAway} day
                  {welcomeBack.daysAway > 1 ? "s" : ""}. Your best streak was{" "}
                  {welcomeBack.bestStreak} 🔥 — let&apos;s start a new one!
                </span>
                <button
                  className="welcome-back-dismiss"
                  onClick={() => {
                    sessionStorage.setItem("aotd_welcome_back_dismissed", "1");
                    greeting = null;
                    setWelcomeBack(null);
                  }}
                  aria-label="Dismiss welcome back message"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Album of the Day */}
            <div className="panel">
              <div className="panel-header">
                <h2 className="panel-title">
                  <i className="hn hn-music" aria-hidden="true" /> TODAY&apos;S
                  ALBUM — {dateString.toUpperCase()}
                </h2>
                <span className="album-view-picker">
                  <label htmlFor="album-view">View</label>
                  <select
                    id="album-view"
                    className="theme-select"
                    value={albumView}
                    onChange={(e) => chooseAlbumView(e.target.value)}
                  >
                    <option value="album">Album</option>
                    <option value="webamp">Webamp</option>
                  </select>
                </span>
              </div>
              {albumView === "webamp" ? (
                <WebampView
                  album={album}
                  controlRef={webampRef}
                  onClose={() => chooseAlbumView("album")}
                />
              ) : (
                <div
                  className={`album-display${
                    hasDeck ? " has-deck" : artPattern ? " has-art" : ""
                  }`}
                  style={{ "--album-wash": album.color }}
                >
                  <div
                    className="album-cover-wrap"
                    style={hasDeck ? DECK_VARS : undefined}
                  >
                    {/* The deck the record plays on, beside the sleeve, on
                        every day something can play (lib/tonearm.js). */}
                    {hasDeck && (
                      <span className="turntable" aria-hidden="true">
                        <span className="turntable-plinth" />
                        <span className="turntable-platter" />
                      </span>
                    )}
                    <div
                      className="album-cover"
                      style={{
                        background: album.image
                          ? "#1a1a1a"
                          : `linear-gradient(145deg, ${album.color}, ${album.color}cc)`,
                      }}
                    >
                      {album.image && !imgError ? (
                        <img
                          src={album.image}
                          alt={`${album.title} by ${album.artist}`}
                          loading="eager"
                          onError={() => setImgError(true)}
                        />
                      ) : (
                        <span className="cover-emoji">{album.cover}</span>
                      )}
                    </div>
                    <div
                      ref={vinylRef}
                      className={`vinyl-disc${vinylIntro ? " vinyl-intro" : ""}${
                        vinylSpinning ? " spinning" : ""
                      }${
                        vinylFlipped ? " flipped" : ""
                      }${onDeck ? " on-deck" : ""}${turning ? " turning" : ""}${
                        isAlbumBirthday ? " anniversary" : ""
                      }${artPattern ? ` art-${artPattern}` : ""}`}
                      role="button"
                      tabIndex={0}
                      aria-label="Spin the vinyl record"
                      onClick={(e) => {
                        if (!dropNeedleAt(e)) spinVinyl();
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          spinVinyl();
                        }
                      }}
                      /* An anniversary pressing: in a round-number year the
                         record comes in coloured vinyl, the album's own
                         accent colour — the same year-based rule as the
                         "turns N this year" badge beside it. */
                      style={{
                        cursor: "pointer",
                        ...(isAlbumBirthday
                          ? { "--vinyl-press": album.color }
                          : null),
                      }}
                      title={`${
                        isAlbumBirthday
                          ? `${albumAge}th-anniversary pressing · `
                          : ""
                      }${artHint ?? ""}${
                        vinylBands
                          ? `${albumTracks} songs, a gap between each — `
                          : ""
                      }${songName ? `${songName}, lit — ` : ""}${
                        onDeck && hasDeck
                          ? song
                            ? "click its groove to drop the needle there, the label to spin"
                            : "click the grooves to drop the needle there, the label to spin"
                          : "click to spin!"
                      }`.replace(/^./, (c) => c.toUpperCase())}
                    >
                      {/* On a day with nothing to play, the pattern pressed
                          into the record (lib/record-art.js) — under the
                          song rings, which still show the tracklist. */}
                      {artPattern === "picture" ? (
                        <span
                          className="vinyl-art vinyl-art-picture"
                          aria-hidden="true"
                          style={{ backgroundImage: `url("${album.image}")` }}
                        />
                      ) : artPattern ? (
                        <svg
                          className="vinyl-art"
                          viewBox="-100 -100 200 200"
                          aria-hidden="true"
                          style={{
                            "--vinyl-ink": `var(--vinyl-ink-${art.ink})`,
                          }}
                        >
                          {artPattern === "zoetrope" ? (
                            ZOETROPE_FRAMES.map((f, i) => (
                              <circle key={i} cx={f.cx} cy={f.cy} r={f.r} />
                            ))
                          ) : (
                            <path d={SPIRAL_PATH} />
                          )}
                        </svg>
                      ) : null}
                      {/* The gaps between today's songs, one ring each, as a
                          real LP shows them (lib/vinyl-bands.js). Absent when
                          the track count is unknown: no ring beats a wrong one. */}
                      {vinylBands && (
                        <span
                          className="vinyl-bands"
                          aria-hidden="true"
                          style={{ backgroundImage: vinylBands }}
                        />
                      )}
                      {/* On a song day, that song's band, lit: the only
                          groove the needle plays (lib/song-videos.js). */}
                      {songBand && (
                        <span
                          className="vinyl-song"
                          aria-hidden="true"
                          style={{ backgroundImage: songBand }}
                        />
                      )}
                      {/* The label. Grooves are concentric, so a bare disc
                          looks identical at every angle and a spin is barely
                          visible; the label is what the eye reads as turning —
                          and it puts today's record on the record. A picture
                          disc is all cover already, so its label is bare. */}
                      <span
                        className="vinyl-label"
                        aria-hidden="true"
                        style={
                          artPattern === "picture"
                            ? undefined
                            : {
                                backgroundColor: album.color,
                                backgroundImage:
                                  album.image && !imgError
                                    ? `url("${album.image}")`
                                    : undefined,
                              }
                        }
                      />
                    </div>
                    {/* The tonearm, on turntable days: parked on the deck, on
                        the record from Play, creeping toward the label as
                        the album goes on, lifted on Pause, in the run-out
                        at the end and home on Stop (lib/tonearm.js). On a
                        song day it crosses only that song's band, and on a
                        single the whole groove; either way it lifts where
                        the music ends, as the platter winds down — the
                        run-out belongs to an album played through. The grip
                        is pointer-only on purpose — the seek bar is the
                        keyboard's way to do the same thing. */}
                    {hasDeck && (
                      <span
                        ref={tonearmRef}
                        className={armClasses({
                          deck,
                          plays,
                          dragging: armDragging,
                          held: armHeld,
                        })}
                        aria-hidden="true"
                      >
                        <span className="tonearm-base" />
                        <span className="tonearm-rest" />
                        <span className="tonearm-arm">
                          <span className="tonearm-head" />
                          <span
                            className="tonearm-grip"
                            title="Drag the arm onto the record"
                            onPointerDown={armGrab}
                            onPointerMove={armMove}
                            onPointerUp={armRelease}
                            onPointerCancel={armCancel}
                            onLostPointerCapture={armCancel}
                          />
                        </span>
                      </span>
                    )}
                  </div>
                  <div className="album-info">
                    <h2 className="album-title">{album.title}</h2>
                    <div className="album-artist">by {album.artist}</div>
                    {isAlbumBirthday && (
                      <div
                        className="album-birthday"
                        title="Round-number year!"
                      >
                        🎂 turns {albumAge} this year
                      </div>
                    )}
                    {vinylFlipped && (
                      <div className="runout-etching" role="status">
                        ⌁ RUNOUT · AOTD-{album.year}-B · &ldquo;{runoutEtching}
                        &rdquo;
                      </div>
                    )}
                    {fullPlay && !vinylFlipped && (
                      <div className="runout-etching" role="status">
                        ⌁ RUNOUT · AOTD-{album.year}-A · “{sideAEtching}”
                        <span className="runout-heard">
                          heard all the way through · {fullPlay.count} album
                          {fullPlay.count === 1 ? "" : "s"} so far
                        </span>
                      </div>
                    )}
                    <table className="info-table">
                      <tbody>
                        {[
                          ["Year", album.year],
                          ["Genre", album.genre],
                        ].map(([label, val], i) => (
                          <tr key={i}>
                            <td>{label}</td>
                            <td>{val}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <AlbumPlayback
                      album={album}
                      song={song}
                      onDeckChange={setDeck}
                      onProgress={moveTonearm}
                      onPlayedThrough={handlePlayedThrough}
                      controlRef={playbackRef}
                    />
                  </div>
                </div>
              )}
            </div>

            {dayOver ? (
              <ActivityStatusNote>
                It&apos;s past midnight UTC and there&apos;s a new album. The
                page turns over when this one stops, or after{" "}
                {PAUSE_HOLD_MINUTES} minutes on pause.{" "}
                <button
                  type="button"
                  className="results-pending-retry"
                  onClick={() => window.location.reload()}
                >
                  Go to the new album
                </button>
              </ActivityStatusNote>
            ) : (
              <>
                {/* The three activities come first: they are what the site is for,
                and the intro line below promises them. They used to sit after
                the poll, the matchup, the taste test and both teasers, which
                put Rate & Reveal a screen and a half down and the daily puzzle
                past two full screens. */}
                <div className="activity-intro">
                  Three ways to join today &mdash; rate the album, pick your
                  vibes, or play today&apos;s puzzle.
                </div>

                <RateReveal albumKey={album.key} />
                <VibeCheck albumKey={album.key} />
                {gameType === "cover" ? (
                  <CoverChallenge />
                ) : gameType === "lyric" ? (
                  <LyricGame />
                ) : gameType === "heardle" ? (
                  <HeardleGame />
                ) : gameType === "scramble" ? (
                  <ScrambleGame />
                ) : (
                  <GuessGame />
                )}

                {/* Quick playlist poll */}
                <PlaylistPoll albumKey={album.key} />

                {/* Album vs Album matchup */}
                <VersusMatchup />

                {/* Blind Taste Test */}
                <BlindTasteTest />

                {/* Soundtrack Corner teaser */}
                <SoundtrackMini />

                {/* Cozy Vibes teaser — the game itself lives on its own tab so the
                home page doesn't carry a game iframe */}
                <CozyMini />

                {/* Yesterday's Recap */}
                <YesterdayRecap />

                {/* Daily wrap-up — shows after all activities completed */}
                {allDone && (
                  <div className="panel daily-wrap">
                    <div className="panel-header">
                      <h2 className="panel-title">
                        <i className="hn hn-star" aria-hidden="true" /> DAILY
                        WRAP-UP
                      </h2>
                    </div>
                    <div className="panel-body" style={{ textAlign: "center" }}>
                      <div className="wrap-streak">
                        {streak >= 3 ? "🔥" : "📅"} <strong>{streak}</strong>
                        -day streak
                        {bestStreak > streak && (
                          <span className="best-streak">
                            {" "}
                            (best: {bestStreak})
                          </span>
                        )}
                      </div>
                      <p
                        className={`wrap-message${activeMilestone ? " wrap-milestone" : ""}`}
                      >
                        {activeMilestone
                          ? `🏆 ${activeMilestone.msg}`
                          : streak >= 7
                            ? "Legendary listener! You're on fire."
                            : streak >= 3
                              ? "Nice streak going! Keep it up."
                              : "Come back tomorrow to start a streak!"}
                      </p>
                      {/* Enhanced tomorrow teaser */}
                      <div className="wrap-tomorrow enhanced">
                        <div className="tomorrow-cover">
                          {tomorrowAlbum.cover}
                        </div>
                        <div className="tomorrow-info">
                          <div className="tomorrow-label">
                            Tomorrow&apos;s Album
                          </div>
                          <div className="tomorrow-genre">
                            {tomorrowAlbum.genre} &middot;{" "}
                            {Math.floor(tomorrowAlbum.year / 10) * 10}s
                          </div>
                        </div>
                      </div>

                      {/* Countdown to next album */}
                      <NextAlbumCountdown />

                      {/* Personal stats */}
                      {personalStats &&
                        (personalStats.ratedCount > 0 ||
                          personalStats.fullPlays > 0) && (
                          <div className="wrap-stats">
                            <div className="wrap-stats-title">Your Stats</div>
                            <div className="wrap-stats-grid">
                              {personalStats.ratedCount > 0 && (
                                <span>
                                  Rated{" "}
                                  <strong>{personalStats.ratedCount}</strong>{" "}
                                  album
                                  {personalStats.ratedCount !== 1 ? "s" : ""}
                                  {personalStats.avgRating &&
                                    ` (avg ${personalStats.avgRating}/10)`}
                                </span>
                              )}
                              {personalStats.fullPlays > 0 && (
                                <span>
                                  Heard all the way through:{" "}
                                  <strong>{personalStats.fullPlays}</strong>{" "}
                                  album
                                  {personalStats.fullPlays !== 1 ? "s" : ""}
                                </span>
                              )}
                              {personalStats.puzzlesAttempted > 0 && (
                                <span>
                                  Puzzles solved:{" "}
                                  <strong>{personalStats.puzzlesSolved}</strong>{" "}
                                  of {personalStats.puzzlesAttempted} attempted
                                </span>
                              )}
                              {personalStats.favoriteVibe && (
                                <span>
                                  Favorite vibe:{" "}
                                  {personalStats.favoriteVibe.emoji}{" "}
                                  {personalStats.favoriteVibe.label} (chosen{" "}
                                  {personalStats.favoriteVibe.count}x)
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {activeSection === "cozy" && <CozyVibesSection />}
        {activeSection === "dead-air" && <DeadAirSection />}
        {activeSection === "archive" && <ArchiveSection />}
        {activeSection === "soundtrack" && (
          <SoundtrackCornerPanel album={album} />
        )}
        {activeSection === "stats" && <StatsSection />}
        {activeSection === "faq" && <FAQSection />}

        {/* Album + pixel icon carousel */}
        <div className="carousel-strip" aria-hidden="true">
          <div className="carousel-track">
            {ALBUMS.slice(0, 50).map((a, i) => (
              <React.Fragment key={i}>
                <span
                  className="carousel-item"
                  title={`${a.title} — ${a.artist}`}
                >
                  {a.cover}
                </span>
                {i < CAROUSEL_ICONS.length && (
                  <span
                    className="carousel-item carousel-icon"
                    title={CAROUSEL_ICONS[i].title}
                  >
                    <img
                      src={withBase(CAROUSEL_ICONS[i].src)}
                      alt=""
                      width={24}
                      height={24}
                      draggable={false}
                      loading="lazy"
                      decoding="async"
                      style={{
                        width: 24,
                        height: 24,
                        display: "block",
                        imageRendering: "pixelated",
                      }}
                    />
                  </span>
                )}
              </React.Fragment>
            ))}
            {ALBUMS.slice(0, 50).map((a, i) => (
              <React.Fragment key={`dup-${i}`}>
                <span
                  className="carousel-item"
                  title={`${a.title} — ${a.artist}`}
                >
                  {a.cover}
                </span>
                {i < CAROUSEL_ICONS.length && (
                  <span
                    className="carousel-item carousel-icon"
                    title={CAROUSEL_ICONS[i].title}
                  >
                    <img
                      src={withBase(CAROUSEL_ICONS[i].src)}
                      alt=""
                      width={24}
                      height={24}
                      draggable={false}
                      loading="lazy"
                      decoding="async"
                      style={{
                        width: 24,
                        height: 24,
                        display: "block",
                        imageRendering: "pixelated",
                      }}
                    />
                  </span>
                )}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="site-footer">
          <div className="footer-title">
            <i className="hn hn-music" aria-hidden="true" /> Album Of The Day
            Club <i className="hn hn-music" aria-hidden="true" />
          </div>
          Powered by AOTD Forum v4.0.0 · © 2004–2026
          <br />
          Running on ForumEngine™ · All times are UTC
          <br />
          <span className="footer-dim">
            <i className="hn hn-playlist" aria-hidden="true" /> {ALBUMS.length}{" "}
            albums in rotation · New album every day at midnight
          </span>
          <br />
          <span className="footer-dim">
            Pixel icons by{" "}
            <a
              href="https://pixeliconlibrary.com"
              target="_blank"
              rel="noopener noreferrer"
              className="footer-link"
            >
              HackerNoon
            </a>
            {" · "}
            <a
              href="https://www.streamlinehq.com/icons/pixel"
              target="_blank"
              rel="noopener noreferrer"
              className="footer-link"
            >
              Streamline
            </a>
          </span>
          {forumSig && (
            <>
              <br />
              <span className="forum-sig">{forumSig}</span>
            </>
          )}
        </div>
      </main>
    </DailyPicksContext.Provider>
  );
}
