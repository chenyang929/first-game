// 界面层：只做三件事——读数据、接输入、写状态。判断逻辑全在 lib.js。

import {
  MAX_GUESSES,
  todayIndex,
  placeFor,
  scoreGuess,
  settle,
  remaining,
  TIER_LABEL,
  ARROWS,
  POINTS,
  shareText
} from './lib.js';

const STORE_KEY = 'dailygeo:record:v2';
const TODAY_KEY = 'dailygeo:today:v1';

// --- 状态：今日进度与累计记录分开存 ---

function freshRecord() {
  return { v: 2, lastDay: null, streak: 0, max: 0, played: 0, won: 0, dist: [] };
}

function migrate(raw) {
  if (!raw || raw.v !== 2) return freshRecord();
  return Object.assign(freshRecord(), raw);
}

function loadRecord() {
  try {
    return migrate(JSON.parse(localStorage.getItem(STORE_KEY) || 'null'));
  } catch (e) {
    return freshRecord(); // 坏数据当新用户，绝不白屏
  }
}

function saveRecord() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(record));
  } catch (e) {
    /* 存储满或被禁用：本局照样能玩，只是不保留 */
  }
}

function loadToday(day) {
  try {
    const raw = JSON.parse(localStorage.getItem(TODAY_KEY) || 'null');
    if (!raw || raw.v !== 1 || raw.day !== day || !Array.isArray(raw.codes)) return [];
    return raw.codes;
  } catch (e) {
    return [];
  }
}

function saveToday(day) {
  try {
    localStorage.setItem(TODAY_KEY, JSON.stringify({ v: 1, day, codes: guesses.map((g) => g.code) }));
  } catch (e) {}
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
  share: document.getElementById('share-button'),
  toast: document.getElementById('toast')
};

const idx = todayIndex();
let record = loadRecord();
let places = [];
let answer = null;
let guesses = [];
let over = false;

async function init() {
  const res = await fetch('./data/places.json');
  const data = await res.json();
  places = data.places;
  answer = placeFor(idx, places);

  ui.day.textContent = '#' + idx;
  places.forEach((p) => ui.select.appendChild(new Option(p.name, p.code)));

  ui.streak.textContent = record.streak;
  ui.played.textContent = record.played;

  // 恢复今天的进度：刷新页面不等于重开一局
  const canned = loadToday(idx);
  canned.forEach((code) => {
    const p = places.find((x) => x.code === code);
    if (p) addGuess(p);
  });
  const last = guesses[guesses.length - 1];
  if (last && last.won) finish(true);
  else if (guesses.length >= MAX_GUESSES) finish(false);
  else if (guesses.length) ui.status.textContent = remaining({ guesses }) + ' guesses left today.';

  ui.button.addEventListener('click', guess);
  ui.select.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') guess();
  });
  ui.share.addEventListener('click', copyShare);
}

// --- 一局 ---

function guess() {
  if (over) return;
  const code = ui.select.value;  const p = places.find((x) => x.code === code);
  if (!p || guesses.some((g) => g.code === code)) return;

  const result = addGuess(p);
  saveToday(idx);

  if (result.won) {
    finish(true);
    return;
  }
  if (remaining({ guesses }) === 0) {
    finish(false);
    return;
  }
  ui.status.textContent =
    'Not yet — ' + TIER_LABEL[result.tier] + '. ' + remaining({ guesses }) + ' left.';
}

function addGuess(p) {
  const r = scoreGuess(p, answer);
  guesses.push(r);

  const row = document.createElement('li');
  row.className = 'guess ' + r.tier;
  row.innerHTML =
    '<span class="g-emoji">' + r.emoji + '</span>' +
    '<span class="g-name">' + r.name + '</span>' +
    '<span class="g-dir">' + ARROWS[r.dir] + ' ' + POINTS[r.dir] + '</span>' +
    '<span class="g-tier">' + TIER_LABEL[r.tier] + '</span>';
  ui.list.appendChild(row);
  return r;
}

function finish(won) {
  over = true;
  record = settle(record, idx, won, guesses.length);
  saveRecord();

  ui.streak.textContent = record.streak;
  ui.played.textContent = record.played;
  ui.button.disabled = true;
  ui.select.disabled = true;
  ui.share.hidden = false;

  if (won) {
    ui.status.innerHTML =
      '<strong>Got it: ' + answer.name + '</strong> in ' + guesses.length +
      ' guess' + (guesses.length === 1 ? '' : 'es') + '. Streak ' + record.streak + '.';
  } else {
    ui.status.innerHTML =
      '<strong>Out of guesses. It was ' + answer.name + '.</strong> Streak reset — back tomorrow.';
  }
}

// --- 分享：一段不点链接也能看懂的文本，不含答案 ---

async function copyShare() {
  const text = shareText({ idx, guesses }) + '\nplay: ' + location.origin + '/';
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
      flash('Copy failed — the text is in the status line.');
      ui.status.textContent = text;
    }
    document.body.removeChild(ta);
  }
}

function flash(msg) {
  ui.toast.textContent = msg;
  ui.toast.hidden = false;
  clearTimeout(flash.t);
  flash.t = setTimeout(() => (ui.toast.hidden = true), 1600);
}

init().catch((e) => {
  ui.status.textContent = 'Failed to load data: ' + e.message;
});
