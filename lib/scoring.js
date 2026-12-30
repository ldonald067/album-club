/* Scoring a project in Soundtrack Corner: a film, a game or a show with seven
   scenes, given one album a day. An album goes into one open scene and stays
   there, so each day is a real choice: use it now, or hold the scene for
   something that may never air. After seven it is finished and goes on the
   shelf. Days do not have to be in a row; only albums count.

   Everything is in this browser under one key, aotd_projects:
     { current: project | null, shelf: [finished projects, newest first] }
   One key, so finishing (out of `current`, onto the shelf) is a single write
   that cannot half happen. A project is stored whole, wording included, and
   each scene keeps its album's name and cover: a finished one has to read the
   same years from now, whatever has since changed in lib/scoring-projects.js
   or the catalog. Never sent anywhere, and no copy, export or share control
   on it, ever (CLAUDE.md).

   Every function here returns a new state and leaves the old one alone. The
   home page imports this file for its teaser, so it must stay small: no
   project text and nothing from the corner's generator. */

export const PROJECTS_KEY = "aotd_projects";
export const MEDIUMS = ["film", "game", "tv"];
export const SCENE_COUNT = 7;
export const BEATS = ["open", "warm", "uneasy", "rush", "low", "win", "end"];
export const NOTE_MAX = 120;

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const EMPTY = { current: null, shelf: [] };

/** One line, trimmed, at most NOTE_MAX characters. "" means nothing written. */
export function cleanLine(text) {
  return String(text ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, NOTE_MAX)
    .trim();
}

const isText = (value) => typeof value === "string" && value !== "";

const isCue = (cue) =>
  isText(cue?.title) && isText(cue.artist) && DATE_KEY.test(cue.date);

const isProject = (project) =>
  isText(project?.title) &&
  MEDIUMS.includes(project.medium) &&
  DATE_KEY.test(project.started) &&
  Array.isArray(project.scenes) &&
  project.scenes.length === SCENE_COUNT &&
  project.scenes.every(
    (scene) => isText(scene?.name) && (scene.cue === null || isCue(scene.cue)),
  );

export const openScenes = (project) =>
  project.scenes.filter((scene) => !scene.cue);

/** One run of one project, so another tab can tell it is still the same one */
export const projectKey = (project) => `${project.id}:${project.started}`;

/** What this browser holds. A project of the wrong shape is left out rather
    than half drawn, and storage that cannot be read is an empty shelf. */
export function readProjects(storage) {
  try {
    const saved = JSON.parse(storage.getItem(PROJECTS_KEY));
    const shelf = Array.isArray(saved?.shelf) ? saved.shelf : [];
    return {
      current: isProject(saved?.current) ? saved.current : null,
      shelf: shelf.filter(
        (project) => isProject(project) && openScenes(project).length === 0,
      ),
    };
  } catch {
    return EMPTY;
  }
}

/** Throws when the browser will not keep it; the caller has to say so. */
export function saveProjects(storage, state) {
  storage.setItem(PROJECTS_KEY, JSON.stringify(state));
}

/** Begin a project, or null if one is already under way */
export function startProject(state, template, date) {
  if (state.current) return null;
  const { id, medium, title, plot, scenes } = template;
  return {
    ...state,
    current: {
      id,
      medium,
      title,
      plot,
      started: date,
      scenes: scenes.map((scene) => ({ ...scene, cue: null })),
    },
  };
}

export const scrapProject = (state) => ({ ...state, current: null });

/** Where the album of `date` went: { project, scene, finished }, or null */
export function placementOn(state, date) {
  for (const project of [state.current, ...state.shelf]) {
    const scene = project?.scenes.find(({ cue }) => cue?.date === date);
    if (scene) return { project, scene, finished: project !== state.current };
  }
  return null;
}

/** Every day an album was placed, as { date: scene name } */
export function scenesByDate(state) {
  return Object.fromEntries(
    [state.current, ...state.shelf]
      .filter(Boolean)
      .flatMap((project) => project.scenes)
      .filter((scene) => scene.cue)
      .map((scene) => [scene.cue.date, scene.name]),
  );
}

/** Put the album of `date` under one scene, for good. Null when it cannot go
    there: that day's album is already placed, the scene is taken, or the
    project is not the one on screen (another tab moved on). The seventh album
    finishes the project and puts it on the shelf. */
export function placeAlbum(state, key, index, album, date) {
  const { current } = state;
  if (!current || projectKey(current) !== key) return null;
  if (!current.scenes[index] || current.scenes[index].cue) return null;
  if (placementOn(state, date)) return null;

  const cue = {
    date,
    title: album.title,
    artist: album.artist,
    year: album.year,
    cover: album.cover,
    image: album.image || null,
  };
  const project = {
    ...current,
    scenes: current.scenes.map((scene, i) =>
      i === index ? { ...scene, cue } : scene,
    ),
  };
  if (openScenes(project).length > 0) return { ...state, current: project };
  return {
    current: null,
    shelf: [{ ...project, finished: date }, ...state.shelf],
  };
}

/** Write a line about the scene the album of `date` went under; "" removes it */
export function writeNote(state, date, text) {
  if (!placementOn(state, date)) return null;
  const note = cleanLine(text);
  const rewrite = (project) =>
    project && {
      ...project,
      scenes: project.scenes.map((scene) =>
        scene.cue?.date === date
          ? { ...scene, cue: { ...scene.cue, note } }
          : scene,
      ),
    };
  return { current: rewrite(state.current), shelf: state.shelf.map(rewrite) };
}

/** One film, one game and one show to choose from. The three hold still all
    day, `turn` asks for the next three, and nothing already on the shelf comes
    back until its medium has run out. Ids in `first` are offered before the
    rest: the ones with pictures, or a new visitor would seldom see any. */
export function offerProjects(projects, shelf, date, turn = 0, first = []) {
  const made = new Set(shelf.map((project) => project.id));
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86400000);
  return MEDIUMS.map((medium) => {
    const all = projects.filter((project) => project.medium === medium);
    const unmade = all.filter((project) => !made.has(project.id));
    const pool = unmade.length > 0 ? unmade : all;
    const lead = pool.filter((project) => first.includes(project.id));
    const rest = pool.filter((project) => !first.includes(project.id));
    const step = turn % pool.length;
    const from = step < lead.length ? lead : rest;
    return from[(day + step) % from.length];
  });
}

/** What a finished project's music spans: the days it took and its years */
export function projectSpan(project) {
  const cues = project.scenes.map((scene) => scene.cue).filter(Boolean);
  const dates = cues.map((cue) => cue.date).sort();
  const years = cues
    .map((cue) => Number(cue.year))
    .filter((year) => year > 0)
    .sort((a, b) => a - b);
  return { from: dates[0], to: dates.at(-1), years: [years[0], years.at(-1)] };
}

/* What the club says when an album is locked in, by what the scene asked for.
   About the choice only: nothing here claims to know how the record sounds. */
const REACTIONS = {
  open: [
    "First thing anyone hears. No pressure.",
    "That sets the tone, for better or worse.",
    "Everything after this has to live up to it.",
    "A strong opening. Or a strange one. Both work.",
  ],
  warm: [
    "This is the bit people will quote.",
    "Everyone gets one good night. That was it.",
    "Hold on to it. It gets worse from here.",
    "Nothing happens in this scene, and it is the best one.",
  ],
  uneasy: [
    "Nobody is reaching for the popcorn now.",
    "Something is wrong, and now it has a tune.",
    "You could have picked something friendlier.",
    "The lights can stay on, if you need them on.",
  ],
  rush: [
    "The stunt team has been told.",
    "Nobody is walking in this one.",
    "Insurance would like a word.",
    "Hands inside the vehicle.",
  ],
  low: [
    "Give it a minute. Nobody look at anybody.",
    "Right. Well. We are all fine.",
    "That will hurt more the second time through.",
    "Somebody in row four needs a tissue.",
  ],
  win: [
    "This is what the ticket was for.",
    "Somebody is going to punch the air. Let them.",
    "Earned it. Just about.",
    "Turn it up. No, more than that.",
  ],
  end: [
    "Nobody leaves until the names are done.",
    "The last thing they hum on the way home.",
    "Lights up, slowly.",
    "And that is how they will remember it.",
  ],
};

/** The club's line for today's placement, or null for a scene it cannot read.
    Steady through reloads, and different from day to day. */
export function reactionTo(scene) {
  const lines = REACTIONS[scene.beat];
  if (!lines || !scene.cue) return null;
  const day = Math.floor(Date.parse(`${scene.cue.date}T00:00:00Z`) / 86400000);
  return lines[day % lines.length];
}
