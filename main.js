// ปุ่ม เสียง หน้าต่างเมนู การบันทึก และลูปหลัก
const $ = id => document.getElementById(id);
const SAVE_KEY = 'chain-reaction-v2';
// run = เกมหนึ่งรอบ ตั้งแต่ด่าน 1 จนผ่านด่านสุดท้าย เงิน อัปเกรด และจำนวนระเบิดสะสมอยู่ในนี้
const newRun = () => ({ level: 0, coins: 0, perks: { bomb: 0, range: 0, fuse: 0 }, bombs: {}, done: false });
let save = { muted: false, stars: {}, scores: {}, fewest: {}, bestTotal: 0, run: newRun() };
try { save = { ...save, ...JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') }; } catch { /* เล่นต่อได้โดยไม่บันทึก */ }
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* เช่นเดียวกัน */ } };

// ---------- เสียงสังเคราะห์ ไม่ต้องใช้ไฟล์ ----------
let audio = null, noise = null;
function wakeAudio() {
  if (audio) return;
  try {
    audio = new AudioContext();
    noise = audio.createBuffer(1, audio.sampleRate / 2, audio.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch { audio = null; }
}
function env(node, vol, dur) {
  const g = audio.createGain(), t = audio.currentTime;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  node.connect(g).connect(audio.destination); node.start(t); node.stop(t + dur);
}
function tone(type, from, to, dur, vol) {
  const o = audio.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(from, audio.currentTime);
  o.frequency.exponentialRampToValueAtTime(to, audio.currentTime + dur);
  env(o, vol, dur);
}
function boom(rate, dur, vol) {
  const s = audio.createBufferSource(); s.buffer = noise; s.playbackRate.value = rate; env(s, vol, dur);
}
const SOUNDS = {
  place: () => tone('sine', 300, 180, 0.1, 0.2),
  fire: () => { boom(0.25, 0.4, 0.35); tone('sine', 120, 40, 0.35, 0.35); },
  ice: () => { tone('triangle', 1500, 700, 0.3, 0.14); tone('sine', 2200, 1200, 0.2, 0.08); },
  elec: () => { tone('sawtooth', 900, 120, 0.25, 0.1); boom(1.5, 0.15, 0.12); },
  keg: () => { boom(0.14, 0.5, 0.5); tone('sine', 90, 30, 0.5, 0.45); },
  chain: n => tone('triangle', 330 * 2 ** (Math.min(n, 16) / 12 * 2), 340 * 2 ** (Math.min(n, 16) / 12 * 2), 0.16, 0.16),
  kill: () => tone('square', 260, 70, 0.18, 0.08),
  hurt: () => tone('sawtooth', 240, 60, 0.4, 0.16),
  pick: () => tone('triangle', 520, 1040, 0.18, 0.18),
};
emit.sound = (name, n) => { if (audio && !save.muted) SOUNDS[name](n); };

// ---------- หน้าต่างบนกระดาน ----------
let paused = false;
const star = on => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l3 6.6 7 .8-5.200 4.800 1.400 7L12 17.700 5.800 21.200l1.400-7L2 9.400l7-.8z" fill="${on ? '#ffd257' : '#ffffff30'}"/></svg>`;

// นับทุกลูกที่วางรวมรอบที่แพ้ด้วย หยุดนับยอดรวมเมื่อจบเกมแล้ว
const totalBombs = () => LEVELS.reduce((sum, _, i) => sum + (save.run.bombs[i] || 0), 0);
emit.bomb = () => {
  if (!save.run.done) save.run.bombs[G.index] = (save.run.bombs[G.index] || 0) + 1;
  persist();
};
emit.coin = n => { save.run.coins += n; persist(); };

function openLevel(index, n = 1) {
  const level = index < LEVELS.length ? LEVELS[index] : randomLevel(n);
  newGame(withCrates(level), index, save.run.perks);
  paused = false;
  buildBombButtons();
  showPanel(level.random ? level.name : `ด่าน ${index + 1} ${level.name}`, `<p>${level.tip}</p>
    <ul><li>กำจัดศัตรูให้หมด</li><li>ทำลูกโซ่ ×${level.goal} ขึ้นไป</li><li>ใช้ระเบิดไม่เกิน ${level.par} ลูก</li></ul>`,
    [['เริ่มเล่น', start]], true);
}
function start() { wakeAudio(); G.state = 'play'; hidePanel(); }
function retry() {
  newGame(withCrates(G.level.src), G.index, save.run.perks);
  paused = false;
  buildBombButtons();
  start();
}

// ---------- ร้านอัปเกรด: ซื้อแล้วติดตัวไปทุกด่านจนจบเกม ----------
const SHOP = {
  bomb: { name: 'จำนวนระเบิด', cost: [20, 45, 80, 120], unit: 'ลูก', show: v => 1 + v },
  range: { name: 'รัศมี', cost: [20, 45, 80, 120], unit: 'ช่อง', show: v => 1 + v },
  fuse: { name: 'ชนวน', cost: [15, 35, 60], unit: 'วิ', show: v => FUSES[v] },
};
function drawShop() {
  const { perks, coins } = save.run;
  $('coins').textContent = coins.toLocaleString();
  $('goods').replaceChildren(...Object.entries(SHOP).map(([k, s]) => {
    const b = document.createElement('button'), v = perks[k], cost = s.cost[v];
    b.innerHTML = `<b>${s.name}</b><span>${s.show(v)}${cost ? ` → ${s.show(v + 1)}` : ''} ${s.unit}</span><em>${cost ? `${cost} เหรียญ` : 'เต็มแล้ว'}</em>`;
    b.disabled = !cost || coins < cost;
    b.onclick = () => {
      save.run.coins -= cost; perks[k]++;
      G.player[k] = Math.min(STAT_CAP[k], G.player[k] + 1); // มีผลกับด่านที่เล่นค้างอยู่ทันที
      persist(); wakeAudio(); emit.sound('pick'); drawShop();
      ($('goods').querySelector('button:enabled') || $('pbtns').firstChild).focus({ preventScroll: true });
    };
    return b;
  }));
}

function showPanel(title, html, buttons, picker, shop = true) {
  $('ptitle').textContent = title;
  $('pbody').innerHTML = html;
  $('pbtns').replaceChildren(...buttons.map(([text, fn], i) => {
    const b = document.createElement('button');
    b.textContent = text; b.onclick = fn; if (!i) b.className = 'main';
    return b;
  }));
  $('shop').hidden = !shop;
  drawShop();
  $('picker').hidden = $('fresh').hidden = !picker;
  $('picker').replaceChildren(...[...LEVELS, null].map((l, i) => {
    const b = document.createElement('button'), got = save.stars[i] || 0;
    b.innerHTML = `<b>${l ? i + 1 : 'สุ่ม'}</b><span>${l ? [1, 2, 3].map(k => star(k <= got)).join('') : 'ไม่จบ'}</span>`;
    b.disabled = i > save.run.level;
    b.setAttribute('aria-label', (l ? `ด่าน ${i + 1} ${l.name} ได้ ${got} ดาว` : 'ด่านสุ่ม') + (b.disabled ? ' ยังไม่ปลดล็อก' : ''));
    if (i === G.index) b.setAttribute('aria-current', 'true');
    b.onclick = () => openLevel(i);
    return b;
  }));
  $('panel').hidden = false;
  $('panel').scrollTop = 0;
  $('pbtns').firstChild.focus({ preventScroll: true });
}
const hidePanel = () => { $('panel').hidden = true; document.activeElement?.blur(); };

function togglePause() {
  if (G.state !== 'play') return;
  paused = !paused;
  if (paused) showPanel('พักเกม', `<p>ด่านนี้ใช้ระเบิดไปแล้ว ${G.used} ลูก ทั้งเกม ${totalBombs()} ลูก</p>`, [['เล่นต่อ', togglePause], ['เริ่มด่านใหม่', retry]], true);
  else hidePanel();
}

$('fresh').onclick = () => {
  const back = () => (paused ? (paused = false, togglePause()) : openLevel(G.index, G.level.random));
  showPanel('เริ่มเกมใหม่ทั้งหมด?', '<p>เงิน อัปเกรด และจำนวนระเบิดที่นับไว้จะเริ่มจากศูนย์ ส่วนดาวและสถิติยังอยู่</p>',
    [['ยกเลิก', back], ['เริ่มใหม่', () => { save.run = newRun(); persist(); openLevel(0); }]], false, false);
};

emit.end = won => {
  const L = G.level, i = G.index, run = save.run;
  const spent = `<p class="score">${G.used} ลูก</p><p>ระเบิดที่ใช้ในด่านนี้`;
  if (!won) {
    showPanel('หัวใจหมดแล้ว', `${spent}</p><p>ได้มา ${G.coins} เหรียญ เก็บไว้อัปเกรดได้เลย</p>`, [['ลองใหม่', retry]], true);
    return;
  }
  const checks = [[true, 'กำจัดศัตรูหมด'], [G.best >= L.goal, `ลูกโซ่ยาวสุด ×${G.best} (เป้า ×${L.goal})`], [G.used <= L.par, `ใช้ระเบิด ${G.used} ลูก (เป้า ${L.par})`]];
  const stars = checks.filter(k => k[0]).length;
  let note = '';
  if (!L.random) {
    const old = save.fewest[i];
    note = !old ? '' : G.used < old ? ` น้อยกว่าสถิติเดิม ${old} ลูก` : ` สถิติน้อยสุด ${old} ลูก`;
    save.fewest[i] = Math.min(old || Infinity, G.used);
    save.stars[i] = Math.max(save.stars[i] || 0, stars);
    save.scores[i] = Math.max(save.scores[i] || 0, G.score);
    run.level = Math.max(run.level, i + 1);
  }
  const finished = i === LEVELS.length - 1 && !run.done;
  const oldBest = save.bestTotal;
  if (finished) { run.done = true; save.bestTotal = Math.min(oldBest || Infinity, totalBombs()); }
  persist();
  const next = L.random ? ['ด่านสุ่มถัดไป', () => openLevel(i, L.random + 1)]
    : finished ? ['ดูสรุปทั้งเกม', () => showEnding(oldBest)]
    : [i + 1 < LEVELS.length ? 'ด่านถัดไป' : 'ไปด่านสุ่ม', () => openLevel(i + 1)];
  showPanel('ผ่านด่าน', `<div class="stars">${[1, 2, 3].map(k => star(k <= stars)).join('')}</div>
    ${spent}${note}</p><p>${G.score.toLocaleString()} คะแนน ได้มา ${G.coins} เหรียญ</p>
    <ul>${checks.map(k => `<li class="${k[0] ? 'ok' : 'no'}">${k[1]}</li>`).join('')}</ul>`, [next, ['เล่นอีกครั้ง', retry]], false, !finished);
};

function showEnding(oldBest) {
  const total = totalBombs(), most = Math.max(...LEVELS.map((_, i) => save.run.bombs[i] || 0));
  const note = !oldBest ? 'นี่คือสถิติแรกของคุณ' : total < oldBest ? `สถิติใหม่ เดิม ${oldBest} ลูก` : `สถิติน้อยสุด ${oldBest} ลูก`;
  showPanel('จบเกมแล้ว', `<p class="score">${total} ลูก</p><p>ระเบิดที่ใช้ทั้งเกม รวมรอบที่แพ้ ${note}</p>
    <div class="bars">${LEVELS.map((l, i) => `<span>${i + 1}. ${l.name}</span><i><u style="width:${(save.run.bombs[i] || 0) / most * 100}%"></u></i><b>${save.run.bombs[i] || 0}</b>`).join('')}</div>`,
    [['เริ่มเกมใหม่', () => { save.run = newRun(); persist(); openLevel(0); }], ['ไปด่านสุ่ม', () => openLevel(LEVELS.length)]], false, false);
}

// ---------- ปุ่มเลือกธาตุ ----------
const ICON = {
  fire: '<path d="M12 2c7 7 7 10 5 15a6 6 0 0 1-10 0C5 12 6 9 12 2z" fill="currentColor"/>',
  ice: '<path d="M12 2v20M3.300 7l17.400 10M20.700 7L3.300 17" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
  elec: '<path d="M14 1L4 14h6l-2 9L20 9h-7z" fill="currentColor"/>',
};
function buildBombButtons() {
  $('els').replaceChildren(...G.level.els.map((k, i) => {
    const b = document.createElement('button');
    b.dataset.el = k; b.style.setProperty('--c', EL[k].color);
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg><span>${EL[k].name}</span><kbd>${i + 1}</kbd>`;
    b.onclick = () => { pick(k); b.blur(); };
    return b;
  }));
  pick(G.el);
}
function pick(k) {
  if (!G.level.els.includes(k)) return;
  G.el = k;
  for (const b of $('els').children) b.setAttribute('aria-pressed', b.dataset.el === k);
}

// ---------- คีย์บอร์ด: ใช้ e.code จึงเล่นได้แม้แป้นเป็นภาษาไทย ----------
const KEYS = {
  ArrowRight: [1, 0], KeyD: [1, 0], ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowDown: [0, 1], KeyS: [0, 1], ArrowUp: [0, -1], KeyW: [0, -1],
};
const held = []; // ปุ่มที่กดล่าสุดอยู่ท้ายสุดและมีผลก่อน
const press = k => { release(k); held.push(k); };
const release = k => { const i = held.indexOf(k); if (i >= 0) held.splice(i, 1); };

addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (!$('panel').hidden) { if (e.code === 'Escape' && paused) togglePause(); return; }
  if (KEYS[e.code]) { press(e.code); e.preventDefault(); return; }
  if (e.repeat) return;
  if (e.code === 'Space') { placeBomb(); e.preventDefault(); }
  if (/^Digit[1-3]$/.test(e.code)) pick(G.level.els[e.code.slice(-1) - 1]);
  if (e.code === 'KeyE' || e.code === 'KeyQ') {
    const l = G.level.els, d = e.code === 'KeyE' ? 1 : l.length - 1;
    pick(l[(l.indexOf(G.el) + d) % l.length]);
  }
  if (e.code === 'KeyR') retry();
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
});
addEventListener('keyup', e => release(e.code));
addEventListener('blur', () => { held.length = 0; if (!paused) togglePause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && !paused) togglePause(); });

// ---------- จอสัมผัส ----------
for (const b of document.querySelectorAll('#pad button')) {
  b.onpointerdown = e => { e.preventDefault(); press(b.dataset.k); };
  b.onpointerup = b.onpointerleave = b.onpointercancel = () => release(b.dataset.k);
}
$('drop').onpointerdown = e => { e.preventDefault(); placeBomb(); };
addEventListener('contextmenu', e => { if (e.target.closest('#touch')) e.preventDefault(); });

function toggleMute() { save.muted = !save.muted; persist(); showMute(); }
const showMute = () => { $('mute').textContent = save.muted ? 'เปิดเสียง' : 'ปิดเสียง'; };
$('mute').onclick = () => { toggleMute(); $('mute').blur(); };
$('pause').onclick = () => { $('pause').blur(); togglePause(); };

// ---------- แถบสถานะ ----------
const shown = {};
function setText(id, v) { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } }
function hud() {
  const p = G.player;
  setText('lname', G.level.random ? G.level.name : `${G.index + 1}. ${G.level.name}`);
  setText('hp', '♥'.repeat(Math.max(0, p.hp)) + '♡'.repeat(MAX_HP - Math.max(0, p.hp)));
  setText('foes', G.foes.length);
  setText('money', save.run.coins.toLocaleString());
  setText('used', `${G.used}/${G.level.par}`);
  setText('total', totalBombs());
  setText('stats', `วางพร้อมกันได้ ${1 + p.bomb} ลูก, รัศมี ${1 + p.range} ช่อง, ชนวน ${FUSES[p.fuse]} วินาที`);
  setText('chain', `×${Math.max(G.combo.n, G.best)}/${G.level.goal}`);
}

// ---------- ลูปหลัก ก้าวเวลาคงที่ 1/60 วินาที ----------
let last = 0, acc = 0;
function frame(now) {
  acc = Math.min(acc + (now - last) / 1000, 0.1);
  last = now;
  G.player.want = held.length ? KEYS[held[held.length - 1]] : null;
  while (acc >= 1 / 60) { if (!paused) step(1 / 60); acc -= 1 / 60; }
  draw(); hud();
  requestAnimationFrame(frame);
}

showMute();
openLevel(save.run.level);
requestAnimationFrame(t => { last = t; frame(t); });
