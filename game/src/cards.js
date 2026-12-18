// cards.js — the Moonferry deck: four suits in a cycle, plus moon specials.
// Every card face is drawn from this data; there are no image assets.

export const SUITS = {
  tide:  { key: 'tide',  name: 'TIDE',  beats: 'ember', color: '#19b8d6', deep: '#0b5d78', soft: '#d9f4fb', glyph: 'wave' },
  ember: { key: 'ember', name: 'EMBER', beats: 'bloom', color: '#f06a1d', deep: '#8a3405', soft: '#ffe7d6', glyph: 'flame' },
  bloom: { key: 'bloom', name: 'BLOOM', beats: 'gale',  color: '#e5488c', deep: '#7c1d49', soft: '#fde0ee', glyph: 'petal' },
  gale:  { key: 'gale',  name: 'GALE',  beats: 'tide',  color: '#7c5cd6', deep: '#3d2680', soft: '#e7e0fb', glyph: 'spiral' },
  moon:  { key: 'moon',  name: 'MOON',  beats: null,    color: '#c99a1b', deep: '#6d5205', soft: '#fdf3d0', glyph: 'moon' },
};

export const SUIT_ORDER = ['tide', 'ember', 'bloom', 'gale'];

// One evocative name per suit and value (2..9). Value 2 guards, value 9 doubles.
const NAMES = {
  tide:  ['Driftling', 'Kelp Runner', 'Reef Singer', 'Current Dancer', 'Harbor Seal', 'Breaker', 'Deep Bell', 'Leviathan Wake'],
  ember: ['Cinder Imp', 'Coal Sprite', 'Kiln Dancer', 'Forge Hound', 'Ash Phoenix', 'Magma Ram', 'Sunforge', 'Heart of Coals'],
  bloom: ['Petal Mouse', 'Vine Skipper', 'Orchid Fox', 'Thorn Dancer', 'Lotus Crane', 'Bramble Bear', 'Night Garden', 'First Blossom'],
  gale:  ['Draft Sprite', 'Kite Runner', 'Cloud Shepherd', 'Storm Dancer', 'Zephyr Hawk', 'Cyclone', 'Sky Bell', 'The Long Gust'],
};

export const ABILITIES = {
  none:   { label: '',        text: '' },
  shield: { label: 'SHIELD',  text: 'If you lose, take no damage.' },
  double: { label: 'ECHO',    text: 'If you win, damage is doubled.' },
  swap:   { label: 'CROSS',   text: 'Swap values with the foe card.' },
  peek:   { label: 'LANTERN', text: 'In hand: reveals the foe value.' },
};

function costForValue(value) {
  if (value <= 4) return 1;
  if (value <= 7) return 2;
  return 3;
}

let nextId = 1;
function makeCard(suit, value, name, ability, cost) {
  return { id: nextId++, suit, value, name, ability, cost: cost ?? costForValue(value) };
}

// A fresh 36-card deck: 4 suits x values 2..9, plus four moon specials.
export function buildDeck() {
  const deck = [];
  for (const suit of SUIT_ORDER) {
    for (let value = 2; value <= 9; value++) {
      const ability = value === 2 ? 'shield' : value === 9 ? 'double' : 'none';
      deck.push(makeCard(suit, value, NAMES[suit][value - 2], ability));
    }
  }
  deck.push(makeCard('moon', 7, 'The Moonferry', 'double', 3));
  deck.push(makeCard('moon', 5, 'Lantern Keeper', 'peek', 2));
  deck.push(makeCard('moon', 4, 'Crosscurrent', 'swap', 1));
  deck.push(makeCard('moon', 6, 'Aegis Shell', 'shield', 2));
  return deck;
}

// +3 when your suit beats theirs, -3 when theirs beats yours, else 0.
// Moon cards are wild: they neither beat nor are beaten.
export function suitBonus(mySuit, foeSuit) {
  if (mySuit === 'moon' || foeSuit === 'moon') return 0;
  if (SUITS[mySuit].beats === foeSuit) return 3;
  if (SUITS[foeSuit].beats === mySuit) return -3;
  return 0;
}

export function suitBeatsLine(suit) {
  const beaten = SUITS[suit].beats;
  return beaten ? `beats ${SUITS[beaten].name}` : 'wild suit';
}

// Inline SVG suit mark, drawn in the suit colour. Shape + colour both speak,
// so suits stay readable at thumbnail size and for colour-blind players.
export function suitSvg(suit, size = 64) {
  const c = SUITS[suit].color;
  const d = SUITS[suit].deep;
  const shapes = {
    wave: `<path d="M6 26 Q18 10 30 26 T54 26" fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round"/>
           <path d="M6 42 Q18 26 30 42 T54 42" fill="none" stroke="${d}" stroke-width="7" stroke-linecap="round"/>`,
    flame: `<path d="M30 4 C38 18 50 24 50 38 A20 20 0 1 1 10 38 C10 26 20 20 24 10 C26 16 28 18 30 20 C29 14 29 8 30 4 Z" fill="${c}"/>
            <path d="M30 30 C34 36 38 38 38 44 A8 8 0 1 1 22 44 C22 38 27 35 30 30 Z" fill="#ffd166"/>`,
    petal: `<g fill="${c}"><ellipse cx="30" cy="16" rx="9" ry="14"/><ellipse cx="46" cy="30" rx="14" ry="9"/>
            <ellipse cx="30" cy="46" rx="9" ry="14"/><ellipse cx="14" cy="30" rx="14" ry="9"/></g>
            <circle cx="30" cy="30" r="8" fill="#ffd166" stroke="${d}" stroke-width="3"/>`,
    spiral: `<path d="M30 30 m0 -4 a4 4 0 0 1 4 4 a8 8 0 0 1 -8 8 a13 13 0 0 1 -13 -13 a19 19 0 0 1 19 -19 a24 24 0 0 1 24 24"
             fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round"/>
             <circle cx="30" cy="30" r="4" fill="${d}"/>`,
    moon: `<path d="M42 6 A26 26 0 1 0 42 54 A20 20 0 1 1 42 6 Z" fill="${c}"/>
           <circle cx="46" cy="16" r="4" fill="${d}"/><circle cx="52" cy="30" r="3" fill="${d}"/>`,
  };
  return `<svg viewBox="0 0 60 60" width="${size}" height="${size}" aria-hidden="true">${shapes[SUITS[suit].glyph]}</svg>`;
}

// Deterministic RNG so screenshot states and play-tests can seed a duel.
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function rng() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function shuffle(cards, rng) {
  const out = cards.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
