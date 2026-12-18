// ai.js — how each ferryman commits a card. The foe plays first and its suit
// glows through the back, so the AI must weigh: raw value, the favored suit,
// shell economy, saving Echo (double) cards for a favored round, shielding
// at low life, and not wasting a 9 when the player can simply counter it.

import { suitBonus } from './cards.js';

const STANCE_COST = { strike: 0, guard: 0, surge: 1 };

function affordable(state, card, stance) {
  return card.cost + STANCE_COST[stance] <= state.foe.shells;
}

// Expected power against a typical player counter: the player sees our suit,
// so assume they answer with the suit that beats us about half the time.
function expectedPower(state, card, stance) {
  let power = card.value;
  if (card.suit === state.favored) power += 2;
  if (card.suit !== 'moon') power -= 1.5; // likely countered: half of -3
  if (stance === 'surge') power += 2;
  if (stance === 'guard') power -= 2;
  return power;
}

function scoreCard(state, card, stance) {
  const skill = state.foeInfo.skill;
  const rng = state.rng;
  let score = expectedPower(state, card, stance);
  score -= (card.cost + STANCE_COST[stance]) * 0.55; // shell economy
  if (card.ability === 'double') {
    // Echo pays off only on a win: prize it when favored, save it otherwise.
    score += card.suit === state.favored ? 2.4 : -1.2 * skill;
  }
  if (card.ability === 'shield') {
    score += state.foe.life <= 8 ? 2.2 : 0.4; // a shield is a life-line late
  }
  if (card.ability === 'swap') score += 0.8; // turns a small card into a big one
  if (card.ability === 'peek') score -= 0.6; // its gift is wasted on the foe side
  if (skill >= 2 && card.value >= 9 && state.you.life > 10 && card.suit !== state.favored) {
    score -= 1.6; // the Warden does not throw her best card into a counter
  }
  if (skill >= 1 && state.you.life <= 6) score += card.value * 0.35; // go for the kill
  if (stance === 'guard') score += state.foe.life <= 8 ? 1.4 : -0.8;
  if (stance === 'surge') score += state.foe.shells >= 6 ? 0.5 : -0.7;
  // Noise by skill: Pip splashes around, the Warden barely wavers.
  const noise = [4.5, 1.8, 0.5][skill] ?? 1.8;
  score += (rng() * 2 - 1) * noise;
  return score;
}

export function chooseFoeCard(state) {
  const options = [];
  for (const card of state.foe.hand) {
    for (const stance of ['strike', 'guard', 'surge']) {
      if (affordable(state, card, stance)) options.push({ card, stance });
    }
  }
  if (options.length === 0) {
    // Broke: commit the cheapest card on strike anyway; shells refill next clash.
    const cheapest = state.foe.hand.slice().sort((a, b) => a.cost - b.cost)[0];
    return { card: cheapest, stance: 'strike' };
  }
  let best = options[0];
  let bestScore = -Infinity;
  for (const option of options) {
    const s = scoreCard(state, option.card, option.stance);
    if (s > bestScore) { bestScore = s; best = option; }
  }
  return best;
}

// Kept for readability at call sites that only need the stance logic named.
export function chooseFoeStance(state, card) {
  return chooseFoeCard({ ...state, foe: { ...state.foe, hand: [card] } }).stance;
}

export { suitBonus };
