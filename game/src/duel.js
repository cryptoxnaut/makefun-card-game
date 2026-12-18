// duel.js — pure duel rules: state, clashes, stances, damage. No DOM here,
// so the whole game can be simulated headlessly in tests.

import { buildDeck, shuffle, suitBonus, SUIT_ORDER } from './cards.js';
import { chooseFoeCard, chooseFoeStance } from './ai.js';

export const OPPONENTS = [
  { key: 'pip', name: 'Pip the Gull', title: 'Apprentice Ferryman', avatar: '\u{1F426}', life: 16, skill: 0, powerBonus: 0,
    blurb: 'Eager, splashy, easy to read.' },
  { key: 'sable', name: 'Captain Sable', title: 'Ferryman of the Reef', avatar: '\u{1F419}', life: 20, skill: 1, powerBonus: 1,
    blurb: 'Counts shells. +1 power every clash.' },
  { key: 'warden', name: 'The Moonferry Warden', title: 'Keeper of the Last Crossing', avatar: '\u{1F989}', life: 24, skill: 2, powerBonus: 2,
    blurb: 'Saves her Echoes. +2 power every clash.' },
];

export const STANCES = {
  strike: { power: 0, extraCost: 0 },
  guard: { power: -2, extraCost: 0 },
  surge: { power: 2, extraCost: 1 },
};

export const HAND_SIZE = 5;
export const MAX_SHELLS = 9;

function newFighter(life) {
  return { life, maxLife: life, shells: 5, hand: [], deck: [], clashesWon: 0 };
}

export function createDuel(opponentIndex, rng) {
  const foe = OPPONENTS[opponentIndex];
  const state = {
    opponentIndex,
    foeInfo: foe,
    you: newFighter(20),
    foe: newFighter(foe.life),
    discard: [],
    round: 0,
    favored: 'tide',
    phase: 'choosing', // choosing | resolved | over
    foeCommitted: null,
    foeStance: 'strike',
    lastClash: null,
    discardedThisRound: false,
    rng,
  };
  state.you.deck = shuffle(buildDeck(), rng);
  state.foe.deck = shuffle(buildDeck(), rng);
  drawUpTo(state, state.you);
  drawUpTo(state, state.foe);
  beginClash(state);
  return state;
}

export function drawUpTo(state, fighter) {
  while (fighter.hand.length < HAND_SIZE) {
    if (fighter.deck.length === 0) {
      if (state.discard.length === 0) break;
      fighter.deck = shuffle(state.discard.splice(0), state.rng);
    }
    fighter.hand.push(fighter.deck.pop());
  }
}

// A new clash: the foe commits face-down first. Its suit glows through the
// card back (the hint), so the player's pick is a real counter-play decision.
export function beginClash(state) {
  state.round += 1;
  state.favored = SUIT_ORDER[(state.round - 1) % SUIT_ORDER.length];
  state.phase = 'choosing';
  state.lastClash = null;
  state.discardedThisRound = false;
  if (state.round > 1) {
    state.you.shells = Math.min(MAX_SHELLS, state.you.shells + 2);
    state.foe.shells = Math.min(MAX_SHELLS, state.foe.shells + 2);
  }
  const pick = chooseFoeCard(state);
  state.foeCommitted = pick.card;
  state.foeStance = pick.stance;
  state.foe.hand = state.foe.hand.filter((c) => c.id !== pick.card.id);
  state.foe.shells -= pick.card.cost + STANCES[pick.stance].extraCost;
  return state;
}

export function cardCost(card, stance) {
  return card.cost + STANCES[stance].extraCost;
}

export function canAfford(state, card, stance) {
  return cardCost(card, stance) <= state.you.shells;
}

// Effective power: value (possibly swapped), suit cycle +3, favored suit +2,
// stance modifier. Returns a breakdown so the UI can explain every point.
export function effectivePower(card, foeCard, stance, favored, swapped) {
  const base = swapped ? foeCard.value : card.value;
  const suit = suitBonus(card.suit, foeCard.suit);
  const fav = card.suit === favored ? 2 : 0;
  const stancePower = STANCES[stance].power;
  return { base, suit, fav, stance: stancePower, total: base + suit + fav + stancePower };
}

function damageFor(diff, winnerCard, loserCard, loserStance) {
  let dmg = Math.min(5, 2 + Math.floor(diff / 3));
  if (winnerCard.ability === 'double') dmg = Math.min(8, dmg * 2);
  if (loserCard.ability === 'shield') return 0;
  if (loserStance === 'guard') dmg = Math.max(1, Math.floor(dmg / 2));
  return dmg;
}

// Resolve the player's chosen card against the foe's committed card.
export function resolveClash(state, playerCard, playerStance) {
  const foeCard = state.foeCommitted;
  const foeStance = state.foeStance;
  state.you.hand = state.you.hand.filter((c) => c.id !== playerCard.id);
  state.you.shells -= cardCost(playerCard, playerStance);

  const swapped = playerCard.ability === 'swap' || foeCard.ability === 'swap';
  const youPower = effectivePower(playerCard, foeCard, playerStance, state.favored, swapped);
  const foePower = effectivePower(foeCard, playerCard, foeStance, state.favored, swapped);
  foePower.bonus = state.foeInfo.powerBonus || 0;
  foePower.total += foePower.bonus;
  const diff = youPower.total - foePower.total;

  let damageToFoe = 0;
  let damageToYou = 0;
  let outcome = 'tie';
  if (diff > 0) {
    outcome = 'win';
    damageToFoe = damageFor(diff, playerCard, foeCard, foeStance);
    state.you.clashesWon += 1;
  } else if (diff < 0) {
    outcome = 'lose';
    damageToYou = damageFor(-diff, foeCard, playerCard, playerStance);
    state.foe.clashesWon += 1;
  } else {
    damageToFoe = foeCard.ability === 'shield' ? 0 : 1;
    damageToYou = playerCard.ability === 'shield' ? 0 : 1;
  }

  state.foe.life = Math.max(0, state.foe.life - damageToFoe);
  state.you.life = Math.max(0, state.you.life - damageToYou);
  state.discard.push(playerCard, foeCard);
  state.lastClash = {
    playerCard, foeCard, playerStance, foeStance, youPower, foePower,
    outcome, damageToFoe, damageToYou, swapped, favored: state.favored,
  };
  state.phase = (state.foe.life <= 0 || state.you.life <= 0) ? 'over' : 'resolved';
  state.winner = state.phase === 'over' ? (state.foe.life <= 0 && state.you.life > 0 ? 'you' : 'foe') : null;
  return state.lastClash;
}

// After a resolved clash both sides draw back up, then the foe commits again.
export function nextClash(state) {
  drawUpTo(state, state.you);
  drawUpTo(state, state.foe);
  return beginClash(state);
}

// Discard one card for +2 shells, once per clash. The escape hatch when a
// hand is all expensive cards, and a way to cycle toward a counter-suit.
export function discardForShells(state, card) {
  if (state.discardedThisRound || state.phase !== 'choosing') return false;
  state.you.hand = state.you.hand.filter((c) => c.id !== card.id);
  state.discard.push(card);
  state.you.shells = Math.min(MAX_SHELLS, state.you.shells + 2);
  state.discardedThisRound = true;
  drawUpTo(state, state.you);
  return true;
}

// Holding a Lantern (peek) card reveals the committed foe card's value.
export function foeValueRevealed(state) {
  return state.you.hand.some((c) => c.ability === 'peek');
}
