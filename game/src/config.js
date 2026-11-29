// Jembatan Runtuh — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

// Fixed simulation step: 60 updates a second whatever the display rate.
export const STEP = 1 / 60;

// Gravity in px/s^2, and the Verlet damping applied each step.
export const GRAVITY = 1500;
export const DAMPING = 0.999;

// Solver passes per step; more passes = stiffer bridges, slower sim.
export const SOLVER_ITERATIONS = 10;

// The two cliffs and the valley floor (static rectangles: x, y, w, h).
export const CLIFF_LEFT = { x: -40, y: 470, w: 420, h: 290 };
export const CLIFF_RIGHT = { x: 900, y: 470, w: 420, h: 290 };
export const VALLEY_FLOOR = { x: -40, y: 700, w: 1360, h: 60 };
export const GAP = { left: 380, right: 900, top: 470 };

// Budget: a build may spend at most this many "credits" of parts.
export const BUDGET = 40;

// Node radii and masses, by part kind.
export const PARTS = {
  wood:   { cost: 2, length: 120, mass: 1.0, radius: 7,  breakStrain: 0.16, colour: '#b07a3e' },
  steel:  { cost: 4, length: 150, mass: 1.6, radius: 6,  breakStrain: 0.07, colour: '#8fa3b5' },
  rope:   { cost: 1, length: 140, mass: 0.2, radius: 3,  breakStrain: 0.30, colour: '#d8c08a' },
  wheel:  { cost: 3, length: 0,   mass: 1.2, radius: 26, breakStrain: 1,    colour: '#3a3f4a' },
  weight: { cost: 3, length: 0,   mass: 9.0, radius: 24, breakStrain: 1,    colour: '#4a4f5a' },
  bomb:   { cost: 2, length: 0,   mass: 0.8, radius: 18, breakStrain: 1,    colour: '#20242e' },
};

// The load the gap challenge asks the bridge to hold, in kg (1 mass unit = 25 kg).
export const CHALLENGE_LOAD_KG = 225;

export const PALETTE = {
  skyTop: '#7ec8ee',
  skyBottom: '#dceffb',
  sun: '#ffd94d',
  cloud: '#ffffff',
  cliffRock: '#8a6a4a',
  cliffRockDark: '#6d5238',
  cliffGrass: '#5da24a',
  cliffGrassDark: '#47853a',
  valley: '#7a5c40',
  wood: '#b07a3e',
  woodDark: '#8a5c28',
  woodLight: '#d09a58',
  steel: '#8fa3b5',
  steelDark: '#5f7285',
  rope: '#d8c08a',
  panel: '#232a36',
  panelEdge: '#3a4557',
  text: '#f4f7fa',
  muted: '#aeb8c6',
  accent: '#ffb02e',
  danger: '#e5534b',
  good: '#43b581',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const BEST_KEY = 'jembatan-runtuh.best';
