// render.js — turns duel state into the table you see: card faces, card
// backs with the suit hint glowing through, life bars, shells, banners.

import { SUITS, ABILITIES, suitSvg, suitBeatsLine } from './cards.js';

const $ = (id) => document.getElementById(id);

export function cardFace(card, { small = false } = {}) {
  const suit = SUITS[card.suit];
  const ability = ABILITIES[card.ability];
  const el = document.createElement('div');
  el.className = `card suit-${card.suit}${small ? ' card-small' : ''}`;
  el.style.setProperty('--suit', suit.color);
  el.style.setProperty('--suit-deep', suit.deep);
  el.style.setProperty('--suit-soft', suit.soft);
  const pips = '●'.repeat(card.cost);
  el.innerHTML = `
    <div class="card-band">
      <span class="card-value">${card.value}</span>
      <span class="card-suit-name">${suit.name}</span>
      <span class="card-cost" title="Cost ${card.cost} shells">${pips}<small>${card.cost}&#128026;</small></span>
    </div>
    <div class="card-art">${suitSvg(card.suit, small ? 38 : 56)}</div>
    <div class="card-name">${card.name}</div>
    <div class="card-beats">${suitBeatsLine(card.suit)}${suit.beats ? ' +3' : ''}</div>
    ${ability.label ? `<div class="card-ability"><b>${ability.label}</b> ${ability.text}</div>` : '<div class="card-ability plain">A steady lantern card.</div>'}
    <div class="card-corner">${card.value}</div>`;
  return el;
}

// The foe's committed card, face-down. The rim glows in its suit colour and
// a tag names the suit: that hint is the heart of the counter-play.
export function cardBack(card, { hint = true, revealedValue = null } = {}) {
  const suit = SUITS[card.suit];
  const el = document.createElement('div');
  el.className = 'card card-back';
  el.style.setProperty('--suit', suit.color);
  el.style.setProperty('--suit-deep', suit.deep);
  el.innerHTML = `
    <div class="back-moon">&#9790;</div>
    <div class="back-waves">&#8767;&#8767;&#8767;</div>
    ${hint ? `<div class="back-hint" style="background:${suit.color}">${suit.name} hint${revealedValue !== null ? ` &middot; value ${revealedValue}` : ''}</div>` : ''}`;
  return el;
}

export function handBack() {
  const el = document.createElement('div');
  el.className = 'card card-back hand-back';
  el.innerHTML = '<div class="back-moon">&#9790;</div>';
  return el;
}

function lifeFill(id, life, maxLife) {
  const fill = $(id);
  fill.style.width = `${Math.max(0, (life / maxLife) * 100)}%`;
  fill.className = life <= 6 ? 'low' : '';
}

export function renderShells(shells) {
  $('shells').innerHTML = `<span class="shell-label">Shells</span>` +
    Array.from({ length: 9 }, (_, i) =>
      `<span class="shell${i < shells ? ' full' : ''}">&#128026;</span>`).join('') +
    `<b>${shells}</b>`;
}

export function renderHud(state) {
  $('foe-name').textContent = state.foeInfo.name;
  $('foe-title').textContent = state.foeInfo.title;
  $('foe-avatar').textContent = state.foeInfo.avatar;
  $('foe-life').textContent = state.foe.life;
  $('you-life').textContent = state.you.life;
  lifeFill('foe-life-fill', state.foe.life, state.foe.maxLife);
  lifeFill('you-life-fill', state.you.life, state.you.maxLife);
  $('round-pill').textContent = `Round ${state.round}`;
  $('score-pill').textContent = `Clashes won  ${state.you.clashesWon} – ${state.foe.clashesWon}`;
  $('foe-deck-count').textContent = state.foe.deck.length;
  $('you-deck-count').textContent = state.you.deck.length;
  $('discard-count').textContent = state.discard.length;
  const top = state.discard[state.discard.length - 1];
  const discardTop = $('discard-top');
  discardTop.innerHTML = top ? `<span style="color:${SUITS[top.suit].color}">${top.value}</span>` : '';
  discardTop.style.borderColor = top ? SUITS[top.suit].color : '';
  renderShells(state.you.shells);
  renderFavored(state);
}

export function renderFavored(state) {
  const suit = SUITS[state.favored];
  $('favored').innerHTML =
    `<span class="favored-label">Favored suit this round</span>
     <span class="favored-chip" style="background:${suit.color}">${suitSvg(state.favored, 26)} ${suit.name} +2</span>
     <span class="favored-cycle">TIDE &#9654; EMBER &#9654; BLOOM &#9654; GALE &#9654; TIDE</span>`;
}

export function renderFoeHand(state) {
  const zone = $('foe-hand');
  zone.innerHTML = '';
  state.foe.hand.forEach(() => zone.appendChild(handBack()));
  const count = document.createElement('div');
  count.className = 'foe-hand-count';
  count.textContent = `${state.foe.hand.length} cards in hand`;
  zone.appendChild(count);
}

export function powerBreakdown(power, card, stance) {
  const parts = [`${power.base}`];
  if (power.suit) parts.push(`${power.suit > 0 ? '+' : ''}${power.suit} suit`);
  if (power.fav) parts.push(`+${power.fav} fav`);
  if (power.stance) parts.push(`${power.stance > 0 ? '+' : ''}${power.stance} ${stance}`);
  if (power.bonus) parts.push(`+${power.bonus} foe`);
  return `POWER ${power.total} <small>(${parts.join(' ')})</small>`;
}

export function clashBannerText(clash) {
  const you = SUITS[clash.playerCard.suit].name;
  const foe = SUITS[clash.foeCard.suit].name;
  if (clash.outcome === 'win') {
    const why = clash.youPower.suit > 0 ? `${you} beats ${foe} +3! ` : '';
    const blocked = clash.damageToFoe === 0 ? 'Shielded — no damage!' : `Foe takes ${clash.damageToFoe} damage!`;
    return { text: `${why}You win the clash. ${blocked}`, cls: 'banner-win' };
  }
  if (clash.outcome === 'lose') {
    const why = clash.foePower.suit > 0 ? `${foe} beats ${you} +3! ` : '';
    const blocked = clash.damageToYou === 0 ? 'Your shield holds — no damage!' : `You take ${clash.damageToYou} damage!`;
    return { text: `${why}Foe wins the clash. ${blocked}`, cls: 'banner-lose' };
  }
  return { text: `Dead even — both lanterns dim for 1.`, cls: 'banner-tie' };
}

export function spawnFloater(text, x, y, cls) {
  const el = document.createElement('div');
  el.className = `floater ${cls}`;
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  $('floaters').appendChild(el);
  setTimeout(() => el.remove(), 1700);
}

export function suitCycleHtml() {
  const order = ['tide', 'ember', 'bloom', 'gale'];
  return order.map((key) => {
    const s = SUITS[key];
    return `<span class="cycle-chip" style="background:${s.color}">${suitSvg(key, 24)} ${s.name}</span>`;
  }).join('<span class="cycle-arrow">beats &#9654;</span>') +
    '<span class="cycle-arrow">&#8635;</span>';
}
