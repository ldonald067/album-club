"use client";

import React, {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import AlbumSleeve from "./AlbumSleeve";
import { fireConfetti } from "./confetti";
import { useResultFocus } from "./use-result-focus";
import { getTodayKey } from "@/lib/albums";
import {
  NOTE_MAX,
  offerProjects,
  openScenes,
  placeAlbum,
  placementOn,
  projectKey,
  projectSpan,
  reactionTo,
  readProjects,
  saveProjects,
  scrapProject,
  startProject,
  writeNote,
} from "@/lib/scoring";
import { withBase } from "@/lib/base-path";
import { PICTURED, PROJECTS, scenePicture } from "@/lib/scoring-projects";
import { isTemporary } from "@/lib/storage-fallback";

/* Soundtrack Corner's activity: soundtrack a film, a game or a show, one album
   a day (lib/scoring.js has the rules, lib/scoring-projects.js the scenes).
   Built for one person: nothing here waits on another visitor, and nothing
   copies, exports or shares what they made (CLAUDE.md). */

const MEDIUM = {
  film: { icon: "🎬", label: "Film", finished: "A film in seven albums" },
  game: { icon: "🎮", label: "Game", finished: "A game in seven albums" },
  tv: { icon: "📺", label: "TV show", finished: "A season in seven albums" },
};

const NUMBERS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven"];
const scenesLeft = (count) =>
  `${NUMBERS[count]} ${count === 1 ? "scene" : "scenes"}`;

const DATES = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeZone: "UTC",
});
const asDate = (key) => new Date(`${key}T12:00:00Z`);

function listNames(names) {
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** The question over the board, narrowing as the scenes run out */
function askWhere(open, fresh) {
  if (fresh) {
    return "Pick a scene for it below. Tomorrow brings another album, and once one is in, it stays.";
  }
  if (open.length === 1) {
    return `This is the last one. It goes under ${open[0].name}, ready or not.`;
  }
  if (open.length <= 3) {
    return `Where does it go? Only ${listNames(open.map((scene) => scene.name))} are left.`;
  }
  return `Where does it go? ${scenesLeft(open.length)} to fill, and no moving it after.`;
}

/** Today's album, in every state of the page: it is what is being placed. */
function TodaysAlbum({ album, listenNow, children }) {
  return (
    <div className="score-today">
      <AlbumSleeve
        album={album}
        className="score-today-cover"
        loading="eager"
        alt=""
      />
      <div className="score-today-text">
        <div className="score-today-label">Today&apos;s album</div>
        <div className="score-today-name">
          <strong>{album.title}</strong> by {album.artist}
        </div>
        {children}
        <a
          href={listenNow.href}
          target="_blank"
          rel="noopener noreferrer"
          className="listen-btn guess-listen-btn score-listen"
        >
          {listenNow.label}
        </a>
      </div>
    </div>
  );
}

/** One line of what happens in the scene, if they feel like writing it.
    Offered on the day the album goes in; kept with the scene after that. */
function SceneNote({ note, onSave }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const inputRef = useRef(null);
  const openRef = useRef(null);
  // The control that was pressed is replaced by another, so hand focus on
  const focusNext = useRef(null);
  const id = useId();

  useEffect(() => {
    const target = { input: inputRef, open: openRef }[focusNext.current];
    focusNext.current = null;
    target?.current?.focus();
  });

  if (!editing) {
    return (
      <p className="score-note">
        {note && <span className="score-note-text">“{note}” </span>}
        <button
          ref={openRef}
          type="button"
          className="score-link"
          onClick={() => {
            setDraft(note);
            setEditing(true);
            focusNext.current = "input";
          }}
        >
          {note ? "Edit" : "Write what happens in it"}
        </button>
      </p>
    );
  }

  const close = () => {
    setEditing(false);
    focusNext.current = "open";
  };

  return (
    <form
      className="score-note"
      onSubmit={(event) => {
        event.preventDefault();
        if (onSave(draft)) close();
      }}
    >
      <label htmlFor={id} className="score-note-label">
        What happens in it?
      </label>
      <div className="score-note-row">
        <input
          ref={inputRef}
          id={id}
          type="text"
          className="form-input score-note-input"
          maxLength={NOTE_MAX}
          value={draft}
          autoComplete="off"
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="submit" className="score-small-btn">
          Save
        </button>
        <button type="button" className="score-small-btn" onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** What came of today's placement: where it went, and the club's one line */
function Locked({ placement, note, onNote, resultRef, children }) {
  const { scene } = placement;
  return (
    <div className="score-locked">
      <p className="score-locked-line" ref={resultRef} tabIndex={-1}>
        Locked in under <strong>{scene.name}</strong>.
      </p>
      <p className="score-locked-more">
        {reactionTo(scene)} {children}
      </p>
      <SceneNote note={note} onSave={onNote} />
    </div>
  );
}

/** A scene's picture, or `children` where there is none or it will not load.
    The words beside it say the same, so its alt is empty. */
function ScenePicture({ src, className, loading, children }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return children;
  return (
    <img
      src={withBase(src)}
      alt=""
      className={className}
      loading={loading}
      onError={() => setFailed(true)}
    />
  );
}

/** A scene on the board: scored, waiting for an album, or picked for today's */
function Scene({
  scene,
  picture,
  number,
  album,
  canPlace,
  picked,
  onPick,
  onLock,
}) {
  const { cue } = scene;
  const shown = cue || (picked ? album : null);
  const body = (
    <>
      <span className="score-frame">
        {/* A picture stays when an album goes in, with the cover tucked into
            its corner. Without one, the cover takes the emoji's place. */}
        <ScenePicture src={picture} className="score-frame-picture">
          {!shown && (
            <span className="score-frame-icon" aria-hidden="true">
              {scene.icon}
            </span>
          )}
        </ScenePicture>
        {shown && (
          <AlbumSleeve album={shown} className="score-frame-cover" alt="" />
        )}
        <span className="score-frame-number" aria-hidden="true">
          {number}
        </span>
      </span>
      <span className="score-scene-text">
        <span className="score-scene-name">{scene.name}</span>
        {cue ? (
          <span className="score-scene-album">
            {cue.title} by {cue.artist}
            {cue.note && <span className="score-track-note">“{cue.note}”</span>}
          </span>
        ) : (
          <span className="score-scene-brief">{scene.brief}</span>
        )}
      </span>
    </>
  );

  return (
    <li
      className={`score-scene${cue ? " scored" : ""}${picked ? " picked" : ""}`}
    >
      {canPlace && !cue ? (
        <button
          type="button"
          className="score-scene-body"
          aria-pressed={picked}
          onClick={onPick}
        >
          {body}
        </button>
      ) : (
        <div className="score-scene-body">{body}</div>
      )}
      {picked && (
        <button
          type="button"
          className="btn-submit score-lock"
          onClick={onLock}
        >
          Lock it in
        </button>
      )}
    </li>
  );
}

/** Throwing a project away takes its albums with it, so it asks once */
function Scrap({ project, onScrap }) {
  const [asking, setAsking] = useState(false);
  const keepRef = useRef(null);
  const askRef = useRef(null);
  const focusNext = useRef(null);
  const placed = project.scenes.length - openScenes(project).length;

  useEffect(() => {
    const target = { keep: keepRef, ask: askRef }[focusNext.current];
    focusNext.current = null;
    target?.current?.focus();
  });

  if (!asking) {
    return (
      <p className="score-scrap">
        <button
          ref={askRef}
          type="button"
          className="score-link"
          onClick={() => {
            setAsking(true);
            focusNext.current = "keep";
          }}
        >
          Scrap this one and start over
        </button>
      </p>
    );
  }
  return (
    <p className="score-scrap">
      <span className="score-scrap-ask">
        Scrap {project.title}?
        {placed > 0 &&
          ` The ${placed === 1 ? "album" : `${placed} albums`} you placed will go with it.`}
      </span>
      <button
        ref={keepRef}
        type="button"
        className="score-small-btn"
        onClick={() => {
          setAsking(false);
          focusNext.current = "ask";
        }}
      >
        Keep it
      </button>{" "}
      <button type="button" className="score-small-btn" onClick={onScrap}>
        Scrap it
      </button>
    </p>
  );
}

/** The project under way: its name and plot, then the seven scenes */
function Board({ project, album, canPlace, picked, onPick, onLock }) {
  return (
    <ol className={`score-board ${project.medium}`}>
      {project.scenes.map((scene, index) => (
        <Scene
          key={scene.name}
          scene={scene}
          picture={scenePicture(project, scene)}
          number={index + 1}
          album={album}
          canPlace={canPlace}
          picked={canPlace && picked === index && !scene.cue}
          onPick={() => onPick(picked === index ? null : index)}
          onLock={() => onLock(index)}
        />
      ))}
    </ol>
  );
}

function ProjectHead({ project, titleRef }) {
  const { icon, label } = MEDIUM[project.medium];
  return (
    <div className="score-head">
      <div className="score-kind">
        <span aria-hidden="true">{icon}</span> {label}
      </div>
      <h3 className="score-title" ref={titleRef} tabIndex={-1}>
        {project.title}
      </h3>
      <p className="score-plot">{project.plot}</p>
    </div>
  );
}

/** Which scene got which album, in running order */
function TrackList({ project }) {
  const { from, to, years } = projectSpan(project);
  return (
    <>
      <ol className="score-tracks">
        {project.scenes.map((scene) => (
          <li key={scene.name}>
            <ScenePicture
              src={scenePicture(project, scene)}
              className="score-track-picture"
              loading="lazy"
            >
              <span className="score-track-icon" aria-hidden="true">
                {scene.icon}
              </span>
            </ScenePicture>
            <span className="score-track-scene">{scene.name}</span>
            <span className="score-track-album">
              <strong>{scene.cue.title}</strong> by {scene.cue.artist}
              {scene.cue.note && (
                <span className="score-track-note">“{scene.cue.note}”</span>
              )}
            </span>
          </li>
        ))}
      </ol>
      <p className="score-span">
        Put together {DATES.formatRange(asDate(from), asDate(to))}.
        {years[0] &&
          (years[0] === years[1]
            ? ` All of the music is from ${years[0]}.`
            : ` Music from ${years[0]} to ${years[1]}.`)}
      </p>
    </>
  );
}

/** The poster, on the day the seventh album goes in */
function Poster({ project, titleRef, children }) {
  return (
    <div className="score-poster">
      <div className="score-poster-art" aria-hidden="true">
        {project.scenes.map((scene) => (
          <AlbumSleeve
            key={scene.name}
            album={scene.cue}
            className="score-poster-cover"
            loading="eager"
            alt=""
          />
        ))}
      </div>
      <div className="score-poster-bill">
        <div className="score-poster-kind">
          {MEDIUM[project.medium].finished}
        </div>
        <h3 className="score-poster-title" ref={titleRef} tabIndex={-1}>
          {project.title}
        </h3>
        <p className="score-poster-plot">{project.plot}</p>
      </div>
      <TrackList project={project} />
      {children}
    </div>
  );
}

/** Everything finished, each one opening to its track list */
function Shelf({ projects }) {
  if (projects.length === 0) return null;
  return (
    <div className="score-shelf">
      <div className="soundtrack-section-title">Your shelf</div>
      {projects.map((project) => (
        <details key={projectKey(project)} className="score-shelf-item">
          <summary>
            <AlbumSleeve
              album={project.scenes[0].cue}
              className="score-shelf-cover"
              alt=""
            />
            <span className="score-shelf-text">
              <span className="score-shelf-title">{project.title}</span>
              <span className="score-shelf-kind">
                {MEDIUM[project.medium].finished}
              </span>
            </span>
          </summary>
          <p className="score-plot">{project.plot}</p>
          <TrackList project={project} />
        </details>
      ))}
    </div>
  );
}

/** Three to choose from: one film, one game, one show */
function Offers({ offers, onStart, onMore }) {
  return (
    <>
      <div className="score-offers">
        {offers.map((project) => (
          <div key={project.id} className="score-offer">
            <div className="score-kind">
              <span aria-hidden="true">{MEDIUM[project.medium].icon}</span>{" "}
              {MEDIUM[project.medium].label}
            </div>
            <h4 className="score-offer-title">{project.title}</h4>
            <p className="score-offer-plot">{project.plot}</p>
            <ScenePicture
              src={scenePicture(project, project.scenes[0])}
              className="score-offer-picture"
            >
              <div className="score-offer-scenes" aria-hidden="true">
                {project.scenes.map((scene) => scene.icon).join(" ")}
              </div>
            </ScenePicture>
            <button
              type="button"
              className="btn-submit score-offer-btn"
              aria-label={`Pick ${project.title}`}
              onClick={() => onStart(project)}
            >
              Pick this one
            </button>
          </div>
        ))}
      </div>
      <button type="button" className="score-link" onClick={onMore}>
        Show me three more
      </button>
    </>
  );
}

export default function SceneBoard({ album, listenNow }) {
  // The album's own day, so an album and the date it is filed under always
  // agree, even on a page left open past midnight
  const date = album.key || getTodayKey();
  // Null until this browser's projects have been read: the server cannot know
  // them, and guessing would flash "pick a project" at someone halfway through
  const [state, setState] = useState(null);
  const [turn, setTurn] = useState(0);
  const [picked, setPicked] = useState(null);
  const [error, setError] = useState(null);
  const [resultRef, focusResult] = useResultFocus({ scroll: true });

  useLayoutEffect(() => {
    setState(readProjects(window.localStorage));
  }, []);

  /* Every change starts from what is stored now, not from what this page
     loaded: another tab may have placed today's album since. A change that no
     longer applies returns null, and the page catches up instead. */
  const change = (update) => {
    const stored = readProjects(window.localStorage);
    const next = update(stored);
    setPicked(null);
    if (!next) {
      setError(null);
      setState(stored);
      return null;
    }
    try {
      saveProjects(window.localStorage, next);
    } catch {
      setError("This browser would not save that, so nothing has changed.");
      return null;
    }
    setError(null);
    setState(next);
    return next;
  };

  if (!state) {
    return <div className="score-loading">Finding your place...</div>;
  }

  const { current, shelf } = state;
  const today = placementOn(state, date);
  // Today's album finished one. It has the page until the next is picked,
  // then joins the shelf like the rest
  const premiere = !current && today ? today.project : null;
  const shown = shelf.filter((project) => project !== premiere);

  const start = (template) => {
    focusResult();
    change((stored) => startProject(stored, template, date));
  };

  const lock = (index) => {
    focusResult();
    const next = change((stored) =>
      placeAlbum(stored, projectKey(current), index, album, date),
    );
    if (!next) return;
    window.dispatchEvent(new Event("aotd-activity"));
    if (!next.current) fireConfetti({ particleCount: 160, spread: 110 });
  };

  const locked = today && (
    <Locked
      placement={today}
      note={today.scene.cue.note || ""}
      onNote={(text) => change((stored) => writeNote(stored, date, text))}
      resultRef={premiere ? undefined : resultRef}
    >
      {!premiere &&
        `${scenesLeft(openScenes(today.project).length)} left, and another album tomorrow.`}
    </Locked>
  );

  const temporary = isTemporary(window.localStorage) && (
    <p className="score-temporary">
      Your browser is blocking site data, so all of this goes when the page
      does.
    </p>
  );
  const problem = error && (
    <p className="submit-error" role="alert">
      {error}
    </p>
  );

  if (current) {
    const open = openScenes(current);
    const fresh = open.length === current.scenes.length;
    const placedHere = today?.project === current;
    return (
      <div className="score">
        <ProjectHead
          project={current}
          titleRef={placedHere ? undefined : resultRef}
        />
        {problem}
        <TodaysAlbum album={album} listenNow={listenNow}>
          {placedHere ? (
            locked
          ) : (
            <p className="score-today-ask">
              {today
                ? `This one is in ${today.project.title}, under ${today.scene.name}. Your first scene here opens with tomorrow's album.`
                : askWhere(open, fresh)}
            </p>
          )}
        </TodaysAlbum>
        <Board
          project={current}
          album={album}
          canPlace={!today}
          picked={picked}
          onPick={setPicked}
          onLock={lock}
        />
        {temporary}
        <Scrap
          key={projectKey(current)}
          project={current}
          onScrap={() => {
            focusResult();
            change(scrapProject);
          }}
        />
        <Shelf projects={shown} />
      </div>
    );
  }

  return (
    <div className="score">
      {premiere && (
        <Poster project={premiere} titleRef={resultRef}>
          {locked}
        </Poster>
      )}
      <h3
        className="score-ask"
        ref={premiere ? undefined : resultRef}
        tabIndex={-1}
      >
        {shelf.length > 0 ? "Pick your next one." : "Make a soundtrack."}
      </h3>
      <p className="score-how">
        {shelf.length > 0
          ? "Seven scenes, one album a day, no moving them after."
          : "Pick a film, a game or a show. Each day, give that day's album to one of its seven scenes. Once it is in, it stays, so think about what tomorrow might bring. Seven albums later it is finished, and it goes on your shelf."}
      </p>
      {problem}
      <Offers
        offers={offerProjects(PROJECTS, shelf, date, turn, PICTURED)}
        onStart={start}
        onMore={() => setTurn(turn + 1)}
      />
      {!premiere && (
        <TodaysAlbum album={album} listenNow={listenNow}>
          <p className="score-today-ask">
            Whichever you pick, this is the first album you get to place.
          </p>
        </TodaysAlbum>
      )}
      {temporary}
      <Shelf projects={shown} />
    </div>
  );
}
