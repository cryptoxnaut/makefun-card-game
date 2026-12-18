// main.js — Moonferry Duel wiring: screens, mouse + keyboard input,
// the clash sequence with flips and floaters, and seeded screenshot states.

import { SUITS, makeRng, buildDeck } from './cards.js';
import {
  OPPONENTS, STANCES, createDuel, resolveClash, nextClash,
  discardForShells, canAfford, cardCost, foeValueRevealed,
} from './duel.js';
import {
  cardFace, cardBack, renderHud, renderFoeHand, powerBreakdown,
  clashBannerText, spawnFloater, suitCycleHtml,
} from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 20261218);
const shot = params.get('shot');

let state = null;
let opponentIndex = 1;
let selected = 0;
let stance = 'strike';
let busy = false;
let screen = 'title'; // title | duel | end

function fitStage() {
  const scale = Math.min(innerWidth / 1280, innerHeight / 800);
  $('stage').style.transform = `translate(-50%, -50%) scale(${scale})`;
}
addEventListener('resize', fitStage);

// ---------- title screen ----------
function renderTitle() {
  $('title-cycle').innerHTML = suitCycleHtml();
  const fan = $('title-fan');
  fan.innerHTML = '';
  const showcase = buildDeck().filter((c) =>
    (c.suit === 'tide' && c.value === 8) || (c.suit === 'ember' && c.value === 9) ||
    c.name === 'The Moonferry' || (c.suit === 'bloom' && c.value === 7) ||
    (c.suit === 'gale' && c.value === 6));
  showcase.forEach((card, i) => {
    const el = cardFace(card, { small: true });
    el.style.transform = `rotate(${(i - 2) * 9}deg) translateY(${Math.abs(i - 2) * 10}px)`;
    fan.appendChild(el);
  });
  const ladder = $('ladder');
  ladder.innerHTML = '';
  OPPONENTS.forEach((foe, i) => {
    const btn = document.createElement('button');
    btn.className = `ladder-card${i === opponentIndex ? ' chosen' : ''}`;
    btn.innerHTML = `<span class="ladder-avatar">${foe.avatar}</span>
      <b>${foe.name}</b><small>${foe.title}</small>
      <span class="ladder-life">&#10084; ${foe.life}</span><small>${foe.blurb}</small>`;
    btn.addEventListener('click', () => { opponentIndex = i; sfx.select(); renderTitle(); });
    ladder.appendChild(btn);
  });
}

function showTitle() {
  screen = 'title';
  $('title-screen').classList.remove('hidden');
  $('end-screen').classList.add('hidden');
  renderTitle();
}

// ---------- duel rendering ----------
function renderHand() {
  const zone = $('player-hand');
  zone.innerHTML = '';
  state.you.hand.forEach((card, i) => {
    const wrap = document.createElement('button');
    wrap.className = 'hand-card';
    const affordable = canAfford(state, card, stance);
    if (i === selected && state.phase === 'choosing') wrap.classList.add('selected');
    if (!affordable) wrap.classList.add('unaffordable');
    wrap.appendChild(cardFace(card));
    const key = document.createElement('span');
    key.className = 'key-badge';
    key.textContent = i + 1;
    wrap.appendChild(key);
    if (!affordable) {
      const need = document.createElement('span');
      need.className = 'need-badge';
      need.textContent = `needs ${cardCost(card, stance)} shells`;
      wrap.appendChild(need);
    }
    wrap.addEventListener('mouseenter', () => { if (!busy) { selected = i; renderHand(); updatePlayButton(); } });
    wrap.addEventListener('click', () => {
      if (busy || state.phase !== 'choosing') return;
      if (selected === i && wrap.dataset.armed === '1') playSelected();
      else { selected = i; wrap.dataset.armed = '1'; sfx.select(); renderHand(); updatePlayButton(); }
    });
    zone.appendChild(wrap);
  });
}

function renderArena() {
  const foeSlot = $('foe-slot');
  const youSlot = $('player-slot');
  foeSlot.innerHTML = '';
  youSlot.innerHTML = '';
  $('player-power').innerHTML = '';
  $('foe-power').innerHTML = '';
  const banner = $('clash-banner');

  if (state.phase === 'choosing') {
    const revealed = foeValueRevealed(state) ? state.foeCommitted.value : null;
    foeSlot.appendChild(cardBack(state.foeCommitted, { revealedValue: revealed }));
    $('foe-slot-label').textContent = revealed !== null
      ? `FOE COMMITTED — LANTERN REVEALS ${revealed}` : 'FOE COMMITTED — SUIT HINT GLOWS';
    const ghost = document.createElement('div');
    ghost.className = 'slot-ghost';
    ghost.innerHTML = 'your card<br>lands here';
    youSlot.appendChild(ghost);
    banner.textContent = '';
    banner.className = '';
  } else if (state.lastClash) {
    const clash = state.lastClash;
    const youEl = cardFace(clash.playerCard);
    const foeEl = cardFace(clash.foeCard);
    youEl.classList.add(clash.outcome === 'win' ? 'clash-winner' : 'clash-loser');
    foeEl.classList.add(clash.outcome === 'lose' ? 'clash-winner' : 'clash-loser');
    youSlot.appendChild(youEl);
    foeSlot.appendChild(foeEl);
    $('foe-slot-label').textContent = `FOE PLAYED — ${clash.foeStance.toUpperCase()}`;
    $('player-power').innerHTML = powerBreakdown(clash.youPower, clash.playerCard, clash.playerStance);
    $('foe-power').innerHTML = powerBreakdown(clash.foePower, clash.foeCard, clash.foeStance);
    const { text, cls } = clashBannerText(clash);
    banner.textContent = text;
    banner.className = cls;
  }
  $('btn-play').classList.toggle('hidden', state.phase !== 'choosing');
  $('btn-next').classList.toggle('hidden', state.phase !== 'resolved');
  $('stance-row').classList.toggle('hidden', state.phase !== 'choosing');
  $('hint-line').textContent = state.phase === 'choosing'
    ? 'Pick a card, choose a stance, then PLAY. Keys 1–5, Z/X/C stance, Enter plays, D discards.'
    : 'Enter or NEXT CLASH to draw up and face the next committed card.';
}

function updatePlayButton() {
  const card = state?.you.hand[selected];
  const btn = $('btn-play');
  if (!card) { btn.textContent = 'PLAY CARD ▶'; btn.disabled = true; return; }
  const cost = cardCost(card, stance);
  btn.textContent = `PLAY ${card.name.toUpperCase()} · ${cost}🐚 ▶`;
  btn.disabled = !canAfford(state, card, stance) || busy;
  document.querySelectorAll('.stance').forEach((el) =>
    el.classList.toggle('chosen', el.dataset.stance === stance));
}

function renderAll() {
  renderHud(state);
  renderFoeHand(state);
  renderHand();
  renderArena();
  updatePlayButton();
}

// ---------- flow ----------
function startDuel(index, duelSeed = seed + index * 7919) {
  opponentIndex = index;
  state = createDuel(index, makeRng(duelSeed));
  selected = 0;
  stance = 'strike';
  busy = false;
  screen = 'duel';
  $('title-screen').classList.add('hidden');
  $('end-screen').classList.add('hidden');
  sfx.start();
  sfx.draw();
  renderAll();
}

function playSelected() {
  if (busy || !state || state.phase !== 'choosing') return;
  const card = state.you.hand[selected];
  if (!card) return;
  if (!canAfford(state, card, stance)) {
    sfx.denied();
    $('hint-line').textContent = `Not enough shells for ${card.name}. Discard a card (D) for +2 shells.`;
    return;
  }
  busy = true;
  sfx.play();
  const foeCard = state.foeCommitted;
  // Flip reveal: show the foe card face-up with a flip, then resolve.
  const foeSlot = $('foe-slot');
  foeSlot.innerHTML = '';
  const flipped = cardFace(foeCard);
  flipped.classList.add('flip-in');
  foeSlot.appendChild(flipped);
  sfx.flip();
  setTimeout(() => {
    const clash = resolveClash(state, card, stance);
    selected = Math.min(selected, Math.max(0, state.you.hand.length - 1));
    busy = false;
    if (clash.outcome === 'win') sfx.clashWin();
    else if (clash.outcome === 'lose') sfx.clashLose();
    else sfx.tie();
    if (clash.damageToFoe === 0 && clash.outcome === 'win') sfx.shield();
    if (clash.damageToYou === 0 && clash.outcome === 'lose') sfx.shield();
    renderAll();
    if (clash.damageToFoe > 0) spawnFloater(`-${clash.damageToFoe} ❤`, 330, 96, 'hurt-foe');
    if (clash.damageToYou > 0) spawnFloater(`-${clash.damageToYou} ❤`, 330, 586, 'hurt-you');
    if (state.phase === 'over') setTimeout(showEnd, 1100);
  }, shot ? 30 : 620);
}

function advance() {
  if (!state || state.phase !== 'resolved' || busy) return;
  nextClash(state);
  selected = 0;
  stance = 'strike';
  sfx.draw();
  renderAll();
}

function discardSelected() {
  if (busy || !state || state.phase !== 'choosing') return;
  const card = state.you.hand[selected];
  if (!card) return;
  if (discardForShells(state, card)) {
    sfx.discard();
    selected = Math.min(selected, state.you.hand.length - 1);
    renderAll();
  } else {
    sfx.denied();
    $('hint-line').textContent = 'Already discarded this clash — one discard per round.';
  }
}

function showEnd() {
  screen = 'end';
  const won = state.winner === 'you';
  $('end-badge').textContent = won ? '🏆' : '🌊';
  $('end-title').textContent = won ? 'VICTORY!' : 'DEFEAT';
  $('end-title').className = won ? 'end-win' : 'end-lose';
  $('end-line').textContent = won
    ? `You out-read ${state.foeInfo.name}. The ferry crosses under your lantern.`
    : `${state.foeInfo.name} keeps the crossing tonight. Read the glowing hint and counter its suit.`;
  $('end-stats').innerHTML = `
    <div><b>${state.you.life}</b><small>your life left</small></div>
    <div><b>${state.foe.life}</b><small>foe life left</small></div>
    <div><b>${state.you.clashesWon} – ${state.foe.clashesWon}</b><small>clashes won</small></div>
    <div><b>${state.round}</b><small>rounds</small></div>`;
  $('btn-next-foe').classList.toggle('hidden', !(won && opponentIndex < OPPONENTS.length - 1));
  $('end-screen').classList.remove('hidden');
  if (won) sfx.victory(); else sfx.defeat();
}

// ---------- help ----------
function renderHelp() {
  $('help-body').innerHTML = `
    <p>Each clash, your foe commits a card <b>face-down</b> — but its rim glows
    with its suit. You answer with one card from your hand. Higher
    <b>power</b> wins and deals damage. First to 0 life loses.</p>
    <div class="suit-cycle">${suitCycleHtml()}</div>
    <ul>
      <li><b>Suit cycle +3:</b> TIDE beats EMBER, EMBER beats BLOOM, BLOOM beats GALE, GALE beats TIDE. MOON cards are wild.</li>
      <li><b>Favored suit +2:</b> the favored suit rotates every round and is shown above the table.</li>
      <li><b>Shells 🐚</b> pay card costs (pips on the card). You gain +2 each round; discard a card (D) for +2 more, once per clash.</li>
      <li><b>Stances:</b> STRIKE is plain, GUARD is −2 power but halves damage you take, SURGE is +2 power for +1 shell.</li>
      <li><b>SHIELD</b> (value 2 and Aegis Shell): lose a clash, take no damage.</li>
      <li><b>ECHO</b> (value 9 and The Moonferry): win a clash, damage doubles.</li>
      <li><b>CROSS</b> (Crosscurrent): swap values with the foe card — small card, big theft.</li>
      <li><b>LANTERN</b> (Lantern Keeper): while it sits in your hand, the foe's exact value is revealed.</li>
      <li>Ties dim both lanterns: each side takes 1.</li>
    </ul>
    <p>Keys: 1–5 pick a card · ←/→ move · Z/X/C stance · Enter play / next ·
    D discard · H help · M mute · Esc pause. Mouse: hover to raise, click to
    select, click again (or PLAY) to commit.</p>`;
}

// ---------- input ----------
$('btn-start').addEventListener('click', () => startDuel(opponentIndex));
$('btn-play').addEventListener('click', playSelected);
$('btn-next').addEventListener('click', advance);
$('btn-discard').addEventListener('click', discardSelected);
$('btn-rematch').addEventListener('click', () => startDuel(opponentIndex, seed + Date.now() % 100000));
$('btn-next-foe').addEventListener('click', () => startDuel(Math.min(2, opponentIndex + 1)));
$('btn-end-title').addEventListener('click', showTitle);
$('btn-quit-title').addEventListener('click', () => { $('pause-screen').classList.add('hidden'); showTitle(); });
$('btn-help').addEventListener('click', () => { renderHelp(); $('help-screen').classList.remove('hidden'); });
$('btn-pause').addEventListener('click', () => { if (screen === 'duel') $('pause-screen').classList.remove('hidden'); });
$('btn-mute').addEventListener('click', toggleMute);
document.querySelectorAll('.panel-close').forEach((btn) =>
  btn.addEventListener('click', () => $(btn.dataset.close).classList.add('hidden')));
document.querySelectorAll('.stance').forEach((btn) =>
  btn.addEventListener('click', () => setStance(btn.dataset.stance)));

function setStance(next) {
  stance = next;
  sfx.select();
  if (state) { renderHand(); updatePlayButton(); }
}

function toggleMute() {
  setMuted(!isMuted());
  $('btn-mute').innerHTML = isMuted() ? '🔇 Muted' : '🔊 Sound';
}

addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === 'm') { toggleMute(); return; }
  if (key === 'h') { renderHelp(); $('help-screen').classList.toggle('hidden'); return; }
  if (key === 'escape') {
    if (!$('help-screen').classList.contains('hidden')) $('help-screen').classList.add('hidden');
    else if (screen === 'duel') $('pause-screen').classList.toggle('hidden');
    return;
  }
  if (screen === 'title') {
    if (key === 'enter' || key === ' ') { event.preventDefault(); startDuel(opponentIndex); }
    if (key === 'arrowleft') { opponentIndex = Math.max(0, opponentIndex - 1); renderTitle(); }
    if (key === 'arrowright') { opponentIndex = Math.min(2, opponentIndex + 1); renderTitle(); }
    return;
  }
  if (screen === 'end') {
    if (key === 'enter') startDuel(opponentIndex, seed + Date.now() % 100000);
    return;
  }
  if (!state || busy) return;
  if (key >= '1' && key <= '9') {
    const i = Number(key) - 1;
    if (i < state.you.hand.length) { selected = i; sfx.select(); renderHand(); updatePlayButton(); }
  } else if (key === 'arrowleft') {
    selected = Math.max(0, selected - 1); renderHand(); updatePlayButton();
  } else if (key === 'arrowright') {
    selected = Math.min(state.you.hand.length - 1, selected + 1); renderHand(); updatePlayButton();
  } else if (key === 'z') setStance('strike');
  else if (key === 'x') setStance('guard');
  else if (key === 'c') setStance('surge');
  else if (key === 'd') discardSelected();
  else if (key === 'enter' || key === ' ') {
    event.preventDefault();
    if (state.phase === 'choosing') playSelected();
    else if (state.phase === 'resolved') advance();
  }
});

// ---------- seeded screenshot / demo states (real renders of this code) ----------
function bestCounterIndex() {
  let best = 0; let bestScore = -Infinity;
  state.you.hand.forEach((card, i) => {
    if (!canAfford(state, card, 'strike')) return;
    const beats = SUITS[card.suit].beats === state.foeCommitted.suit ? 3 : 0;
    const beaten = SUITS[state.foeCommitted.suit].beats === card.suit ? -3 : 0;
    const score = card.value + beats + beaten + (card.suit === state.favored ? 2 : 0) - card.cost * 0.4;
    if (score > bestScore) { bestScore = score; best = i; }
  });
  return best;
}

function playOutDuel(policy) {
  let guard = 0;
  while (state.phase !== 'over' && guard++ < 90) {
    policy();
    resolveClash(state, state.you.hand[selected], stance);
    if (state.phase === 'resolved') nextClash(state);
  }
}

function strongPolicy() {
  selected = bestCounterIndex();
  stance = 'strike';
}

function weakPolicy() {
  const weakest = state.you.hand
    .map((card, i) => ({ card, i }))
    .filter(({ card }) => canAfford(state, card, 'strike'))
    .sort((a, b) => a.card.value - b.card.value)[0];
  selected = weakest ? weakest.i : 0;
  stance = 'guard';
}

function setupShot() {
  if (!shot) { showTitle(); return; }
  if (shot === 'title') { opponentIndex = 1; showTitle(); return; }
  if (shot === 'table' || shot === 'clash') {
    // Play real clashes until the table shows a duel in motion frozen on a
    // clash the player won by countering the hinted suit: life totals,
    // score, discard and both hands all tell the story for the cover.
    for (let attempt = 0; attempt < 60; attempt++) {
      startDuel(1, seed + attempt * 104729);
      for (let n = 0; n < 3 && state.phase === 'choosing'; n++) {
        strongPolicy();
        resolveClash(state, state.you.hand[selected], stance);
        if (state.phase === 'resolved') nextClash(state);
      }
      if (state.phase !== 'choosing') continue;
      strongPolicy();
      stance = canAfford(state, state.you.hand[selected], 'surge') ? 'surge' : 'strike';
      resolveClash(state, state.you.hand[selected], stance);
      const clash = state.lastClash;
      const affordable = state.you.hand.filter((c) => c.cost <= state.you.shells).length;
      if (state.phase === 'resolved' && clash.outcome === 'win' &&
          clash.damageToFoe >= 3 && state.you.hand.length >= 4 &&
          state.you.shells >= 3 && affordable >= 3 &&
          state.foe.life >= 6 && state.foe.life <= 16 && state.you.life <= 19) break;
    }
    renderAll();
    spawnFloater(`-${state.lastClash.damageToFoe} ❤`, 330, 96, 'hurt-foe');
    return;
  }
  if (shot === 'win' || shot === 'loss') {
    // Fast-forward real duels with a simple policy until the wanted ending
    // happens; the loss policy deliberately answers with the weakest card.
    const wantWinner = shot === 'win' ? 'you' : 'foe';
    for (let attempt = 0; attempt < 80; attempt++) {
      startDuel(1, seed + attempt * 15485863);
      playOutDuel(shot === 'win' ? strongPolicy : weakPolicy);
      if (state.winner === wantWinner) break;
    }
    renderAll();
    showEnd();
  }
}

fitStage();
setupShot();
// Exposed for headless play-tests: drive the same handlers a player uses.
window.moonferry = {
  get state() { return state; },
  get screen() { return screen; },
  startDuel, playSelected, advance, discardSelected, setStance,
  select(i) { selected = i; renderHand(); updatePlayButton(); },
};
