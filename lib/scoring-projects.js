/* The projects a visitor can score in Soundtrack Corner: made-up films, games
   and shows, seven scenes each. Written by hand, because the corner's trouble
   was always generated writing that repeats.

   Each scene is [beat, icon, name, brief]. The beat is what the moment asks of
   an album, and every project has all seven exactly once, opening first and
   ending last, so whatever airs has somewhere it could go
   (test/scoring.test.mjs). lib/scoring.js answers a placement by its beat.

   Starting a project copies it into the visitor's browser whole, so anything
   here can be reworded or dropped without touching a finished one. Loaded only
   by the corner; keep it out of anything the home page imports. */

const project = (id, medium, title, plot, scenes) => ({
  id,
  medium,
  title,
  plot,
  scenes: scenes.map(([beat, icon, name, brief]) => ({
    beat,
    icon,
    name,
    brief,
  })),
});

/* Projects whose scenes have pictures, one per beat, in
   public/scenes/<id>/<beat>.png. The rest show each scene's emoji. */
export const PICTURED = [
  "big-lake-small-boat",
  "both-maps-are-wrong",
  "crew-of-the-unremarkable",
  "grandma-drives-stick",
  "keeper-of-the-far-side",
  "late-fees",
  "maple-close",
  "moss-kingdom",
  "nine-miles-to-water",
  "overdue",
  "postal-route-nine",
  "regional-finals",
  "soft-serve",
  "soup-of-the-day",
  "the-eighth-chosen-one",
];

/** The picture for a scene, or null. Found by id and beat, both of which a
    started project carries, so a board begun before it was drawn gets it. */
export const scenePicture = (project, scene) =>
  PICTURED.includes(project.id) && scene.beat
    ? `/scenes/${project.id}/${scene.beat}.png`
    : null;

export const PROJECTS = [
  /* ── Films ── */
  project(
    "late-fees",
    "film",
    "Late Fees",
    "Two video store clerks have one weekend to return a tape that was never theirs.",
    [
      [
        "open",
        "📼",
        "Opening credits",
        "The store lights buzz on, one row at a time.",
      ],
      [
        "warm",
        "🍿",
        "The midnight shift",
        "They judge every customer by what they rent.",
      ],
      [
        "uneasy",
        "🔦",
        "The back room",
        "Someone has been living behind the foreign films.",
      ],
      ["rush", "🚲", "The bike chase", "Two bikes, one van, no brakes."],
      ["low", "🌧️", "The bus shelter", "It is raining and nobody is speaking."],
      [
        "win",
        "📬",
        "The return slot",
        "The tape drops in with four seconds left.",
      ],
      ["end", "🌅", "End credits", "The sign flips to closed. Nobody gets up."],
    ],
  ),
  project(
    "nobody-suspects-the-band",
    "film",
    "Nobody Suspects the Band",
    "A wedding band robs the reception it was hired to play.",
    [
      ["open", "🎤", "Soundcheck", "Five people in bad suits count to four."],
      [
        "uneasy",
        "🗝️",
        "The coat room",
        "Two hundred coats, one key to the safe.",
      ],
      [
        "warm",
        "💃",
        "The first dance",
        "The couple is lovely. This is going to be awful.",
      ],
      [
        "low",
        "🎂",
        "The cake table",
        "The bride finds the floor plan on the back of the set list.",
      ],
      [
        "rush",
        "🚐",
        "The van won't start",
        "Everyone pushes. The drummer steers.",
      ],
      ["win", "🥂", "The encore", "They give it all back and play one more."],
      ["end", "🍔", "End credits", "Dawn, a car park, five cold burgers."],
    ],
  ),
  project(
    "room-tone",
    "film",
    "Room Tone",
    "A sound recordist picks up a room that is not in the building.",
    [
      [
        "open",
        "🎧",
        "Opening credits",
        "The needle is moving. Nobody is talking.",
      ],
      [
        "warm",
        "☕",
        "The motel diner",
        "The night waitress is the only one who believes her.",
      ],
      ["uneasy", "🚪", "The extra door", "It was not there on Tuesday."],
      [
        "low",
        "📞",
        "The voicemail",
        "It is her own voice, and it is saying sorry.",
      ],
      ["rush", "🏃", "The hallway", "She runs. The hallway keeps up."],
      [
        "win",
        "✂️",
        "Cutting the tape",
        "One clean snip, and the humming stops.",
      ],
      ["end", "🌫️", "End credits", "The humming starts again."],
    ],
  ),
  project(
    "nine-miles-to-water",
    "film",
    "Nine Miles to Water",
    "A retired sheriff and a stubborn mule cross a desert to say sorry to someone.",
    [
      [
        "open",
        "🌵",
        "Opening credits",
        "One rider, one horizon, no hurry at all.",
      ],
      ["rush", "🐎", "The stampede", "The wrong way is the only way."],
      ["warm", "🔥", "The campfire", "The mule gets the good blanket."],
      [
        "uneasy",
        "🏚️",
        "The empty town",
        "Every clock stopped at a different time.",
      ],
      ["low", "✉️", "The letter", "It was sent a year ago. It says come now."],
      ["win", "💧", "The well", "Deeper than anyone said, and full."],
      ["end", "🌄", "End credits", "Two shadows, one of them with long ears."],
    ],
  ),
  project(
    "away-message",
    "film",
    "Away Message",
    "Two strangers fall for each other's away messages. They share a locker wall.",
    [
      [
        "open",
        "💾",
        "The modem sings",
        "A buddy list loads, one name at a time.",
      ],
      [
        "warm",
        "💿",
        "The mix CD",
        "Track four is a mistake. It is also the best one.",
      ],
      [
        "uneasy",
        "👀",
        "Who typed that?",
        "It quotes something she only ever said out loud.",
      ],
      ["low", "📴", "Signed off", "A door closes, very quietly, at 2 a.m."],
      [
        "rush",
        "🏫",
        "The last bell",
        "Four minutes, eleven corridors, one bus.",
      ],
      [
        "win",
        "🪩",
        "The gym, 9:40 p.m.",
        "The streamers are falling down. It is perfect.",
      ],
      [
        "end",
        "🚌",
        "End credits",
        "The back seat, one pair of headphones, shared.",
      ],
    ],
  ),
  project(
    "keeper-of-the-far-side",
    "film",
    "Keeper of the Far Side",
    "The Moon has one lighthouse. Its keeper is waiting for a ship that is very late.",
    [
      ["open", "🌑", "Opening credits", "Dust, silence, and one turning lamp."],
      ["warm", "🍅", "The greenhouse", "There is one tomato. He has named it."],
      ["uneasy", "📡", "The signal", "Three knocks, from outside."],
      [
        "rush",
        "🚀",
        "The launch window",
        "Ninety seconds, and the hatch is stuck.",
      ],
      [
        "low",
        "👣",
        "The long walk back",
        "Only his own footprints, going the other way.",
      ],
      [
        "win",
        "💡",
        "The answer",
        "Every window on the night side of Earth blinks twice.",
      ],
      ["end", "🌍", "End credits", "He leaves the lamp on."],
    ],
  ),
  project(
    "grandma-drives-stick",
    "film",
    "Grandma Drives Stick",
    "She is 81, the car is older, and the wedding is six hundred miles away.",
    [
      [
        "open",
        "🚗",
        "Opening credits",
        "The garage door goes up on something enormous.",
      ],
      [
        "uneasy",
        "🚓",
        "The slow police car",
        "It has followed them for thirty miles, politely.",
      ],
      ["warm", "🥧", "The pie stop", "She knows the owner. She knew them all."],
      ["rush", "🌽", "The shortcut", "It is a field."],
      [
        "low",
        "🛏️",
        "The motel, 3 a.m.",
        "She finally says who she used to drive with.",
      ],
      ["win", "💒", "The church doors", "They open on the last line of a vow."],
      ["end", "🛣️", "End credits", "She will not let anyone else drive home."],
    ],
  ),
  project(
    "soft-serve",
    "film",
    "Soft Serve",
    "Two ice cream vans, one street, and the hottest day anybody can remember.",
    [
      [
        "open",
        "🍦",
        "Opening credits",
        "Two jingles, slightly out of tune with each other.",
      ],
      ["warm", "🧒", "The first customer", "Exact change, all in pennies."],
      [
        "uneasy",
        "📋",
        "The man with a clipboard",
        "He has bought one from each van. He says nothing.",
      ],
      [
        "rush",
        "🔔",
        "The van chase",
        "Nobody goes over fifteen. Every bell is ringing.",
      ],
      [
        "low",
        "🧊",
        "The freezer dies",
        "Everything they had, running down the road.",
      ],
      [
        "win",
        "🤝",
        "One van",
        "Two cones out of one window. The street goes wild.",
      ],
      ["end", "🌇", "End credits", "Sunset, sprinkles, a truce."],
    ],
  ),

  /* ── Games ── */
  project(
    "moss-kingdom",
    "game",
    "Moss Kingdom",
    "You are a very small knight. The forest has not noticed you yet.",
    [
      ["open", "🌿", "Title screen", "Press any key. The moss moves."],
      [
        "warm",
        "🍄",
        "The mushroom village",
        "Every house sells the same soup.",
      ],
      [
        "uneasy",
        "🕸️",
        "The root cellar",
        "Your lantern would like to go home.",
      ],
      ["rush", "🐗", "The boar, phase two", "It has learned to jump."],
      ["low", "🕯️", "Game over", "Continue? 9, 8, 7..."],
      ["win", "👑", "The crown", "It is far too big. You wear it anyway."],
      [
        "end",
        "🍃",
        "Credits roll",
        "The camera pulls back. You were on one leaf.",
      ],
    ],
  ),
  project(
    "midnight-ring-road",
    "game",
    "Midnight Ring Road",
    "Street racing in a city where every road is the same roundabout.",
    [
      [
        "open",
        "🏙️",
        "Attract mode",
        "Nobody has put a coin in yet. It races anyway.",
      ],
      ["warm", "🔧", "The garage", "You cannot afford the blue paint."],
      [
        "uneasy",
        "🌫️",
        "The fog lap",
        "There are nine cars. You counted eight.",
      ],
      ["low", "💥", "The wreck", "The wheel rolls past you, taking its time."],
      ["rush", "🏁", "Final lap", "First and last are the same bumper."],
      ["win", "🏆", "The podium", "They play your name wrong. You let them."],
      [
        "end",
        "🌃",
        "Credits roll",
        "One slow lap, windows down, no other cars.",
      ],
    ],
  ),
  project(
    "big-lake-small-boat",
    "game",
    "Big Lake, Small Boat",
    "A fishing game with one legendary fish and no instructions.",
    [
      ["open", "🚣", "Title screen", "Water, a rowing boat, a blinking PLAY."],
      [
        "warm",
        "🪱",
        "The bait shop",
        "He talks for ten minutes. You learn one thing.",
      ],
      ["low", "🎣", "The snapped line", "Four hours. You had it. You had it."],
      ["uneasy", "🌊", "The deep end", "The depth meter stops being a number."],
      ["rush", "🐟", "It bites", "The boat is now going somewhere."],
      ["win", "📸", "The photo", "You hold it up. You put it back."],
      ["end", "🌙", "Credits roll", "Ripples, mostly."],
    ],
  ),
  project(
    "out-of-order",
    "game",
    "Out of Order",
    "The cabinet at the back of the arcade has a high score nobody can explain.",
    [
      ["open", "🕹️", "Insert coin", "It lights up before you do."],
      [
        "uneasy",
        "👾",
        "Level zero",
        "There is no level zero. You are standing in it.",
      ],
      [
        "warm",
        "🥤",
        "Player two",
        "A stranger puts a coin down and says nothing.",
      ],
      [
        "rush",
        "🚨",
        "The kill screen",
        "Half of it is letters now. Keep going.",
      ],
      ["low", "🪙", "The last coin", "It rolls under the machine."],
      ["win", "🔟", "New high score", "Three letters. You type hers."],
      ["end", "🔌", "Credits roll", "Somebody pulls the plug. It plays on."],
    ],
  ),
  project(
    "harvest-eventually",
    "game",
    "Harvest, Eventually",
    "You inherit a farm. In time you learn what the scarecrow is for.",
    [
      ["open", "🚜", "Title screen", "Four seasons go past behind the logo."],
      ["warm", "🐔", "The first egg", "You do not sell it. You just look."],
      ["uneasy", "🌾", "The far field", "It has moved. You did not move it."],
      [
        "rush",
        "⛈️",
        "The storm",
        "Everything you planted, in under two minutes.",
      ],
      [
        "low",
        "🍂",
        "The empty barn",
        "Winter, and one lamp, and a lot of sums.",
      ],
      ["win", "🎃", "The county fair", "Second place. It is a good second."],
      ["end", "❄️", "Credits roll", "Snow on the scarecrow. It waves."],
    ],
  ),
  project(
    "overdue",
    "game",
    "Overdue",
    "A stealth game set entirely in a library, on the busiest day of the year.",
    [
      [
        "open",
        "📚",
        "Title screen",
        "A page turns. Somebody shushes the menu.",
      ],
      [
        "warm",
        "🐈",
        "The library cat",
        "Stroke it to save your game. Stroke it anyway.",
      ],
      [
        "uneasy",
        "👞",
        "The squeaky floor",
        "Eleven boards. Two of them are friends.",
      ],
      [
        "rush",
        "🛒",
        "The book trolley",
        "It turns out it steers. It does not stop.",
      ],
      ["low", "🔕", "Caught", "She is not angry. She takes your card, gently."],
      ["win", "🔖", "Back on the shelf", "Forty years late. The gap was kept."],
      ["end", "🤫", "Credits roll", "As quietly as you can manage."],
    ],
  ),
  project(
    "the-eighth-chosen-one",
    "game",
    "The Eighth Chosen One",
    "Seven heroes came before you. They all left notes.",
    [
      ["open", "🗡️", "Title screen", "A sword in a stone, slightly loose."],
      ["warm", "🍺", "The inn", "Seven portraits, and one empty frame."],
      [
        "rush",
        "🐉",
        "The dragon, properly",
        "Hero six wrote DO NOT BRING THE HORSE.",
      ],
      [
        "uneasy",
        "🪞",
        "The mirror maze",
        "One of them is a second ahead of you.",
      ],
      [
        "low",
        "📝",
        "The seventh note",
        "It just says it was worth it, probably.",
      ],
      ["win", "🏰", "The gates open", "They were never locked. Nobody pushed."],
      ["end", "🎨", "Credits roll", "Somebody hangs up the eighth frame."],
    ],
  ),
  project(
    "postal-route-nine",
    "game",
    "Postal Route Nine",
    "Deliver the post through a flooded city, one rowing boat at a time.",
    [
      [
        "open",
        "📮",
        "Title screen",
        "The cap goes on. The rain does not stop.",
      ],
      [
        "warm",
        "🪟",
        "Third-floor deliveries",
        "Everyone leans out. Everyone has news.",
      ],
      [
        "uneasy",
        "🏢",
        "The dry building",
        "No water, no lights, nineteen letters.",
      ],
      ["low", "💌", "Return to sender", "You knew the handwriting."],
      ["rush", "🌉", "Under the bridge", "The tide has a schedule. So do you."],
      ["win", "📦", "The last parcel", "It is addressed to you."],
      ["end", "☀️", "Credits roll", "The street comes back, inch by inch."],
    ],
  ),

  /* ── Shows ── */
  project(
    "maple-close",
    "tv",
    "Maple Close",
    "Six houses, one secret, and a street party that will not end.",
    [
      ["open", "🏘️", "Theme song", "Six front doors, six fake smiles."],
      ["warm", "🍖", "The barbecue", "Everyone likes each other until five."],
      [
        "uneasy",
        "💡",
        "The light at number four",
        "Number four has been empty since March.",
      ],
      [
        "low",
        "📦",
        "The moving van",
        "Nobody comes out to wave. Every curtain does.",
      ],
      ["rush", "🐕", "The dog has the evidence", "He thinks it is a game."],
      [
        "win",
        "🎆",
        "The truth, at last",
        "It was the nicest one. It is always the nicest one.",
      ],
      ["end", "🚪", "Season finale", "A new family pulls up at number four."],
    ],
  ),
  project(
    "caller-on-line-two",
    "tv",
    "Caller on Line Two",
    "A late-night radio host takes calls from people who disagree about what year it is.",
    [
      ["open", "🎙️", "Theme song", "The red light comes on. So does the city."],
      [
        "warm",
        "🌯",
        "The 3 a.m. regulars",
        "A baker, a trucker, a man with a parrot.",
      ],
      [
        "uneasy",
        "📟",
        "The caller from 1986",
        "He gives tomorrow's weather. It is right.",
      ],
      [
        "rush",
        "📻",
        "Losing the signal",
        "Six floors to the roof, and the lift is out.",
      ],
      ["low", "🔇", "Dead air", "She stops talking. So does everyone."],
      [
        "win",
        "☎️",
        "All the lines light up",
        "Every year, at once, saying hi.",
      ],
      ["end", "🌆", "Season finale", "The morning show knocks on the glass."],
    ],
  ),
  project(
    "second-best-detective",
    "tv",
    "Second Best Detective",
    "She solves every case. Her brother solved it yesterday.",
    [
      ["open", "🔍", "Theme song", "Her name is in the credits, under his."],
      ["warm", "🥡", "Takeaway in the car", "Hour nine. The jokes get better."],
      ["uneasy", "🧤", "One glove", "It is the wrong size for everybody."],
      [
        "rush",
        "🏪",
        "On foot, through the market",
        "Sorry. Sorry. Sorry. Sorry.",
      ],
      ["low", "🥃", "The family dinner", "He toasts her. He means it. Worse."],
      ["win", "🗂️", "First, for once", "He walks in. She is already eating."],
      ["end", "🌃", "Season finale", "The phone rings. They both reach."],
    ],
  ),
  project(
    "soup-of-the-day",
    "tv",
    "Soup of the Day",
    "A failing cafe, a missing recipe book, and a health inspector in love.",
    [
      ["open", "🍲", "Theme song", "Steam on a window, a name in the steam."],
      ["rush", "🔥", "The lunch rush", "Forty covers, one ring that works."],
      ["warm", "🥄", "The staff meal", "Whatever is left, and it is great."],
      ["uneasy", "📋", "The inspection", "He opens the one cupboard."],
      ["low", "🪧", "The sign goes up", "For lease. In her handwriting."],
      ["win", "📖", "Page 41", "It was salt. It was only ever salt."],
      ["end", "🕯️", "Season finale", "Two chairs up, two chairs still down."],
    ],
  ),
  project(
    "low-tide",
    "tv",
    "Low Tide",
    "One morning the sea goes out, and forgets to come back.",
    [
      ["open", "🐚", "Theme song", "Boats, sitting on sand, looking silly."],
      [
        "warm",
        "⚓",
        "The pub on the pier",
        "Nobody has a job. Nobody goes home.",
      ],
      [
        "uneasy",
        "🔭",
        "What the sea left",
        "A staircase, going down. It is lit.",
      ],
      ["low", "🧦", "One small boot", "They stop digging for the day."],
      ["rush", "🌊", "It comes back", "All of it. Now."],
      ["win", "🛟", "Everybody counted", "Twice, to be sure. Then once more."],
      ["end", "🌅", "Season finale", "The water is exactly one step higher."],
    ],
  ),
  project(
    "regional-finals",
    "tv",
    "Regional Finals",
    "The worst bowling team in the county has reached the finals by accident.",
    [
      ["open", "🎳", "Theme song", "Rented shoes, slow motion."],
      ["warm", "🧃", "Practice night", "Nobody practises. Everybody stays."],
      [
        "low",
        "🚿",
        "The changing room",
        "Someone finally says the word pathetic.",
      ],
      [
        "uneasy",
        "🥸",
        "The other team",
        "They have matching bags. And a chef.",
      ],
      ["rush", "⏱️", "Ten frames left", "Nobody has told Dennis the score."],
      ["win", "💥", "The split", "Seven and ten. It has never once worked."],
      ["end", "🍟", "Season finale", "They are asked to leave the alley."],
    ],
  ),
  project(
    "both-maps-are-wrong",
    "tv",
    "Both Maps Are Wrong",
    "Two rival mapmakers each invent the same fake town. Then somebody moves in.",
    [
      ["open", "🗺️", "Theme song", "A pen draws a road that is not there."],
      ["uneasy", "📍", "Population: 1", "The kettle is still warm."],
      ["warm", "🧇", "The only cafe in town", "It has a loyalty card already."],
      ["rush", "🚙", "Racing to the county line", "It moves when they do."],
      ["low", "🧽", "Rubbing it out", "Quickly, so she cannot see his face."],
      ["win", "🪵", "The welcome sign", "They paint it together, badly."],
      [
        "end",
        "🧭",
        "Season finale",
        "North turns out to be a matter of taste.",
      ],
    ],
  ),
  project(
    "crew-of-the-unremarkable",
    "tv",
    "Crew of the Unremarkable",
    "The least important ship in the fleet is the only one left.",
    [
      ["open", "🛸", "Theme song", "It flies past. It is quite small."],
      ["warm", "🃏", "The card game", "They play for biscuits. It gets nasty."],
      [
        "uneasy",
        "🥚",
        "Something in the vents",
        "It has learned the door code.",
      ],
      ["rush", "☄️", "All hands", "There are six hands."],
      ["low", "🛰️", "The last message", "They play it once and file it."],
      ["win", "📢", "Reporting for duty", "The whole fleet's worth, one ship."],
      ["end", "✨", "Season finale", "Course set for the next dull thing."],
    ],
  ),
];
