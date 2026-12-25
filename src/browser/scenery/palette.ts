import type { SurfaceKind } from '../../game/district';

/** Coral Bay's palette: our own synthwave colours (see ADR 0001). Every scenery colour lives here. */
export const PALETTE = {
  /**
   * The sky and the light over the City at each turn of the Time of Day (see daylight.ts for when): `sun` is the glow
   * round the sun (the moon's, at night); `fog` is close to `horizon`, so distant ground fades into the sky without a
   * seam; `sunLight` is the moon's light at night.
   */
  sky: {
    sunset: {
      skyTop: '#1d0b3a', skyMiddle: '#7b2a7a', skyLow: '#ff6f61', horizon: '#ffb26b', sun: '#ffd27a',
      fog: '#f39a78', sunLight: '#ffad73', skyLight: '#ffc2e0', groundLight: '#3a2050',
    },
    night: {
      skyTop: '#05031a', skyMiddle: '#170c3c', skyLow: '#2f1757', horizon: '#4a2266', sun: '#9fb8ff',
      fog: '#2a1745', sunLight: '#8ea6ff', skyLight: '#5a4c9e', groundLight: '#120a22',
    },
    dawn: {
      skyTop: '#232466', skyMiddle: '#7d56a8', skyLow: '#ff98b0', horizon: '#ffc79e', sun: '#ffe2a8',
      fog: '#e9aaa6', sunLight: '#ffc6a0', skyLight: '#e2c8f0', groundLight: '#3a2a55',
    },
    day: {
      skyTop: '#1f74d1', skyMiddle: '#4fc0ea', skyLow: '#9fe6f2', horizon: '#ffd6e6', sun: '#fff3d4',
      fog: '#f2d6e6', sunLight: '#fff0da', skyLight: '#cdeeff', groundLight: '#6a5878',
    },
  },
  sea: '#167a8c',
  /** The sea over the shallows, where the sand shows through. */
  seaShallow: '#4fd6cf',
  /** The Player's hair, beard and eyebrows. */
  player: { hair: '#3a2418' },
  /** The Player's clothes: a Hawaiian shirt's print, trousers, shoes, and the sunglasses (lenses fade top to bottom). */
  outfit: {
    shirt: { base: '#ff6f5e', leaves: ['#0f8f7a', '#17b38f'], flowers: ['#fff4e0', '#ffd23f', '#ff2e88'], centre: '#ffe14d' },
    trousers: '#8fd0f2',
    shoes: { leather: '#5c3020', stitching: '#3a1e12', sole: '#24160f', laces: '#3a2216' },
    glassesFrame: '#e6e6ee',
    lensTop: '#ff4fb4',
    lensBottom: '#8a4dff',
  },
  /**
   * The Pedestrians: tints laid over the skin (linear RGB multipliers on the pack's own: over 1 lightens it), hair colours, and the colours of their
   * shirts and trousers or shorts. None is the Player's: no Hawaiian print, no light-blue trousers, no dark brown hair
   * with a parting and a beard.
   */
  pedestrians: {
    skins: [
      [1.6, 1.5, 1.42],
      [1.42, 1.3, 1.2],
      [1.2, 1.1, 1.02],
      [1, 1, 1],
      [0.78, 0.7, 0.66],
      [0.58, 0.5, 0.47],
    ] as [number, number, number][],
    hair: ['#1c1714', '#2e221c', '#5a3a26', '#8a5a34', '#c9a066', '#e3c98f', '#9a9590', '#7a2e1c'],
    shirts: ['#f4f1ea', '#1f2433', '#d9435a', '#2f7d6d', '#e8b730', '#5b4fc4', '#ff8fb1', '#3d8fd1', '#e86f2c', '#7c8a3a', '#2b2b2b', '#c7e0f0'],
    trousers: ['#2a2f45', '#3b3530', '#d6c9a8', '#5c6b4a', '#1b1b1f', '#7a5a43', '#e9e4da', '#4a5568'],
  },
  /** The Police Officers' uniform: a dark blue shirt and darker trousers (their cap is its own model). */
  policeOfficer: { shirt: '#2b4a86', trousers: '#172038' },
  /** The SWAT's uniform: a dark grey shirt and near-black trousers, under their black vest and helmet (their own model). */
  swat: { shirt: '#3a404a', trousers: '#22262d' },
  /** The Soldiers' uniform: white under its camouflage print (see camouflage), the trousers a shade darker. */
  soldier: { shirt: '#ffffff', trousers: '#e4e4e4' },
  /** Woodland camouflage: blotches of green, brown and black on khaki, the biggest first. */
  camouflage: {
    base: '#7d7a55',
    blotches: [
      { colour: '#4b5a30', count: 9, reach: 70 },
      { colour: '#5e4830', count: 7, reach: 52 },
      { colour: '#23241a', count: 8, reach: 30 },
    ],
  },
  /** The Soldiers' plate carrier: olive drab, its pouches and webbing a shade darker. */
  soldierVest: { carrier: '#4d5333', pouches: '#3f4429' },
  /** A Blast: its flash, its fireball, its smoke (shades of it), its debris; a shell's streak in flight. */
  blast: { flash: '#ffb45a', fire: '#ff8a2a', smoke: ['#3b3833', '#55514a', '#2b2926'], debris: '#2a2622', streak: '#ffc46b', trail: '#d8d4cb' },
  /** A Vehicle Smoking, Burning, a Wreck: its smoke, its flames (through their life) and their light, the black it chars to. */
  vehicleFire: {
    whiteSmoke: '#ecebe6',
    blackSmoke: '#3a3733',
    burningSmoke: '#211f1d',
    flames: ['#ffd25a', '#ff9a2a', '#ff5a14', '#a8240a'],
    light: '#ff8a2a',
    charred: '#2b2724',
  },
  /** Target Dummies: a sandbag body on a post, with a neon target. */
  dummy: { body: '#d9b98a', post: '#3a2a3a', target: '#ff2e88' },
  /** Breakable Props. */
  prop: { crate: '#b07a45', crateBand: '#5a3a24', hydrant: '#ff3d6e', hydrantCap: '#ffd27a', lampGlass: '#ffe9b0' },
  /** Hit sparks and the puff of a missed punch. */
  hitSpark: ['#ffe14d', '#ff2e88', '#22e5ff'],
  missPuff: '#ffffff',
  /** The Pistol: its steel slide (body), polymer frame and dark bore; its muzzle flash and tracer; bullet marks. */
  pistol: { body: '#2a2a30', frame: '#17171b', bore: '#050506', flash: '#fff1a8', tracer: '#ffe14d', bulletHole: '#141018', ricochet: '#ffd27a' },
  neon: ['#ff2e88', '#22e5ff', '#ffe14d', '#b55cff', '#4dff9a'],
  buildings: ['#f6c6d9', '#a8e6e2', '#ffd59e', '#c9b6f2', '#f7a8a8', '#fbe3c4', '#bfe6c8'],
  roof: '#6b5a7e',
  windowGlass: '#3b3550',
  windowLight: ['#ffd08a', '#ffb3d9'],
  /** The four kinds of palm: trunk and its darker rings, fronds from their base to their tip, and fruit. */
  palms: {
    coconut: { trunk: '#9a7a62', ring: '#7a5c48', leaves: { base: '#2f8f52', tip: '#8fd05a' }, nut: '#6b4a2a' },
    royal: { trunk: '#c9bdb6', ring: '#b3a59f', crownshaft: '#5fae4e', leaves: { base: '#23804f', tip: '#5cc070' } },
    fan: {
      trunk: '#7a5e4c',
      ring: '#68503f',
      dead: { base: '#8a6440', tip: '#c9a06a' },
      leaves: { stalk: '#7f8f4a', base: '#4f9a66', tip: '#93cf8c' },
    },
    date: { trunk: '#a07448', ring: '#7f5a36', leaves: { base: '#3b8468', tip: '#8cc09a' }, fruit: '#f08a2c' },
  },
  /**
   * The Mall: pale board-marked concrete, a curtain wall of tinted glass with light mullions, glowing shop windows and
   * atrium, and its neon (the rooftop sign, roof trim, stripes up the front pylons, lights under the entrance canopy).
   */
  mall: {
    /** The Mall's lamps' light inside, a warm white; the light in its windows upstairs after dark. */
    lamps: '#fff0dc',
    windowLight: '#ffd9a0',
    /**
     * The directory's plan: its ground, the title, «you are here» and the words; the Mall's floor and its outline, the
     * Shops (in turn), the entrance hall, the atrium, the escalators, the fountain's water and the podium in it.
     */
    directory: {
      ground: '#1d1838',
      title: '#ffe14d',
      here: '#ff2e88',
      text: '#d4fbff',
      floor: '#3b3166',
      outline: '#f4ead8',
      shops: ['#ff7ab8', '#22e5ff', '#ffe14d', '#b55cff', '#7dffb0'],
      hall: '#5b4f8a',
      atrium: '#f4ead8',
      escalator: '#9aa0b4',
      water: '#5fd3ee',
      podium: '#0d0b1a',
    },
  },
  parkingLine: '#f4e9c8',
  /**
   * The Minimap and the Map Screen: buildings, the Mall, the frame's neon, the Player's arrow and the place names; the
   * Minimap's see-through backing (the sea).
   */
  plan: {
    building: '#7a6890',
    mall: '#ff7ab8',
    warehouse: '#8fb8c9',
    containers: '#ff9f6b',
    crane: '#ffb03b',
    house: '#ffc6d9',
    hangar: '#9aa6b8',
    booth: '#ece6f2',
    hospital: '#f4f2ee',
    home: '#ffffff',
    mansion: '#fbf3e4',
    hedge: '#2f6b34',
    militaryBase: '#5d6842',
    pylon: '#d8d4dc',
    speedway: '#ff9ab8',
    /** The Speedway's track, and its line. */
    track: '#2b2838',
    trackLine: '#ffffff',
    frame: '#ff2e88',
    glow: '#22e5ff',
    player: '#ffe14d',
    /** The dark edge round the Player's arrow, the N and the place names, so they read over any tile. */
    outline: '#1a0f2e',
    north: '#ffffff',
    /** The round badge the N sits in on the Minimap's frame. */
    badge: '#2a1648',
    label: '#ffffff',
    backing: 'rgb(30 79 110 / 0.55)',
    planOpacity: 0.8,
    /** The named places' icons: a dark badge in a neon ring, the glyph on it; ringed in white under the pointer; the Destination's pink. */
    icons: { badge: '#2a1648', ring: '#22e5ff', glyph: '#ffffff', hovered: '#ffffff', destination: '#ff2e88' },
  },
  lampPole: '#2d2440',
  lampGlobe: '#ffd9f0',
  roadMarking: '#f4e9c8',
  /** The Bridge: its roadway and sidewalks, the concrete embankment under its ramps, its railings and their neon. */
  bridge: {
    road: '#3d3550',
    sidewalk: '#b9a7b8',
    embankment: '#a3929c',
    /** The concrete under and round its deck and ramps, and of the embankment (tinting the concrete's own texture). */
    concrete: '#e4dce2',
    railing: '#e6e1ee',
    railingNeon: '#22e5ff',
  },
  /**
   * The Parking Garage: its pale concrete, the asphalt of its decks and ramps, the yellow stripe along its parapets'
   * foot, the lights under its decks, its neon along the parapets (pink round the roof deck, blue round the deck) and
   * its sign.
   */
  parkingGarage: {
    concrete: '#c9c2c9',
    asphalt: '#4a4160',
    stripe: '#ffd23f',
    light: '#f4fbff',
    roofNeon: '#ff2e88',
    deckNeon: '#22e5ff',
    sign: '#1f6dff',
    signText: '#ffffff',
  },
  /** The sidewalks' paving: the joints, and the stones' tints (lightened by the sidewalk colour beneath). */
  paving: { joint: '#8f7f92', stones: ['#d6c6d3', '#cbb9c8', '#e0d2dc', '#c4b1c2', '#d9cbd0'] },
  /** Wood weathered by the sea: the pier's and the rope bridge's boards in a few shades, the gaps between them, posts. */
  wood: {
    boards: ['#b08a63', '#a47f59', '#bd9670', '#9a7550', '#b5916b'],
    gap: '#4a3626',
    post: '#6e5038',
  },
  /** The lighthouse island: grass on its top and slopes, sand and wet sand at the water's edge. */
  island: { grass: '#6cb85f', sand: '#e9cf98', wetSand: '#b9a274' },
  /** The lighthouse: white and red bands, its gallery and roof, the lantern's glow and the beam it sweeps round. */
  lighthouse: {
    white: '#f4f1ea',
    red: '#d8344f',
    trim: '#2d2b3a',
    roof: '#b02a43',
    lantern: '#fff2b8',
    beam: '#fff6d0',
    door: '#3a2a2a',
  },
  /** Rock: the boulders' shades, and the island's cliffs. */
  rock: { shades: ['#8f857d', '#a0948a', '#7d746e', '#968a7a', '#b0a597'], cliff: '#8a7d72', cliffDark: '#756a62' },
  /**
   * The container ship: its hull, red below the waterline, the neon stripe at its deck, the white bridge and funnel, its
   * anchors, the dark of its holds under the open hatches.
   */
  ship: {
    hull: '#1f2e57',
    bottom: '#b8323f',
    stripe: '#22e5ff',
    deck: '#56606b',
    bridge: '#f1eee6',
    windows: '#7fe6ff',
    funnel: '#ff2e88',
    funnelTop: '#1c1a24',
    mastLight: '#ffffff',
    anchor: '#6f7480',
    hold: '#0c0a10',
  },
  /** The Hangar Yard: the hangars' walls, roofs and doors, the neon over the doors, the fence, the gates and their signs. */
  yard: {
    hangars: ['#c9d3df', '#b9c8c4', '#d8cbd9', '#c4cbd8'],
    roof: '#8d97a6',
    doors: '#5b6474',
    neon: '#ff2e88',
    fence: '#9aa3b0',
    gate: '#5e6878',
    sign: '#d3263a',
  },
  /**
   * The quaysides: the coping stones along the edge and the yellow line painted in from it; the quay's wall, dark
   * where the sea wets it and green with weed at the waterline; the rubber fenders, the bollards (their caps
   * yellow) and the steel ladders down to the water.
   */
  quayside: {
    coping: '#cfc9d2',
    line: '#f2c230',
    wall: '#a39ba6',
    wet: '#5f5a60',
    weed: '#3f5a3c',
    fender: '#26222a',
    bollard: '#2b2b33',
    bollardCap: '#f2c230',
    ladder: '#8c93a0',
  },
  /**
   * The Checkpoints: the chain-link fence's galvanised steel and mesh; the barrier's post, its arm's stripes and the
   * lamp on it; the guard booth's walls, trim, roof, glass, the furniture and floor inside, the monitor, the light and
   * the sign.
   */
  /**
   * A Military Base: the light in its windows after dark; its hangars' lamps; the paint on its runway; the lights along
   * the runway's edges and across its ends; the lettering on its signs, and their boards.
   */
  militaryBase: {
    windowLight: ['#ffd98a', '#fff0c8'],
    hangarLamps: '#fff1d6',
    runwayPaint: '#e9e7e0',
    runwayEdge: '#fff2c4',
    runwayStart: '#3dff8a',
    runwayEnd: '#ff4236',
    signs: { board: '#2f3a22', letters: '#f2efe0', border: '#c9b458', number: '#2b2f22' },
  },
  /**
   * The Speedway: the light in its windows and its garages; the track's asphalt, its paint, its kerbs, the gravel outside its corners and the Player's
   * box on the grid; its lamps, lit and dark; its signs; the spectators' clothes; and the liveries of the Rivals' cars,
   * in their order.
   */
  speedway: {
    windowLight: ['#ffe2a8', '#d8f3ff'],
    garageLamps: '#f3f7ff',
    asphalt: { ground: '#3b3a44', specks: ['#33323c', '#43424d', '#4a4955'] },
    paint: '#f1efe8',
    kerb: ['#e0303c', '#f3f1ea'],
    gravel: '#cdb98d',
    box: '#ff2e88',
    lamps: { red: '#ff1a12', green: '#22ff66', dark: '#2a0b10', darkGreen: '#0b2414' },
    signs: { board: '#150d26', letters: '#ffffff', pink: '#ff2e88', cyan: '#22e5ff', dim: '#b9a9d6' },
    clothes: ['#e8485a', '#1f9c9a', '#f3f1ea', '#f4c430', '#3a6bd6', '#ff8ab0', '#5b4a86', '#2f2f3a', '#7fd6c2'],
    liveries: [
      { body: '#ff3d8b', stripe: '#fff3f8', trim: '#22e5ff' },
      { body: '#ffc72e', stripe: '#1c1c24', trim: '#ff4b2b' },
      { body: '#2459e0', stripe: '#ffffff', trim: '#ffd23f' },
      { body: '#22c98a', stripe: '#0f2f4f', trim: '#f3f1ea' },
      { body: '#24232e', stripe: '#ff7a1a', trim: '#ff7a1a' },
    ],
  },
  checkpoint: {
    steel: '#a7b0bc',
    mesh: '#c3cad3',
    barrierPost: '#3b3f4a',
    armRed: '#e0283c',
    armWhite: '#f5f5f5',
    lamp: '#ff3b3b',
    booth: '#ece6f2',
    boothTrim: '#2f5fae',
    roof: '#3a3348',
    glass: '#a8dcff',
    furniture: '#5a4f62',
    floor: '#6d6478',
    screen: '#6fe3ff',
    light: '#ffd9a0',
    sign: '#2b5fb8',
  },
  /**
   * The Player's Home: white walls and roofs, pale grey trim, slim dark window frames round sky-blue glass; warm wood
   * floors and stairs, the garage's grey concrete; the front door, the garage door, the railing's metal; the warm
   * lights inside and the neon line under the roof.
   */
  /**
   * The Club «Flamingo»: its facade, deep violet under a pink neon line; inside, the walls near black, the floor's
   * gloss, the stage's; the light the room is lit by; the neon round its walls, its door and on its sign; the dance
   * floor's tiles, lighting up in turn.
   */
  club: {
    facade: '#45206a',
    trim: '#45215f',
    inside: '#140b1f',
    floor: '#1b1326',
    carpet: '#2a1040',
    stage: '#0c0812',
    lamps: '#a35cff',
    pink: '#ff2e88',
    cyan: '#22e5ff',
    violet: '#b04dff',
    danceFloor: ['#ff2e88', '#22e5ff', '#b04dff', '#ffe14d', '#3dff9a'],
  },
  /** The Police Station (its building is a model): its sign's blue; its yard's paving and asphalt; the light inside; its signs. */
  policeStation: {
    band: '#1a479f',
    paving: '#c9c4bb',
    asphalt: '#3a3d44',
    /** The light of its lamps inside, a cool white. */
    lamps: '#f4f7ff',
    /**
     * Its signs: the boards, the police blue, white letters and the paler ones; the exits' green; paper and ink; red;
     * gold; cork, the notes pinned on it and the photographs; screens; the corridors and the rooms on the plans.
     */
    signs: {
      board: '#0f2349',
      blue: '#1a479f',
      letters: '#ffffff',
      faint: '#a9bde3',
      exit: '#0b8f45',
      paper: '#f4f1e8',
      ink: '#1b2433',
      grey: '#8a93a3',
      red: '#c62828',
      gold: '#f2c230',
      cork: '#b88a5a',
      note: '#fff07a',
      photo: '#d8d2c4',
      screen: '#0b1a2c',
      feed: '#2c4a52',
      floor: '#e7eaee',
      room: '#c9d6ea',
      skin: '#e8b48a',
    },
  },
  /** The Mansion: its walls and their trim, window frames and glass, floors, stairs, the roof terraces' stone, the pool, the Hedge. */
  mansion: {
    wall: '#fbf8f2',
    trim: '#d9cdb8',
    frame: '#2d3038',
    glass: '#9fe3ff',
    floor: '#b98a5e',
    stairs: '#d8b88f',
    deck: '#e6ddd0',
    garageFloor: '#8f9198',
    coping: '#f3efe8',
    water: '#36c6e0',
    metal: '#3b3f48',
    light: '#fff0d2',
    hedge: '#2f6b34',
    hedgeLight: '#4b8f45',
    post: '#ece6da',
  },
  home: {
    wall: '#f8f6f1',
    trim: '#dfe2e8',
    frame: '#3b4150',
    glass: '#a8ecff',
    floor: '#c8986a',
    /**
     * Its rooms' floors (see homeFloors.ts): the woods' shades and the gaps between their boards (the downstairs hall's
     * oak parquet, the upstairs hall's walnut boards, the second bedroom's maple); the bathroom's tiles and their grout;
     * the carpets in the first bedroom and the dressing room.
     */
    floors: {
      oak: { shades: ['#c8986a', '#bf8c5d', '#d3a474', '#c49163', '#b9875a'], gap: '#6b4a2f' },
      walnut: { shades: ['#6e4a33', '#64422e', '#7a5239', '#5d3e2b', '#735037'], gap: '#2b1b12' },
      maple: { shades: ['#e2c699', '#d9bc8d', '#e8cfa6', '#d4b585', '#dfc293'], gap: '#a3845f' },
      tiles: { light: '#f3f5f4', dark: '#86cdc7', grout: '#cfd6d6' },
      bedroomCarpet: '#b3a2cf',
      dressingCarpet: '#cfc5b8',
    },
    garageFloor: '#8f9198',
    door: '#2bb8b2',
    garageDoor: '#e9ebf0',
    metal: '#5a6070',
    light: '#fff0d2',
    neon: '#ff4fd8',
    /** Its furniture: fabrics, woods, ceramics, metal, the billiard felt, the bedding, the rug, the bar's lights. */
    furniture: {
      sofa: '#2bb8b2',
      cushion: '#ff8fc8',
      darkWood: '#4a3024',
      lightWood: '#b58358',
      closet: '#efe9e1',
      ceramic: '#f5f7fa',
      chrome: '#c9ced8',
      mirror: '#bcd9e8',
      felt: '#1d8a57',
      sheet: '#f3eee6',
      pillow: '#ffffff',
      doubleBlanket: '#7b5cd6',
      singleBlanket: '#ff8a5b',
      rug: '#a2559b',
      rugBorder: '#5b2c6f',
      laptop: '#3a3f4b',
      screen: '#6fd6ff',
      chair: '#30343f',
      pot: '#f4f1ec',
      earth: '#3b2a20',
      leaf: '#2f8f4e',
      leafLight: '#4fbf6a',
      wicker: '#c9a16a',
      clothes: ['#ff6f91', '#6fd6ff', '#ffd23f', '#ffffff', '#7b5cd6'],
      tvScreen: '#2c3fae',
      /** The arcade machines: each one's cabinet and its sign. */
      arcade: [
        ['#3b1f6b', '#ff4fd8'],
        ['#14505a', '#ffd23f'],
      ] as [string, string][],
      barBody: '#2a2234',
      barTop: '#ece6f2',
      stool: '#ff5fa8',
      lamp: '#ffe2b0',
      bottles: ['#ffb347', '#7cf2a0', '#6fd6ff', '#ff6f91'],
      balls: ['#ffffff', '#ffd23f', '#3a6cff', '#ff3b3b', '#7b2cbf', '#ff8c1a', '#1faa59', '#7a1f1f', '#111111'],
    },
    /** The posters on its walls. */
    posters: {
      frame: '#1c1a22',
      night: '#1a1033',
      purple: '#5b2a86',
      pink: '#ff4fa3',
      orange: '#ffa04d',
      sunTop: '#ffe066',
      sunBottom: '#ff4fa3',
      sky: '#8fe3ff',
      teal: '#1fb5b0',
      deepSea: '#14707a',
      foam: '#ffffff',
      neonPink: '#ff4fd8',
      neonBlue: '#4fd8ff',
      paper: '#f6efe3',
    },
  },
  /**
   * The Hospital: the light in its windows after dark, its lamps indoors; the grey concrete of the fence round its
   * grounds; its signs and posters: the dark boards, their letters and the fainter ones; the lines on the floor, each
   * leading to a department; the exits' green; paper and ink; a screen and the number called on it, the cafe's board; and
   * what is in the posters' pictures.
   */
  hospital: {
    windowLight: ['#ffe7b8', '#fff4dc', '#dcefff'],
    lamps: '#fff8ee',
    concrete: '#b9b5ae',
    post: '#c4c0b9',
    signs: {
      board: '#0f3a3d',
      letters: '#ffffff',
      faint: '#9cc9c5',
      lines: { yellow: '#f2b61f', red: '#cf2a30', blue: '#2f6fd0', green: '#2f9e57', teal: '#1c9c95' },
      exit: '#0b8f45',
      paper: '#f4f1e8',
      ink: '#1b2a30',
      floor: '#e9ece6',
      screen: '#0c1f33',
      called: '#1d4a63',
      slate: '#23282b',
      moon: '#ffe08a',
      skin: '#f2bd98',
      bear: '#9a5f38',
      bearFace: '#e9c39a',
    },
  },
  /**
   * Ocean Strip's Town Buildings: the paints their walls and accents (balconies, bands, awnings) come in, a pair for
   * each building in turn; the light in their windows after dark; the lamps in their Shops' ceilings, and the signs
   * over the Shops' windows (the board, the letters, the marks either side of them): the Pharmacy's white on green with
   * green crosses, the Gun Shop's red on black with yellow sights.
   */
  townBuildings: {
    paints: [
      { wall: '#f6c9bd', accent: '#3fa9ad' },
      { wall: '#bfe8df', accent: '#ef7fa4' },
      { wall: '#fde3a7', accent: '#4c8fc9' },
      { wall: '#d9c8f0', accent: '#2fb39a' },
      { wall: '#f9b8c8', accent: '#5b6fc4' },
      { wall: '#c9e3f5', accent: '#f08a5d' },
      { wall: '#f4efe4', accent: '#d9487a' },
      { wall: '#cdeccb', accent: '#a05fc7' },
    ],
    windowLight: ['#ffd59a', '#ffe6bf', '#ffc3e1', '#bfe8ff'],
    shopLamps: '#fff4e2',
    signs: {
      pharmacy: { board: '#0f8a4f', letters: '#ffffff', mark: '#2bff8a' },
      'gun-shop': { board: '#151319', letters: '#ff3b3b', mark: '#ffd23f' },
    },
  },
  /** A broadleaf shade tree: its bark, and the greens of its leaves. */
  shadeTree: { trunk: '#6b4a33', leaves: ['#4f8a3c', '#5e9a44', '#447a35', '#6aa64c'] },
  /** The plaza's floor: its tiles' two tones, laid in a checkerboard, and the grout between them. */
  plazaTiles: { tiles: ['#f1e2e6', '#dcc4cf'], grout: '#f8f1f2' },
  /** The flower beds round the fountain: their light granite kerbs, the soil, the leaves and the flowers' colours. */
  flowerBed: {
    granite: ['#e6ebf0', '#d9dfe6', '#f2f5f8'],
    specks: ['#9aa1a8', '#6c7178', '#2b2d31', '#b9bec4', '#d9c4c0'],
    soil: '#4a3426',
    leaves: ['#3f8f45', '#4fa34f', '#367a3c'],
    flowers: ['#ff4f7b', '#ffd23f', '#ff8a3d', '#c86bff', '#ffffff', '#ff2e63', '#7fd1ff'],
  },
  /** The plaza's furniture: the lawns' railing and the benches' cast-iron ends, their wooden slats, the bins. */
  park: { iron: '#22312b', slats: '#b0703f', bin: '#2f6b4f', binInside: '#141414' },
  /** What lies on the beaches and grows in the shallows. */
  beachLife: {
    shells: ['#f6ead8', '#f3c9b8', '#ecd2a8', '#fff4ea', '#e8b4a0', '#d9c2a5'],
    starfish: ['#ff7a45', '#f2593f', '#ff9f5a', '#e2557a', '#c9603a'],
    washedUp: ['#6f8a3a', '#5d7d36', '#8a8a3e', '#7a6a38'],
    growing: ['#4fb35a', '#3ea35f', '#78b84a', '#8fbf3e'],
  },
  /** The rope bridge's ropes and nets. */
  rope: { rope: '#d9c08a', net: '#c9ae78' },
  /** The low wooden fence between the promenade and the beach: weathered planks and darker posts. */
  beachFence: { rail: '#b8875a', post: '#86603f' },
  /** Palm Grove's houses, each in one of these: its walls, its tiled roof, its doors, shutters and trim; the lamps lit inside. */
  groveHouses: {
    paints: [
      { wall: '#f4b8c1', roof: '#c4573f', accent: '#1f8f94' },
      { wall: '#a9dcd6', roof: '#8a4b3c', accent: '#f0566f' },
      { wall: '#f7dfa0', roof: '#c9693f', accent: '#2f6fae' },
      { wall: '#c9c0ec', roof: '#6d5a86', accent: '#e0567e' },
      { wall: '#f6c39a', roof: '#a8443a', accent: '#157a78' },
      { wall: '#a8cdef', roof: '#54677f', accent: '#e8833a' },
      { wall: '#bfe3b4', roof: '#9c5a3c', accent: '#7a4fa0' },
      { wall: '#f3efe4', roof: '#cf6a48', accent: '#17a0a6' },
    ],
    windowLight: ['#ffcf87', '#ffdfa8', '#ffb56b'],
  },
  /**
   * The harbour: warehouses' corrugated walls and roofs, containers in their colours, the cranes' steel, dark parts
   * and warning lights.
   */
  harbour: {
    warehouses: ['#9fd3d0', '#f4b6c2', '#c9b6f2', '#ffd59e', '#b8e0b0'],
    warehouseRoof: '#6b5a7e',
    warehouseNeon: '#22e5ff',
    containers: ['#ff5c8a', '#22b8c9', '#ffb347', '#8a5cff', '#3fcf8e', '#ff7a45', '#f2f2f2'],
    crane: '#ffb03b',
    craneDark: '#4a3a5a',
    craneLight: '#ff2e88',
  },
  /** The fountain on Coral Heights' plaza: its pale stone sculpture, the water, and the water falling from its bowls. */
  fountain: { stone: '#eef0f2', water: '#3fb6c8', falling: '#cdf4ff' },
  /** A cornfield's corn: stalks and leaves, the paler leaves and the tassels on top; how it shows on the plan. */
  corn: { leaf: '#5f8f3a', leafLight: '#93b04c', tassel: '#e2c46a', plan: '#a9a24a' },
  /** A Wooden Fence: its weathered boards and darker posts. */
  woodenFence: { board: '#9a7650', post: '#6e5236' },
  surfaces: {
    road: '#3d3550',
    'parking-lot': '#4a4160',
    sidewalk: '#b9a7b8',
    park: '#5fbf7a',
    /** A garden's lawn, kept short and green. */
    lawn: '#4cae5e',
    /** A swimming pool's tiled floor and walls, pale blue. */
    pool: '#9fdcec',
    promenade: '#c99a6b',
    plaza: '#e0c9d2',
    field: '#b4b26e',
    /** The tilled earth between the rows of corn. */
    cornfield: '#7a5638',
    quay: '#a9a2b0',
    concrete: '#b3b0b6',
    /** A Military Base's apron, pale concrete slabs, and its runway's dark asphalt. */
    apron: '#a9a69f',
    runway: '#34323c',
    rocks: '#9b8f86',
    beach: '#f2d9a0',
    pier: '#9b7653',
    'shallow-water': '#d9c58f',
    'deep-water': '#1e4f6e',
  } satisfies Record<SurfaceKind, string>,
} as const;
