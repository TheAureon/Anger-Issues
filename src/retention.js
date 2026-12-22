/**
 * Reasons to come back, without locking anything:
 * - Bounties: three rotating mini-goals for bonus XP, plus a daily challenge with a streak.
 * - Run summary: when a mannequin's run ends, a card with its score, best combo and personal bests.
 * - Kill cam: at a ×5 combo, the next snap plays in slow motion.
 * - Banter: the mannequin talks back (begs, complains, gets bored).
 * Saved in localStorage ('ai-retention'). None of this changes the leaderboard score.
 */

const STORE = 'ai-retention';
const HEAD_TOOLS = ['pan', 'katana', 'axe', 'bat', 'hammer', 'shotgun', 'bow', 'sledge', 'guillotine', 'harpoon', 'chainsaw', 'glove'];
const ROOM_NAMES = { studio: 'the Studio', construction: 'the Construction Site', kitchen: 'the Kitchen', junkyard: 'the Junkyard', office: 'the Office', space: 'Space' };

const pick = (arr, r = Math.random()) => arr[Math.floor(r * arr.length) % arr.length];

/** Small seeded RNG, so everyone gets the same daily challenge on the same day. */
function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

const isHead = (j) => j?.kind === 'body' && (j.a.partName === 'head' || j.b.partName === 'head');

/**
 * Bounty templates. param picks the difficulty or the tool. count(type, d, ctx) returns how much a
 * game event adds; for 'max' goals it returns the current value instead.
 * ctx: { tool, room, run, game }.
 */
const T = {
  snaps: {
    params: [10, 15, 25, 40],
    make: (n) => ({ icon: '🦴', text: `Snap ${n} joints`, goal: n, xp: 30 + n * 2 }),
    count: (type) => (type === 'sever' ? 1 : 0),
  },
  headWith: {
    params: HEAD_TOOLS,
    make: (id, game) => {
      const t = game.toolById(id);
      return { icon: t?.icon || '🎯', text: `Pop the head off with the ${t?.name || id}`, goal: 1, xp: 80 };
    },
    count: (type, d, ctx, id) => (type === 'sever' && isHead(d.j) && ctx.tool === id ? 1 : 0),
  },
  combo: {
    params: [3, 4, 5],
    mode: 'max',
    make: (m) => ({ icon: '🔥', text: `Reach a ×${m} combo`, goal: m, xp: 30 + m * 15 }),
    count: (type, d) => (type === 'combo' ? d.mult : 0),
  },
  runScore: {
    params: [300, 600, 1000, 1800],
    mode: 'max',
    make: (n) => ({ icon: '🏆', text: `Score ${n} on one mannequin`, goal: n, xp: 40 + Math.round(n / 20) }),
    count: (type, d, ctx) => (type === 'score' ? ctx.run.score : 0),
  },
  booms: {
    params: [3, 6, 10],
    make: (n) => ({ icon: '💥', text: `Set off ${n} explosions`, goal: n, xp: 30 + n * 4 }),
    count: (type) => (type === 'boom' ? 1 : 0),
  },
  knockdowns: {
    params: [3, 5, 8],
    make: (n) => ({ icon: '🤕', text: `Knock it down ${n} times`, goal: n, xp: 30 + n * 5 }),
    count: (type) => (type === 'knockdown' ? 1 : 0),
  },
  repairs: {
    params: [2, 3, 5],
    make: (n) => ({ icon: '🧩', text: `Put ${n} pieces back where they belong`, goal: n, xp: 30 + n * 10 }),
    count: (type, d) => (type === 'attach' && d.proper ? 1 : 0),
  },
  speedrun: {
    params: [90, 60, 40],
    make: (s) => ({ icon: '⏱️', text: `Tear it fully apart in under ${s}s`, goal: 1, xp: 160 - s }),
    count: (type, d, ctx, s) => (type === 'teardown' && ctx.run.secs <= s ? 1 : 0),
  },
  variety: {
    params: [3, 4, 6],
    mode: 'max',
    make: (n) => ({ icon: '🧰', text: `Use ${n} different tools on one mannequin`, goal: n, xp: 25 + n * 8 }),
    count: (type, d, ctx) => (type === 'tool' ? ctx.run.tools.size : 0),
  },
  roomSnap: {
    params: Object.keys(ROOM_NAMES).filter((r) => r !== 'studio'),
    make: (r) => ({ icon: '🗺️', text: `Snap 3 joints in ${ROOM_NAMES[r]}`, goal: 3, xp: 60 }),
    count: (type, d, ctx, r) => (type === 'sever' && ctx.room === r ? 1 : 0),
  },
  special: {
    params: ['arrow', 'beartrap', 'banana', 'shatter', 'lightning', 'flat', 'shred', 'mine', 'balloon_high'],
    make: (e) => ({ ...SPECIALS[e], goal: 1, xp: 60 }),
    count: (type, d, ctx, e) => (type === e && (e !== 'arrow' || d.part === 'head') ? 1 : 0),
  },
};

const SPECIALS = {
  arrow: { icon: '🏹', text: 'Land an arrow headshot' },
  beartrap: { icon: '🪤', text: 'Catch it in a Bear Trap' },
  banana: { icon: '🍌', text: 'Slip it on a Banana Peel' },
  shatter: { icon: '🧊', text: 'Shatter a frozen piece' },
  lightning: { icon: '⚡', text: 'Zap it with Lightning' },
  flat: { icon: '🗜️', text: 'Flatten it in the Press' },
  shred: { icon: '🌲', text: 'Feed a piece to the Wood Chipper' },
  mine: { icon: '🔴', text: 'Let it step on a Land Mine' },
  balloon_high: { icon: '🎈', text: 'Float it away with Balloons' },
};

/** Harder versions for the daily challenge. */
const DAILY = ['headWith', 'combo', 'runScore', 'speedrun', 'variety', 'snaps', 'special'];

const LINES = {
  tier: {
    2: ['Ow!', 'Hey!', 'Rude!', 'Was that necessary?'],
    3: ['Please stop!', 'Not the face!', 'I have a family!', 'I bruise easily!'],
    4: ['WHY?!', "I'm calling HR!", 'Mercy!', 'I did nothing wrong!'],
    5: ['AAAAAAAAA', 'Tell my mom... wood glue', 'I regret nothing...', 'This is fine. 🔥'],
  },
  head: ['My body!', 'I can still see you.', 'Well, this is awkward.', 'Who turned off gravity?'],
  proper: ['Good as new!', 'Thanks... I guess?', "Oh, that's better."],
  custom: ['This feels wrong.', 'Is that... my arm?', "I'm a modern art piece now."],
  knockdown: ['Ugh.', 'Five more minutes.', 'The floor is nice.'],
  idle: ['Are you done?', '...hello?', 'Is it over?', 'I forgive you. Kidding.', "That's all you've got?"],
  fresh: ['Hi! Be gentle.', 'New day, new me.', 'I have a good feeling about this.', 'Please, not again.'],
};

export class Retention {
  constructor(game, ui) {
    this.game = game;
    this.ui = ui;
    game.retention = this;
    this.data = this.load();
    this.lastTool = null;
    this.lastSay = 0;
    this.lastActivity = performance.now();
    this.idleSaid = false;
    this.onRunStart();
    this.fillBounties();
    this.ensureDaily();
    this.mount();
    this.render();
  }

  /* ------------------------------ storage ------------------------------ */

  load() {
    let d;
    try {
      d = JSON.parse(localStorage.getItem(STORE) || 'null');
    } catch {
      d = null;
    }
    d = d && typeof d === 'object' ? d : {};
    return {
      bounties: Array.isArray(d.bounties) ? d.bounties.filter((b) => T[b?.t]) : [],
      daily: d.daily && T[d.daily.t] ? d.daily : null,
      streak: Number(d.streak) || 0,
      lastDaily: d.lastDaily || null,
      best: { score: 0, combo: 0, fastest: 0, runs: 0, ...(d.best || {}) },
      collapsed: d.collapsed ?? (typeof innerWidth === 'number' && innerWidth < 700),
      done: Number(d.done) || 0,
    };
  }

  save() {
    try {
      localStorage.setItem(STORE, JSON.stringify(this.data));
    } catch {
      /* storage unavailable */
    }
  }

  /* ------------------------------ bounties ------------------------------ */

  describe(b) {
    return T[b.t].make(b.p, this.game);
  }

  newBounty(exclude = []) {
    const keys = Object.keys(T).filter((k) => !exclude.includes(k));
    const t = pick(keys);
    return { t, p: pick(T[t].params), n: 0 };
  }

  fillBounties() {
    while (this.data.bounties.length < 3) {
      this.data.bounties.push(this.newBounty(this.data.bounties.map((b) => b.t)));
    }
    this.save();
  }

  /** Today's challenge: same for everyone, harder than a normal bounty, and keeps a streak. */
  ensureDaily() {
    const today = dayKey();
    if (this.data.daily?.day === today) return;
    const r = seeded(hash(today));
    const t = pick(DAILY, r());
    const params = T[t].params;
    // Lean toward the hard end of the range.
    const p = params[Math.min(params.length - 1, Math.floor(params.length * (0.4 + r() * 0.6)))];
    this.data.daily = { day: today, t, p, n: 0, done: false };
    this.save();
  }

  streakNow() {
    // A streak survives until the end of the day after the last completed challenge.
    const y = new Date();
    y.setDate(y.getDate() - 1);
    const ok = this.data.lastDaily === dayKey() || this.data.lastDaily === dayKey(y);
    return ok ? this.data.streak : 0;
  }

  advance(b, type, d, ctx) {
    const tpl = T[b.t];
    const v = tpl.count(type, d, ctx, b.p);
    if (!v) return false;
    const goal = this.describe(b).goal;
    const before = b.n;
    b.n = tpl.mode === 'max' ? Math.max(b.n, v) : b.n + v;
    b.n = Math.min(b.n, goal);
    return b.n !== before;
  }

  check(type, d = {}) {
    if (this.game.title?.active) return;
    this.ensureDaily();
    const ctx = { tool: this.toolNow(), room: this.game.roomId, run: this.run, game: this.game };
    let changed = false;
    const daily = this.data.daily;
    if (daily && !daily.done && this.advance(daily, type, d, ctx)) {
      changed = true;
      if (daily.n >= this.describe(daily).goal) this.completeDaily();
    }
    this.data.bounties.forEach((b, i) => {
      if (b.doneAt || !this.advance(b, type, d, ctx)) return;
      changed = true;
      if (b.n >= this.describe(b).goal) this.completeBounty(i);
    });
    if (changed) {
      this.save();
      this.render();
    }
  }

  completeBounty(i) {
    const b = this.data.bounties[i];
    const info = this.describe(b);
    b.doneAt = Date.now();
    this.data.done++;
    this.reward(info, 'Bounty complete', info.xp);
    this.flashRow(`b${i}`);
    // Swap in a fresh one after a moment, so the completed one gets its moment of glory.
    setTimeout(() => {
      const others = this.data.bounties.filter((x, k) => k !== i).map((x) => x.t);
      this.data.bounties[i] = this.newBounty([...others, b.t]);
      this.save();
      this.render();
    }, 1600);
  }

  completeDaily() {
    const daily = this.data.daily;
    daily.done = true;
    const today = dayKey();
    this.data.streak = this.streakNow() + 1;
    this.data.lastDaily = today;
    const streak = this.data.streak;
    const info = this.describe(daily);
    const xp = Math.round((info.xp + 100) * (1 + Math.min(streak - 1, 6) * 0.25));
    this.reward({ ...info, text: `${info.text} · 🔥 ${streak}-day streak` }, 'Daily challenge done', xp);
    this.flashRow('daily');
  }

  reward(info, label, xp) {
    const { game } = this;
    game.sfx.jingle?.('level');
    game.ui?.screenFlash?.('level', 0.6);
    game.progress?.toast({ icon: info.icon, title: info.text, text: `+${xp} XP`, kind: 'bounty', label });
    game.progress?.addXp(xp, null, 'Bounty!', { combo: false });
  }

  toolNow() {
    return this.game.activeTool?.id ?? this.lastTool ?? this.game.tool?.id;
  }

  /* ------------------------------ hooks from progress.js ------------------------------ */

  onEvent(type, d = {}) {
    this.lastActivity = performance.now();
    this.idleSaid = false;
    const run = this.run;
    switch (type) {
      case 'tool':
        this.lastTool = d.id;
        run.tools.add(d.id);
        break;
      case 'sever':
        run.severed++;
        if (isHead(d.j) && !d.quiet) this.say(pick(LINES.head), 2.4, true);
        if (this.game.killCamArmed && !d.quiet) {
          this.game.killCamArmed = false;
          this.game.slowBurst?.(1.4);
        }
        break;
      case 'attach':
        if (Math.random() < 0.6) this.say(pick(d.proper ? LINES.proper : LINES.custom));
        break;
      case 'knockdown':
        if (Math.random() < 0.35) this.say(pick(LINES.knockdown));
        break;
    }
    this.check(type, d);
  }

  onScore() {
    this.check('score');
  }

  onCombo(mult) {
    this.run.bestCombo = Math.max(this.run.bestCombo, mult);
    if (mult >= 5) {
      this.game.killCamArmed = true;
      this.ui?.flashWord?.('KILL CAM READY', true);
    }
    if (LINES.tier[mult]) this.say(pick(LINES.tier[mult]), 2, mult >= 4);
    this.check('combo', { mult });
  }

  onRunStart() {
    this.run = { score: 0, severed: 0, tools: new Set(), bestCombo: 1, start: performance.now(), secs: 0 };
    this.game.killCamArmed = false;
    if (this.cardEl && Math.random() < 0.5 && !this.game.title?.active) setTimeout(() => this.say(pick(LINES.fresh), 2.2), 900);
  }

  onRunEnd(run, reason) {
    const r = this.run;
    r.score = run.score;
    r.secs = (performance.now() - r.start) / 1000;
    if (reason === 'teardown') this.check('teardown');
    if (this.game.title?.active || r.score < 30) return;
    const best = this.data.best;
    const news = {
      score: r.score > best.score,
      combo: r.bestCombo > best.combo && r.bestCombo >= 2,
      fastest: reason === 'teardown' && (!best.fastest || r.secs < best.fastest),
    };
    const prev = { ...best };
    best.runs++;
    if (news.score) best.score = r.score;
    if (news.combo) best.combo = r.bestCombo;
    if (news.fastest) best.fastest = Math.round(r.secs * 10) / 10;
    this.save();
    this.showCard(r, reason, news, prev);
  }

  /* ------------------------------ per frame ------------------------------ */

  update() {
    const now = performance.now();
    const game = this.game;
    if (!game.title?.active && !this.idleSaid && now - this.lastActivity > 25000 && !game.activeTool && !this.ui?.wardrobeOpen) {
      this.idleSaid = true;
      this.say(pick(LINES.idle), 2.6);
    }
    this.placeBubble();
  }

  /* ------------------------------ UI ------------------------------ */

  mount() {
    const root = this.ui.root;
    const panel = document.createElement('div');
    panel.className = 'bounties glass' + (this.data.collapsed ? ' collapsed' : '');
    panel.addEventListener('click', (e) => {
      if (e.target.closest('.bn-head')) {
        this.data.collapsed = !this.data.collapsed;
        panel.classList.toggle('collapsed', this.data.collapsed);
        this.save();
      }
    });
    root.append(panel);
    this.panel = panel;

    this.bubble = document.createElement('div');
    this.bubble.className = 'say hidden';
    root.append(this.bubble);

    this.cardEl = document.createElement('div');
    this.cardEl.className = 'run-card hidden';
    this.cardEl.addEventListener('click', (e) => {
      if (e.target.closest('.rc-again')) this.game.mannequin.reset();
      if (e.target.closest('.rc-again, .rc-close')) this.hideCard();
    });
    this.cardEl.addEventListener('pointerenter', () => clearTimeout(this.cardTimer));
    this.cardEl.addEventListener('pointerleave', () => this.armCardTimer(3000));
    root.append(this.cardEl);
  }

  row(b, key, extra = '') {
    const info = this.describe(b);
    const done = b.doneAt || b.done;
    const pct = Math.round((Math.min(b.n, info.goal) / info.goal) * 100);
    const count = info.goal > 1 ? `<small>${Math.min(b.n, info.goal)}/${info.goal}</small>` : '';
    return `<div class="bn-row${done ? ' done' : ''}" data-key="${key}"><span class="bn-icon">${done ? '✅' : info.icon}</span><span class="bn-body">${extra}<span class="bn-text"></span><span class="bn-bar"><i style="width:${pct}%"></i></span></span>${count}</div>`;
  }

  render() {
    if (!this.panel) return;
    const daily = this.data.daily;
    const streak = this.streakNow();
    const left = this.data.bounties.filter((b) => !b.doneAt).length + (daily && !daily.done ? 1 : 0);
    const streakTxt = streak ? `🔥 ${streak}-day streak` : 'Start a streak';
    this.panel.innerHTML =
      `<button class="bn-head"><span>🎯 Bounties</span><span class="bn-left">${left}</span><span class="bn-caret">▾</span></button>` +
      `<div class="bn-list">` +
      (daily ? this.row(daily, 'daily', `<span class="bn-daily">Daily · ${daily.done ? 'done, back tomorrow' : streakTxt}</span>`) : '') +
      this.data.bounties.map((b, i) => this.row(b, `b${i}`)).join('') +
      `</div>`;
    // Text goes in with textContent: tool names come from code, but keep the habit.
    const items = [daily, ...this.data.bounties].filter(Boolean);
    this.panel.querySelectorAll('.bn-text').forEach((el, i) => {
      el.textContent = this.describe(items[i]).text;
    });
  }

  flashRow(key) {
    requestAnimationFrame(() => {
      const r = this.panel?.querySelector(`[data-key="${key}"]`);
      if (!r) return;
      r.classList.remove('flash');
      void r.offsetWidth;
      r.classList.add('flash');
    });
  }

  showCard(r, reason, news, prev) {
    const el = this.cardEl;
    const tag = (on) => (on ? '<em class="rc-new">NEW BEST</em>' : '');
    const tools = [...r.tools]
      .map((id) => this.game.toolById(id)?.icon)
      .filter(Boolean)
      .slice(0, 10)
      .join(' ');
    const title = reason === 'teardown' ? 'Torn to pieces!' : 'Run over';
    const toBeat = !news.score && prev.score ? `<div class="rc-beat">Best: ${prev.score.toLocaleString()} · ${Math.max(0, prev.score - r.score).toLocaleString()} to beat it</div>` : '';
    el.innerHTML = `
      <button class="icon rc-close" aria-label="Close">✕</button>
      <div class="rc-title">${title}</div>
      <div class="rc-score"><b>${r.score.toLocaleString()}</b> pts ${tag(news.score)}</div>
      ${toBeat}
      <div class="rc-stats">
        <span><b>${r.severed}</b> joints</span>
        <span><b>×${r.bestCombo}</b> best combo ${tag(news.combo)}</span>
        ${reason === 'teardown' ? `<span><b>${r.secs.toFixed(1)}s</b> teardown ${tag(news.fastest)}</span>` : ''}
      </div>
      ${tools ? `<div class="rc-tools">${tools}</div>` : ''}
      ${reason === 'teardown' ? `<button class="pill rc-again">Again!${this.game.isTouch ? '' : ' (X)'}</button>` : ''}`;
    el.classList.remove('hidden', 'in');
    void el.offsetWidth;
    el.classList.add('in');
    if (news.score || news.fastest) this.game.sfx.jingle?.('badge');
    this.armCardTimer(reason === 'teardown' ? 9000 : 5000);
  }

  armCardTimer(ms) {
    clearTimeout(this.cardTimer);
    this.cardTimer = setTimeout(() => this.hideCard(), ms);
  }

  hideCard() {
    clearTimeout(this.cardTimer);
    this.cardEl?.classList.add('hidden');
  }

  /** Speech bubble over the head for a couple of seconds. important lines interrupt others. */
  say(text, secs = 2, important = false) {
    const now = performance.now();
    if (!this.bubble || this.game.title?.active) return;
    if (!important && now - this.lastSay < 3500) return;
    this.lastSay = now;
    this.bubble.textContent = text;
    this.bubble.classList.remove('hidden', 'pop');
    void this.bubble.offsetWidth;
    this.bubble.classList.add('pop');
    this.sayUntil = now + secs * 1000;
  }

  placeBubble() {
    const b = this.bubble;
    if (!b || b.classList.contains('hidden')) return;
    const game = this.game;
    const head = game.mannequin.byName?.head;
    if (performance.now() > this.sayUntil || !head?.alive || game.title?.active) {
      b.classList.add('hidden');
      return;
    }
    const t = head.body.translation();
    const v = this._v || (this._v = game.camera.position.clone());
    v.set(t.x, t.y + 0.3, t.z).project(game.camera);
    if (v.z > 1) return b.classList.add('hidden');
    const r = game.renderer.domElement.getBoundingClientRect();
    // Sit above the name tag.
    b.style.transform = `translate(${((v.x + 1) / 2) * r.width}px, ${((1 - v.y) / 2) * r.height - 30}px) translate(-50%, -100%)`;
  }
}
