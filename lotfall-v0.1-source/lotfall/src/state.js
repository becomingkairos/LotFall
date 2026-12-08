// One shared, explicit game state. Systems read and write it; nothing hides state elsewhere.
export const G = {
  mode: 'loading', // loading | title | wheel | drop | play | over
  sandbox: false,
  time: 0,          // match clock (s)
  realTime: 0,
  frame: 0,
  dt: 0,
  mobile: false,
  quality: null,
  paused: false,
  modal: null,      // open panel name, pauses player input

  scene: null, camera: null, renderer: null, sun: null,
  world: null,      // terrain + statics API (see world/index.js)

  contenders: [],   // player + bots
  horses: [],
  dragons: [],
  arrows: [],
  containers: [],   // chests + loot sacks
  bulwarks: [],
  bulwarkBoxes: [],
  hooks: {},        // cross-system callbacks (onKill, onHoard)
  ui: null,         // HUD API, set by ui/hud.js
  amb: { wind: 0.1 },
  god: false,
  player: null,
  pale: null,
  feed: [],
  stats: { kills: 0, damage: 0, bestTier: 0, bestName: '', parries: 0, levelMax: 1 },
  test: { parries: 0, hits: 0, arrowHits: 0 },
};
