// 界面层：只做三件事——读数据、接输入、写状态。判断逻辑全在 lib.js。

import {
  todayIndex,
  placeFor,
  distanceKm,
  bearingDeg,
  octant,
  ARROWS,
  POINTS,
  heatTier,
  TIER_LABEL,
  gridEmoji,
  shareText
} from './lib.js';

const STORE_KEY = 'dailygeo:v2';
const WIN_KM = 150;

// --- 状态：今日进度与累计记录分开存 ---

function fresh() {
  return { v: 2, lastDay: null, streak: 0, max: 0, played: 0, won: 0, dist: [] };
}

function migrate(raw) {
  if (!raw || raw.v !== 2) return fresh();
  return Object.assign(fresh(), raw);
}

function load() {
  try {
    return migrate(JSON.parse(localStorage.getItem(STORE_KEY) || 'null'));
  } catch (e) {
    return fresh(); // 坏数据当新用户，绝不白屏
  }
}

function save(state) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch (e) {
    /* 存储满或被禁用：本局照样能玩 */
  }
}

// --- 启动 ---

const ui = {
  day: document.getElementById('day-number'),
  select: document.getElementById('guess-select'),
  button: document.getElementById('guess-button'),
  list: document.getElementById('guess-list'),
  status: document.getElementById('status'),
  streak: document.getElementById('stat-streak'),
  played: document.getElementById('stat-played'),
  share: document.getElementById('share-button')
};

const idx = todayIndex();
const state = load();
let places = [];
let answer = null;
let guesses = [];
let solved = false;

async function init() {
  const res = await fetch('./data/places.json');
  const data = await res.json();
  places = data.places;
  answer = placeFor(idx, places);

  ui.day.textContent = '#' + idx;
  places.forEach((p) => ui.select.appendChild(new Option(p.name, p.code)));

  ui.streak.textContent = state.streak;
  ui.played.textContent = state.played;

  ui.button.addEventListener('click', guess);
  ui.select.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') guess();
  });
  ui.share.addEventListener('click', copyShare);
}

// --- 一局 ---

function guess() {
  if (solved) return;
  const code = ui.select.value;
  const p = places.find((x) => x.code === code);
  if (!p || guesses.some((g) => g.code === code)) return;

  const km = distanceKm(p, answer);
  const dir = octant(bearingDeg(p, answer));
  guesses.push({ code, km });

  const row = document.createElement('li');
  row.className = 'guess ' + heatTier(km);
  row.innerHTML =
    '<span class="g-emoji">' + gridEmoji(km) + '</span>' +
    '<span class="g-name">' + p.name + '</span>' +
    '<span class="g-dir">' + ARROWS[dir] + ' ' + POINTS[dir] + '</span>' +
    '<span class="g-tier">' + TIER_LABEL[heatTier(km)] + '</span>';
  ui.list.appendChild(row);

  if (km <= WIN_KM) {
    solved = true;
    finish(true);
  } else {
    ui.status.textContent = 'Try again — ' + TIER_LABEL[heatTier(km)] + '.';
  }
}

function finish(won) {
  const day = idx;
  if (state.lastDay === day) {
    ui.status.textContent = 'Already played today. Come back tomorrow.';
    return;
  }
  const before = state.streak;
  if (won) {
    state.streak = state.lastDay === day - 1 ? before + 1 : 1;
    state.won += 1;
  } else {
    state.streak = 0;
  }
  state.played += 1;
  state.lastDay = day;
  state.max = Math.max(state.max, state.streak);
  state.dist.push(guesses.length);
  save(state);

  ui.streak.textContent = state.streak;
  ui.played.textContent = state.played;
  ui.button.disabled = true;
  ui.select.disabled = true;
  ui.share.hidden = false;

  if (won) {
    ui.status.innerHTML =
      '<strong>Got it: ' + answer.name + '</strong> in ' + guesses.length +
      ' guess' + (guesses.length === 1 ? '' : 'es') + '. Streak ' + state.streak + '.';
  }
}

// --- 分享：复制一段不点链接也能看懂的文本 ---

async function copyShare() {
  const text = shareText({ idx, guesses, places }) + '\nplay: ' + location.origin + '/';
  try {
    await navigator.clipboard.writeText(text);
    flash('Copied.');
  } catch (e) {
    // Clipboard API 在非 HTTPS 或被拒绝时不可用，退回选中复制
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      flash('Copied.');
    } catch (err) {
      flash('Copy failed — select the text below.');
      ui.status.textContent = text;
    }
    document.body.removeChild(ta);
  }
}

function flash(msg) {
  const n = document.getElementById('toast');
  n.textContent = msg;
  n.hidden = false;
  clearTimeout(flash.t);
  flash.t = setTimeout(() => (n.hidden = true), 1600);
}

init().catch((e) => {
  ui.status.textContent = 'Failed to load data: ' + e.message;
});