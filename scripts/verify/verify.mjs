// Dev-only smoke test: boots `next dev` on :4990, drives the real game headlessly at
// 390 and 1440 px through the dev-only window.__dga hooks, prints PASS/FAIL per check.
//   node scripts/verify/verify.mjs [--full] [group …]     (npm run verify [-- --full])
// --full runs tsc, eslint, vitest and `next build --webpack` first. Exit code = failures.
import { writeFileSync } from "node:fs";
import path from "node:path";
import { BASE, OUT, log, closeLog, check, laneFails, lane, summary, step, startServer, stopServer, launch, closeBrowser, open, clickText, waitText, aborted, supabaseWrites } from "./lib.mjs";

const SIZES = [{ width: 390, height: 844 }, { width: 1440, height: 900 }];
const CHALLENGE = "/?ch=course.1.60.Tester";
const TOUR_SEED = 539410433; // the first built Pro Tour course (seeds never change)
const T = 30_000; // per-wait ceiling; every wait is condition-based

// ── in-page helpers ─────────────────────────────────────────────────────
// Resolves with "done" | "card" | "aim" as soon as the game reaches one of them.
const nextState = (p, timeout = T) => p.waitForFunction(() => {
  const d = window.__dga;
  if (!d?.screen) return null;
  const s = d.screen();
  if (s === "gameComplete") return "done";
  if (s === "holeComplete") return "card";
  return s === "playing" && d.lie()?.phase === "aim" ? "aim" : null;
}, { timeout, polling: 50 }).then(h => h.jsonValue());
const lie = p => p.evaluate(() => window.__dga.lie());
const dialogOpen = (p, title) => p.evaluate(t => [...document.querySelectorAll('[role="dialog"]')].some(d => d.textContent.includes(t)), title);
const waitDialog = (p, title, open) => p.waitForFunction((t, o) =>
  [...document.querySelectorAll('[role="dialog"]')].some(d => d.textContent.includes(t)) === o, { timeout: 5000, polling: 50 }, title, open);

// Every button on the open full-screen panel (its × has its own 44 px tap area).
async function tallButtons(p, name) {
  const low = await p.evaluate(() => [...document.querySelectorAll(".z-30 button")].filter(b => b.offsetHeight && b.offsetHeight < 44).map(b => b.textContent.trim()));
  check(!low.length, `${name} buttons are 44 px tall${low.length ? ": " + low.slice(0, 4).join(", ") : ""}`);
}
async function startChallenge(p) {
  await waitText(p, "challenged you");
  await clickText(p, "challenged you");
  return nextState(p);
}
// Plan + throw the current shot; resolves once the disc has left the aim phase.
async function planAndThrow(p) {
  return p.evaluate(() => {
    const d = window.__dga, before = d.lie();
    const shot = d.plan();
    const ok = shot && d.throw(shot.angle, shot.power);
    const after = d.lie();
    return { ok: !!ok, hole: before.hole, flew: after.phase !== "aim" || after.disc.x !== before.disc.x || after.disc.y !== before.disc.y };
  });
}
// After the first throw: true once the disc rests somewhere new (or the hole is over).
const discMoved = (p, from) => p.waitForFunction(f => {
  const d = window.__dga, l = d.lie(), s = d.screen();
  return s !== "playing" || (l.phase !== "fly" && (l.disc.x !== f.x || l.disc.y !== f.y));
}, { timeout: T, polling: 50 }, from).then(() => true, () => false);

// ── groups: each gets a fresh context at one size ───────────────────────
const groups = {};

groups.boot = async size => {
  const p = await open("/", size);
  const menu = await waitText(p, "^Single Player$").then(() => true, () => false);
  check(menu, "home menu renders (Single Player button)");
  const ov = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
  check(ov.sw <= ov.iw, `no horizontal overflow (scrollWidth ${ov.sw} <= ${ov.iw})`);
  // Front door (Nova 2026-11-18): one Daily card, Pro Tour on home, distinct names, utilities above the fold.
  const home = await p.evaluate(() => {
    const btns = [...document.querySelectorAll("button")].map(b => ({ t: b.textContent.replace(/\s+/g, " ").trim(), r: b.getBoundingClientRect() }));
    const find = re => btns.find(b => re.test(b.t));
    // Utilities are icon squares: found by accessible name (aria-label starts with the full word).
    const utils = ["Bag", "Shop", "Goals", "Leaderboards"].map(n => [...document.querySelectorAll("button[aria-label]")].find(b => b.getAttribute("aria-label").split(",")[0] === n)?.getBoundingClientRect());
    const sc = [...document.querySelectorAll("div")].find(d => getComputedStyle(d).overflowY === "auto" && d.querySelector("h1"));
    return {
      dailyEntries: btns.filter(b => /Daily/.test(b.t) && !/Daily reward|Full Daily board/.test(b.t)).length,
      proTour: !!find(/^2026 Pro Tour/),
      stopCount: /\d+ of \d+ stops/.exec(document.body.innerText)?.[0] ?? null,
      weekly: !!find(/^Weekly Tour Stop[A-Z]/),
      oldNames: btns.filter(b => /^Challenges|Challenge the Arcade/.test(b.t)).map(b => b.t),
      utilsBottom: utils.every(Boolean) ? Math.max(...utils.map(u => u.bottom)) : null,
      utilsRow: utils.every(Boolean) && utils.every((u, i) => u.top === utils[0].top && u.width >= 44 && u.height >= 44 && (i === 0 || u.left > utils[i - 1].left)),
      scroll: sc ? sc.scrollHeight - sc.clientHeight : null,
      vh: innerHeight,
      board: !!document.querySelector('[data-testid="home-board"]'),
      daily: (r => r && { top: r.top, right: r.right })(document.querySelector('[data-testid="home-daily-board"]')?.getBoundingClientRect()),
    };
  });
  check(home.dailyEntries === 1, `one Daily entry on home (found ${home.dailyEntries})`);
  check(!!home.daily && home.daily.right <= ov.iw, `today's Daily board on home, inside the viewport width${home.daily ? ` (right ${Math.round(home.daily.right)})` : ""}`);
  check(home.proTour, "2026 Pro Tour card on home");
  check(!home.stopCount, `no "N of M stops" count on home${home.stopCount ? `: ${home.stopCount}` : ""}`);
  check(home.weekly, "Weekly Tour Stop card on home");
  check(home.board === size.width >= 1024, `top-5 weekly board ${size.width >= 1024 ? "on the desktop home" : "absent on phones"}`);
  check(home.oldNames.length === 0, `no "Challenges"/"Challenge the Arcade" buttons${home.oldNames.length ? ": " + home.oldNames.join(", ") : ""}`);
  // Kind streak (2026-12-28): no 🎁 claim button; a fresh save holds one ❄ freeze.
  const card = await p.evaluate(() => document.body.innerText);
  check(!card.includes("🎁") && card.includes("❄×1"), "Daily card: no 🎁 claim, fresh save shows ❄×1");
  check(home.utilsBottom != null && home.utilsBottom <= home.vh, `Bag/Shop/Goals/Leaderboards above the fold (bottom ${home.utilsBottom == null ? "missing" : Math.round(home.utilsBottom)} <= ${home.vh})`);
  check(home.utilsRow, "Bag, Shop, Goals, Leaderboards: one row, in order, each >= 44 px");
  // Phones: the Daily board sits under the utilities and may scroll; desktop still fits.
  if (size.width >= 1024) check(home.scroll === 0, `home fits the viewport without scrolling (overflow ${home.scroll} px)`);
  else check(home.daily != null && home.utilsBottom != null && home.daily.top >= home.utilsBottom, `phone: Daily board below the utilities (scroll ${home.scroll} px)`);
  check(p.errors.length === 0, `0 console errors${p.errors.length ? ": " + p.errors.slice(0, 3).join(" | ") : ""}`);
  return p;
};

// Play the current round to the results screen with the planner.
async function playOut(p, state) {
  const holes = new Set();
  let throws = 0, stuck = null;
  for (let i = 0; i < 300 && state !== "done"; i++) {
    if (state === "card") await p.keyboard.press("Space"); // hole card -> next hole
    else {
      const r = await planAndThrow(p);
      if (!r.ok || !r.flew) { stuck = `hole ${r.hole + 1}: __dga.throw ${r.ok ? "returned true but the disc never left the aim phase" : "was refused"}`; break; }
      holes.add(r.hole); throws++;
      await p.keyboard.press("Space"); // fast-forward the flight
    }
    state = await nextState(p).catch(() => "timeout");
    if (state === "timeout") { stuck = `no aim/hole card/results within ${T / 1000} s after throw ${throws}`; break; }
  }
  return { holes, throws, stuck, state };
}

groups.round = async size => {
  const p = await open(CHALLENGE, size);
  const { holes, throws, stuck, state } = await playOut(p, await startChallenge(p));
  if (!check(!stuck && state === "done", `round reaches the results screen${stuck ? ` (stuck: ${stuck})` : ""}`)) return p;
  const res = await p.evaluate(() => {
    const t = document.body.innerText;
    return { title: /Round complete!/.test(t), holes: Number(/· (\d+) holes ·/i.exec(t)?.[1]), total: Number(/(\d+) throws ·/.exec(t)?.[1]) };
  });
  check(res.title, "results say \"Round complete!\"");
  check(await p.evaluate(() => document.querySelectorAll("h1").length) === 1, "the results have one page heading");
  check(res.holes === holes.size, `hole count matches the course (results ${res.holes}, played ${holes.size})`);
  check(Number.isFinite(res.total) && res.total >= throws && res.total < 6 * res.holes, `total strokes ${res.total} finite, >= ${throws} throws, < ${6 * res.holes}`);
  // Disc Mastery: the round credits points to the discs thrown, saved and shown in one line.
  const m = await p.evaluate(() => ({ line: document.querySelector('[data-testid="mastery-line"]')?.textContent.trim() ?? null, store: JSON.parse(localStorage.getItem("discgolf.mastery.v1") || "{}"), last: JSON.parse(localStorage.getItem("discgolf.history.v1") || "[]").at(-1) }));
  const pts = Object.values(m.store).reduce((a, b) => a + b, 0);
  log(`[${size.width}] mastery after one round (${throws} throws, aces ${m.last?.scores?.filter(x => x === 1).length}, stats ${JSON.stringify(m.last?.stats)}): ${JSON.stringify(m.store)}`);
  check(!!m.line && pts >= Object.keys(m.store).length && Object.keys(m.store).every(k => m.line.includes(`+${m.store[k]}`)), `results mastery line matches the saved points ("${(m.line ?? "missing").slice(0, 60)}", ${pts} pts)`);
  check(m.last?.seed === 1 && m.last.longMakes > 0 && m.last.putterBirdies >= 0, `history keeps what the Goals read (seed ${m.last?.seed}, ${m.last?.longMakes} long makes, ${m.last?.putterBirdies} putter birdies)`);
  // A first round can queue several level-ups (pick a disc each); then the leaderboard
  // name prompt shows. Press Skip, which posts nothing.
  let skip = false;
  for (let i = 0; i < 10 && !skip; i++) {
    const up = await p.waitForFunction(() => {
      if ([...document.querySelectorAll("button")].some(b => b.textContent.trim() === "Skip")) return "skip";
      const h = [...document.querySelectorAll("p,h2,h3")].find(e => /Pick a new disc/.test(e.textContent));
      let box = h; while (box && !box.querySelector("button")) box = box.parentElement;
      if (!box) return null;
      box.querySelector("button").click();
      return "level";
    }, { timeout: 10_000, polling: 100 }).then(h => h.jsonValue(), () => "none");
    if (up === "none") break;
    skip = up === "skip";
  }
  if (check(skip, "leaderboard name prompt offers Skip")) {
    await clickText(p, "^Skip$");
    check(await p.waitForFunction(() => /Not posted \(you chose Skip\)/.test(document.body.innerText), { timeout: 5000, polling: 50 }).then(() => true, () => false),
      "Skip -> \"Not posted (you chose Skip)\"");
  }
  // Share-first results: the share action sits above the fold, achievements fold into one line.
  const res2 = await p.evaluate(() => {
    const share = [...document.querySelectorAll("button")].find(b => /^⚔ Send it back to Tester$|^Share$/.test(b.textContent.replace(/\s+/g, " ").trim()));
    let box = share; while (box && getComputedStyle(box).overflowY !== "auto") box = box.parentElement;
    if (box) box.scrollTop = 0;
    const ach = document.querySelector("details summary");
    return { bottom: share ? share.getBoundingClientRect().bottom : null, vh: innerHeight, ach: ach ? { open: ach.parentElement.open, t: ach.textContent.trim(), h: ach.getBoundingClientRect().height } : null };
  });
  check(res2.bottom != null && res2.bottom <= res2.vh, `results Share above the fold (bottom ${res2.bottom == null ? "missing" : Math.round(res2.bottom)} <= ${res2.vh})`);
  check(res2.ach && !res2.ach.open && /^🏅 \d+ achievements? unlocked/.test(res2.ach.t) && res2.ach.h >= 44, `achievements collapsed into one 44 px line${res2.ach ? ` ("${res2.ach.t.slice(0, 40)}", ${Math.round(res2.ach.h)} px)` : " (missing)"}`);
  if (res2.ach) {
    const tap = () => p.evaluate(() => { document.querySelector("details summary").click(); return document.querySelector("details").open; });
    const opened = await tap(), closed = !(await tap()); // leave it folded for the screenshot
    check(opened && closed, "tapping the achievements line expands it, tapping again folds it");
  }
  // A replayed hole can be filmed: phone-shaped, with moving pictures, handed to the share sheet.
  await p.evaluate(() => {
    Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true });
    Object.defineProperty(navigator, "share", { value: d => { window.__clip = d.files[0]; return Promise.resolve(); }, configurable: true });
  });
  await clickText(p, "Watch replay$"); await waitText(p, "Film this hole$").then(() => clickText(p, "Film this hole$"));
  await waitText(p, "^Cancel$"); await clickText(p, "^Cancel$");
  check(await waitText(p, "Film this hole$", 5000).then(() => true, () => false) && !(await clickText(p, "Save hole 1 video$")), "a cancelled film leaves no video");
  await clickText(p, "Film this hole$");
  const filmed = await waitText(p, "Save hole 1 video$", 60_000).then(() => true, () => false);
  await p.screenshot({ path: path.join(OUT, `${size.width}-film.png`) });
  if (check(filmed, "filming a replayed hole ends in a video to save")) {
    await clickText(p, "Save hole 1 video$");
    const v = await p.evaluate(async () => {
      const f = window.__clip, el = document.createElement("video");
      el.src = URL.createObjectURL(f); el.muted = true;
      await new Promise((ok, no) => { el.onloadeddata = ok; el.onerror = () => no(new Error("the video doesn't open")); });
      const b64 = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result.split(",")[1]); r.readAsDataURL(f); });
      return { name: f.name, size: f.size, w: el.videoWidth, h: el.videoHeight, b64 };
    });
    writeFileSync(path.join(OUT, `${size.width}-${v.name}`), Buffer.from(v.b64, "base64"));
    check(v.w === 720 && v.h === 1280 && v.size > 50_000 && /^hole-1\.(mp4|webm)$/.test(v.name), `the video is 720x1280 (${v.name}, ${v.w}x${v.h}, ${Math.round(v.size / 1024)} KB)`);
  }
  check(p.errors.length === 0, `0 console errors over the round${p.errors.length ? ": " + p.errors.slice(0, 3).join(" | ") : ""}`);
  return p;
};

// Disc Mastery screens on a seeded save: bag rims + bars, the disc card, the profile line.
groups.mastery = async size => {
  const storage = {
    "discgolf.owned.v1": JSON.stringify(["teebird", "destroyer", "zone"]),
    "discgolf.bag.v1": JSON.stringify(["aviar", "buzzz", "teebird", "destroyer", "zone"]),
    "discgolf.mastery.v1": JSON.stringify({ aviar: 1600, buzzz: 820, teebird: 350, destroyer: 120, zone: 40 }),
  };
  const p = await open("/", { ...size, storage });
  await waitText(p, "^Single Player$");
  await p.evaluate(() => [...document.querySelectorAll("button[aria-label]")].find(b => b.getAttribute("aria-label").split(",")[0] === "Bag")?.click());
  check(await waitText(p, "^Your Bag", 5000).then(() => true, () => false), "Bag opens");
  const bag = await p.evaluate(() => {
    const bars = [...document.querySelectorAll('[role="img"][aria-label^="Mastery"]')];
    const rows = bars.map(b => b.closest("button"));
    return {
      labels: bars.map(b => b.getAttribute("aria-label")),
      minH: Math.min(...rows.map(r => r.getBoundingClientRect().height)),
      rims: rows.filter(r => r.parentElement.querySelector("span.rounded-full")?.style.boxShadow).length,
      sw: document.documentElement.scrollWidth, iw: innerWidth,
    };
  });
  check(bag.labels.length === 5 && /1600 points, Diamond$/.test(bag.labels[0]) && /820 points, Gold, next Diamond at 1500/.test(bag.labels[1]), `bag rows carry mastery bars (${bag.labels.slice(0, 2).join(" | ")})`);
  check(bag.rims === 4, `rims on the 4 discs at Bronze or better (found ${bag.rims})`);
  check(bag.minH >= 44, `disc row tap targets >= 44 px (min ${Math.round(bag.minH)})`);
  await tallButtons(p, "Bag");
  const cut = await p.evaluate(() => [...document.querySelectorAll(".z-30 button[aria-expanded] p:nth-child(2)")].filter(e => e.scrollWidth > e.clientWidth).map(e => e.textContent));
  check(!cut.length, `flight numbers and "flight" hint fit the bag rows${cut.length ? ": " + cut.join(", ") : ""}`);
  check(bag.sw <= bag.iw, `no horizontal overflow (${bag.sw} <= ${bag.iw})`);
  await clickText(p, "^Teebird");
  const card = await p.evaluate(() => document.body.innerText);
  check(/Silver mastery/.test(card) && /350 pts/.test(card) && /Next: Gold at 750/.test(card) && /gold finish in flight/.test(card), "disc card: tier, points, next tier and each tier's reward");
  await p.screenshot({ path: path.join(OUT, `${size.width}-mastery-bag.png`) });
  await p.evaluate(() => document.querySelector('button[aria-label="Close"]')?.click());
  await clickText(p, "^🥏");
  const prof = await waitText(p, "^Discs mastered:", 5000).then(() => p.evaluate(() => document.body.innerText), () => "");
  check(/Discs mastered: 2 of 20 \(Gold\+\)/.test(prof), "profile: \"Discs mastered: 2 of 20 (Gold+)\"");
  const discs = prof.match(/(\d+)\s+Discs\b/i)?.[1];
  check(discs === "5", `profile: the disc count includes the starters (${discs} = 5)`);
  check(/💠 Aviar Master/.test(prof), "profile: Diamond title \"Aviar Master\"");
  await tallButtons(p, "Profile");
  const badge = await p.evaluate(() => {
    const b = document.querySelector('button[aria-label^="Gold Rush"]');
    b?.scrollIntoView({ block: "center" }); b?.click(); return b?.getAttribute("aria-label");
  });
  check(badge === "Gold Rush, 2 of 5" && await waitText(p, "^2 of 5$", 5000).then(() => true, () => false), `profile: a counted badge shows its progress (${badge})`);
  check(await p.evaluate(() => { const r = document.querySelector('[role="dialog"]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), "profile: a badge low on the list opens its popup on screen");
  await p.screenshot({ path: path.join(OUT, `${size.width}-badge-progress.png`) });
  await p.keyboard.press("Escape");
  await clickText(p, "^🛒 Shop");
  await waitText(p, "^Every disc is buyable");
  await tallButtons(p, "Shop");
  const buy = await p.evaluate(() => [...document.querySelectorAll(".z-30 button")].map(b => b.getAttribute("aria-label")).find(l => /^Buy /.test(l ?? "")));
  check(/^Buy .+ for \d+ coins$/.test(buy ?? ""), `Shop buttons say what they buy ("${buy}")`);
  await p.screenshot({ path: path.join(OUT, `${size.width}-shop.png`) });
  check(p.errors.length === 0, `0 console errors${p.errors.length ? ": " + p.errors.slice(0, 3).join(" | ") : ""}`);
  return p;
};

// Stats: the recent-rounds chart shows and fits.
groups.stats = async size => {
  const pars = [3, 3, 3, 3, 4, 3, 3, 4, 3];
  const row = (over, i) => ({ mode: "course", total: 29 + over, date: Date.now() - (30 - i) * 864e5, pars, scores: pars.map((x, h) => x + (h < Math.abs(over) ? Math.sign(over) : 0)) });
  const storage = { "discgolf.history.v1": JSON.stringify([5, 3, 6, 2, 4, 1, 3, 0, 2, -1, 1, 3, -2, 0, 1, -1, -3, 0, -2, -4, -2].map(row)), "discgolf.best.glendoveer18": "23", "discgolf.best.winthrop18": "51" };
  const p = await open("/", { ...size, storage });
  await waitText(p, "^Single Player$");
  await clickText(p, "^🥏"); // Profile
  await waitText(p, "[Ss]tats$");
  await clickText(p, "[Ss]tats$");
  await waitText(p, "^Last 20 rounds");
  const s = await p.evaluate(() => ({ text: document.body.innerText, sw: document.documentElement.scrollWidth, iw: innerWidth, bars: document.querySelector('[aria-label^="Oldest first"]')?.children.length }));
  check(/Last 5: -2.2 a round · before that: \+1.5/.test(s.text), "stats: the last 5 rounds against the ones before");
  check(/Average par 3s \S+ · par 4s \S+/.test(s.text), "stats: the average on each par");
  check(/21 rds · best 23 ·/.test(s.text) && /0 rds · best 51 ·/.test(s.text), "stats: a course best older than the history still counts");
  check(s.bars === 20 && s.sw <= s.iw, `stats: 20 bars, no horizontal overflow (${s.bars}, ${s.sw} <= ${s.iw})`);
  check(p.errors.length === 0, `0 console errors${p.errors.length ? ": " + p.errors.slice(0, 3).join(" | ") : ""}`);
  await p.ctx.close();
  // "Your 2026", on Jan 2 2027: the year's numbers without January's round, and a picture to share.
  const jan2 = Date.UTC(2027, 0, 2, 18), rounds = Array.from({ length: 6 }, (_, i) => ({ ...row(-2, 0), date: jan2 - i * 864e5 * 2 }));
  const y = await open("/", { ...size, storage: { "discgolf.history.v1": JSON.stringify(rounds.reverse()), "discgolf.lifetime.v1": JSON.stringify({ rounds: 141, aces: 7 }),
    "discgolf.dailybest.v1": JSON.stringify({ 20815: -3, 20816: -1, 20817: 0 }), "discgolf.tourbests.v1": JSON.stringify({ [TOUR_SEED]: 60 }) } });
  await y.evaluateOnNewDocument(t => { const skew = t - Date.now(), now = Date.now.bind(Date); Date.now = () => now() + skew; }, jan2);
  await y.reload({ waitUntil: "load" });
  await waitText(y, "^Single Player$");
  await clickText(y, "^🥏");
  await waitText(y, "^📊 2026 stats$").then(() => clickText(y, "^📊 2026 stats$"));
  const card = await y.waitForSelector('[data-testid="year-card"]', { timeout: 5000 }).then(e => e.evaluate(n => ({ text: [...n.querySelectorAll("dl > div")].map(d => `${d.querySelector("dd").textContent} ${d.querySelector("dt").textContent}`).join(" · "), fits: n.scrollWidth <= n.clientWidth })), () => null);
  check(card?.fits && /^140 rounds · 7 aces · 3 Dailies finished · 3 days longest streak · 1\/21 tour stamps/.test(card.text), `Your 2026 leaves January out and fits (${card?.text})`);
  await y.evaluate(() => { for (const k of ["share", "canShare"]) Object.defineProperty(navigator, k, { value: undefined, configurable: true }); if (window.ClipboardItem) window.ClipboardItem = undefined; });
  await clickText(y, "^Share my 2026$");
  check(await waitText(y, "^Card downloaded$", 8000).then(() => true, () => false), "Share my 2026 renders the card offline");
  check(y.errors.length === 0, `0 console errors${y.errors.length ? ": " + y.errors.slice(0, 3).join(" | ") : ""}`);
  return y;
};

// Tour Passport page: reached from the Pro Tour panel; grid fits (no horizontal
// overflow), every cell >= 44 px, share renders offline; a save with old bests is
// already stamped, and its milestones pay once.
// Android's Back closes the panel on top or pauses the round instead of leaving the site.
groups.back = async size => {
  const p = await open("/", { ...size, touch: true });
  const back = () => p.evaluate(() => window.__back());
  const gone = sel => p.waitForFunction(s => !document.querySelector(s), { timeout: 10_000 }, sel).then(() => true, () => false);
  await waitText(p, "^2026 Pro Tour").then(() => clickText(p, "^2026 Pro Tour"));
  await waitText(p, "^📘 Passport$", 10_000).then(() => clickText(p, "^📘 Passport$"));
  await p.waitForSelector('[data-testid="passport-panel"]', { timeout: 10_000 });
  check(await back() && await gone('[data-testid="passport-panel"]'), "Back closes the Passport");
  await waitText(p, "^2026 Pro Tour");
  check(!(await back()), "Back on the home screen is left to the browser");
  // A lazy panel whose code arrives after the tap (no idle preload) mounts without the game re-rendering.
  await p.evaluateOnNewDocument(() => { window.requestIdleCallback = () => 0; });
  await p.reload();
  await waitText(p, "^2026 Pro Tour").then(() => clickText(p, "^2026 Pro Tour"));
  await p.waitForSelector('[data-testid="protour-panel"]', { timeout: T });
  check(await back() && await gone('[data-testid="protour-panel"]'), "Back closes a panel that loaded late");
  await p.ctx.close();
  const q = await open(CHALLENGE, { ...size, touch: true });
  await startChallenge(q);
  const qBack = () => q.evaluate(() => window.__back());
  check(await qBack() && await waitDialog(q, "Paused", true).then(() => true, () => false), "Back in a round pauses it");
  check(!(await qBack()), "Back from the Paused screen is left to the browser");
  await clickText(q, "^Continue$");
  await q.evaluate(() => window.__dga.finish());
  await waitText(q, "^▶ Watch replay$").then(() => clickText(q, "^▶ Watch replay$"));
  await waitText(q, "^Skip hole ›$");
  check(await qBack() && await waitText(q, "^▶ Watch replay$", 5000).then(() => true, () => false), "Back in a replay returns to the results");
  check(q.errors.length === 0, `0 console errors${q.errors.length ? ": " + q.errors.slice(0, 3).join(" | ") : ""}`);
  return q;
};

groups.passport = async size => {
  const p = await open("/", size);
  await waitText(p, "^2026 Pro Tour").then(() => clickText(p, "^2026 Pro Tour"));
  await waitText(p, "^📘 Passport$", 10_000);
  const x = await p.evaluate(() => { const b = [...document.querySelectorAll('button[aria-label="Close"]')].find(e => e.offsetParent && e.parentElement.textContent.includes("Passport")); const r = b?.getBoundingClientRect(); return r ? Math.min(r.width, r.height) : 0; });
  check(x >= 44, `Pro Tour close × >= 44 px (${Math.round(x)})`);
  await clickText(p, "^📘 Passport$");
  const ok = await p.waitForSelector('[data-testid="passport-panel"]', { timeout: 10_000 }).then(() => true, () => false);
  if (!check(ok, "Pro Tour → 📘 Passport opens the Passport")) return p;
  const r = await p.evaluate(() => {
    const panel = document.querySelector('[data-testid="passport-panel"]');
    const cells = [...panel.querySelectorAll(".grid > *")].map(e => e.getBoundingClientRect());
    return { n: cells.length, small: cells.filter(c => c.height < 44 || c.width < 44).length, sw: panel.scrollWidth, cw: panel.clientWidth,
      head: /^0 of 21 stamps · 0\/63 ★ · 0 gold$/m.test(panel.innerText) };
  });
  check(r.head, "header: 0 of 21 stamps · 0/63 ★ · 0 gold");
  check(r.n === 21 && r.small === 0, `${r.n} cells, all >= 44 px (${r.small} smaller)`);
  check(r.sw <= r.cw, `no horizontal overflow (${r.sw} <= ${r.cw})`);
  const note = await p.evaluate(() => {
    const n = document.querySelector('[data-testid="passport-note"]'), c = document.querySelector('[data-testid="passport-panel"] .grid > *');
    if (!n || !c) return null;
    // Resolve any CSS color (oklch etc.) to sRGB via a 1 px canvas, then WCAG contrast on the #0f1117 panel.
    const ctx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d");
    ctx.fillStyle = getComputedStyle(n).color; ctx.fillRect(0, 0, 1, 1);
    const L = rgb => rgb.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    const ratio = (L([...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3)) + 0.05) / (L([0x0f, 0x11, 0x17]) + 0.05);
    return { above: n.getBoundingClientRect().bottom <= c.getBoundingClientRect().top, ratio, text: n.textContent };
  });
  check(note?.above, "layout note sits above the first stamp cell");
  check(/Olympus, Glendoveer East and Winthrop Lake/.test(note?.text ?? ""), "layout note uses the mode names players see");
  check((note?.ratio ?? 0) >= 4.5, `layout note contrast >= 4.5:1 (${note?.ratio?.toFixed(1)})`);
  const chips = () => p.evaluate(() => [...document.querySelectorAll('[aria-label="Passport rewards"] > li')].filter(e => e.offsetParent).map(e => e.textContent.trim()));
  const c0 = await chips();
  if (size.width < 1024) {
    check(c0.length === 2 && /^\+\d+ more$/.test(c0[1]), `phone: next reward + "N more" (${c0.join(" | ")})`);
    await clickText(p, "^\\+\\d+ more$");
    check((await chips()).length === 5, "tap shows every reward");
  } else check(c0.length === 5, `desktop: all 5 rewards (${c0.length})`);
  check(c0.concat(await chips()).some(t => t.includes("Gold name on your board rows")), "gold reward reads \"Gold name on your board rows\"");
  // No share sheet here (desktop path): the card must render and copy or download.
  await p.evaluate(() => { for (const k of ["share", "canShare"]) Object.defineProperty(navigator, k, { value: undefined, configurable: true }); });
  await clickText(p, "^Share passport$");
  check(await waitText(p, "^(Card \\+ link copied|Card downloaded|Link copied)$", 8000).then(() => true, () => false), "Share passport renders the card offline");
  check(p.errors.length === 0, `0 console errors${p.errors.length ? ": " + p.errors.slice(0, 3).join(" | ") : ""}`);
  await p.ctx.close().catch(() => {});
  // Three old Pro Tour bests, one of them this device's gold.
  const bests = Object.fromEntries([0, 1, 2].map(i => [TOUR_SEED + i, 60]));
  const q = await open("/", { ...size, storage: { "discgolf.tourbests.v1": JSON.stringify(bests), "discgolf.goldstamps.v1": JSON.stringify([TOUR_SEED]) } });
  check(await waitText(q, "^2026 Pro Tour ?3 of 21 stamps$").then(() => true, () => false), "home: old bests count as 3 of 21 stamps at once");
  const frames = () => q.evaluate(() => JSON.parse(localStorage.getItem("discgolf.owned.v1") || "[]").filter(k => k === "passport:frame").length);
  check(await q.waitForFunction(() => (localStorage.getItem("discgolf.owned.v1") || "").includes("passport:frame"), { timeout: 5000, polling: 50 }).then(() => true, () => false), "the 3-stamp frame is granted on load");
  await q.reload({ waitUntil: "load" });
  await waitText(q, "^2026 Pro Tour ?3 of 21 stamps$").catch(() => {});
  check(await frames() === 1, `a second visit doesn't grant it again (${await frames()})`);
  await clickText(q, "^2026 Pro Tour"); await waitText(q, "^📘 Passport$", 10_000); await clickText(q, "^📘 Passport$");
  await q.waitForSelector('[data-testid="passport-panel"]', { timeout: 10_000 }).catch(() => {});
  const cells = await q.evaluate(() => [...document.querySelectorAll('[data-testid="passport-panel"] .grid button')].map(b => b.getAttribute("aria-label")));
  check(cells.filter(l => /: (gold stamp|stamped),/.test(l)).length === 3 && cells.filter(l => /: gold stamp,/.test(l)).length === 1, `3 stamped cells, 1 gold (${cells.filter(l => !/not stamped/.test(l)).join(" | ")})`);
  await q.screenshot({ path: path.join(OUT, `${size.width}-passport-stamped.png`) }).catch(() => {});
  const stop = cells.findIndex(l => /: gold stamp,/.test(l)) + 1;
  await q.evaluate(() => document.querySelector('[data-testid="passport-panel"] button[aria-label*="gold stamp"]')?.click());
  check(await waitText(q, "^Play 18$", 5000).then(() => q.evaluate(n => document.querySelector('[data-testid="protour-panel"]').innerText.toLowerCase().includes(`stop ${n} ·`), stop), () => false), "a stamp opens its stop");
  check(q.errors.length === 0, `0 console errors${q.errors.length ? ": " + q.errors.slice(0, 3).join(" | ") : ""}`);
  return q;
};

// Kind streak: finishing today's Daily pays the reward on the results screen
// (once) with the 7-day strip; no claim button anywhere.
groups.streak = async size => {
  const p = await open("/", size);
  await waitText(p, "^▶ Play today's Daily").then(() => clickText(p, "^▶ Play today's Daily"));
  const { stuck, state } = await playOut(p, await nextState(p).catch(() => "timeout"));
  if (!check(!stuck && state === "done", `Daily reaches results${stuck ? ` (stuck: ${stuck})` : ""}`)) return p;
  const t = await p.evaluate(() => document.body.innerText);
  check(/Daily reward \+\d+/.test(t) && t.includes("🔥 1"), "results: \"Daily reward +N · 🔥 1\"");
  check(/[●○❄](\s*[●○❄]){6}/.test(t), "results: 7-dot week strip");
  check(!/lose|hurry/i.test(t), "no pressure copy");
  // Clear the level-up draft(s) so the screenshot shows the reward line.
  for (let i = 0; i < 5; i++) {
    const picked = await p.evaluate(() => {
      const h = [...document.querySelectorAll("p,h2,h3")].find(e => /Pick a new disc/.test(e.textContent));
      let box = h; while (box && !box.querySelector("button")) box = box.parentElement;
      box?.querySelector("button").click();
      return !!box;
    });
    if (!picked) break;
    await p.waitForFunction(() => true, { timeout: 500, polling: 300 }).catch(() => {});
  }
  await p.evaluate(() => [...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Skip")?.click()); // posts nothing
  await p.waitForFunction(() => ![...document.querySelectorAll("button")].some(b => b.textContent.trim() === "Skip"), { timeout: 5000 }).catch(() => {});
  await p.evaluate(() => [...document.querySelectorAll("p")].find(e => /^Daily reward/.test(e.textContent))?.scrollIntoView({ block: "center" }));
  // Missed yesterday, one freeze held: the card says so, and it is spent on finishing the Daily, not on load.
  const d = dayOf(Date.now()), saved = q => q.evaluate(() => JSON.parse(localStorage.getItem("discgolf.streak.v1") || "null"));
  const q = await open("/", { ...size, storage: { "discgolf.dailybest.v1": JSON.stringify({ [d - 3]: 0, [d - 2]: 1 }) } });
  await waitText(q, "^▶ Play today's Daily");
  check(await waitText(q, "^❄ Freeze used for \\w{3}\\. Streak safe at 2\\.$").then(() => q.evaluate(() => document.body.innerText.includes("❄×0")), () => false), "a missed day: the card shows the freeze and the kept streak");
  check(await saved(q) === null, "loading the game doesn't spend the freeze");
  await q.screenshot({ path: path.join(OUT, `${size.width}-streak-freeze.png`) });
  await clickText(q, "^▶ Play today's Daily"); await nextState(q); await q.evaluate(() => window.__dga.finish());
  check(await waitText(q, "^Daily reward \\+80 .*🔥 3$", 10_000).then(() => true, () => false), "finishing it pays for day 3");
  check((await saved(q))?.frozenDays?.join() === `${d - 1}`, "and spends the freeze on yesterday");
  check(q.errors.length === 0, `0 console errors${q.errors.length ? ": " + q.errors.slice(0, 3).join(" | ") : ""}`);
  await q.ctx.close();
  check(p.errors.length === 0, `0 console errors${p.errors.length ? ": " + p.errors.slice(0, 3).join(" | ") : ""}`);
  return p;
};

groups.keyboard = async size => {
  const p = await open(CHALLENGE, size);
  await startChallenge(p);
  const a = await lie(p);
  await p.keyboard.press("ArrowUp"); await p.keyboard.press("Space");
  const flew = await p.evaluate(() => window.__dga.lie().phase !== "aim");
  check(flew, "ArrowUp + Space throws");
  const st = flew ? await nextState(p).catch(() => "timeout") : "aim";
  const b = st === "aim" ? await lie(p) : null;
  check(st === "card" || (b && b.feet < a.feet), `the throw gets closer to the pin (${a.feet} -> ${st === "card" ? "holed" : b?.feet} ft)`);
  if (st === "aim") {
    await p.keyboard.press("ArrowLeft"); await p.keyboard.press("Escape"); await p.keyboard.press("Space");
    const c = await lie(p);
    check(c.phase === "aim" && c.disc.x === b.disc.x && c.disc.y === b.disc.y, "Arrow + Esc + Space = no throw");
  }
  check(p.errors.length === 0, `0 console errors${p.errors.length ? ": " + p.errors.slice(0, 3).join(" | ") : ""}`);
  return p;
};

// Popup dialogs (review of 336cc18): focus lands on Close, Tab stays inside the
// aria-modal box, and Esc hands focus back to the badge that opened it.
groups.dialogs = async size => {
  const p = await open("/", size);
  await waitText(p, "^Single Player$");
  await p.evaluate(() => [...document.querySelectorAll("button")].find(b => b.querySelector(".text-2xl") && /Lv|Level/i.test(b.textContent))?.click());
  await waitText(p, "^Badges");
  const opened = await p.evaluate(() => {
    const b = [...document.querySelectorAll("button")].find(e => e.closest(".grid-cols-3") && e.parentElement.previousElementSibling?.textContent.startsWith("Badges"));
    b?.focus(); b?.click(); window.__opener = b; return !!b;
  });
  check(opened && await waitDialog(p, "", true).then(() => true, () => false), "a badge opens its info popup");
  const onClose = () => p.evaluate(() => document.activeElement?.getAttribute("aria-label") === "Close" && !!document.activeElement.closest('[role="dialog"]'));
  check(await p.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Close", { timeout: T }).then(() => true, () => false), "focus moves to Close");
  await p.keyboard.press("Tab"); await p.keyboard.press("Tab");
  check(await onClose(), "Tab stays inside the aria-modal popup");
  await p.keyboard.press("Escape");
  check(await p.waitForFunction(() => document.activeElement === window.__opener, { timeout: T }).then(() => true, () => false), "Esc closes it and focus goes back to the badge");
  check(p.errors.length === 0, `0 console errors${p.errors.length ? ": " + p.errors.slice(0, 3).join(" | ") : ""}`);
  return p;
};

groups.pause = async size => {
  const p = await open(CHALLENGE, { ...size, pad: true });
  await startChallenge(p);
  await p.keyboard.press("p");
  check(await waitDialog(p, "Paused", true).then(() => true, () => false), "P opens the Paused dialog");
  // The picture under the pause screen is still: repainting it only drains the battery.
  const repaints = () => p.evaluate(() => new Promise(done => {
    const c = document.querySelector("canvas:not([data-attract])").getContext("2d"), save = c.save;
    let n = 0;
    c.save = function () { n++; return save.call(this); };
    setTimeout(() => { delete c.save; done(n); }, 400);
  }));
  const still = await repaints();
  await p.keyboard.press("Escape");
  check(await waitDialog(p, "Paused", false).then(() => true, () => false), "Esc closes it");
  const moving = await repaints();
  check(still === 0 && moving > 0, `the board repaints in play, not under the pause screen (${moving} vs ${still} in 0.4 s)`);
  // Stubbed pad: Start (9) opens, B (1) closes. The game polls the pad every frame.
  const tap = async btn => {
    await p.evaluate(b => window.__pad(b, true), btn);
    await p.waitForFunction(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
    await p.evaluate(b => window.__pad(b, false), btn);
  };
  await tap(9);
  check(await waitDialog(p, "Paused", true).then(() => true, () => false), "pad Start opens the Paused dialog");
  await tap(1);
  check(await waitDialog(p, "Paused", false).then(() => true, () => false), "pad B closes it");
  check(!(await dialogOpen(p, "Paused")) && (await lie(p)).phase === "aim", "back in the round, still aiming");
  check(p.errors.length === 0, `0 console errors${p.errors.length ? ": " + p.errors.slice(0, 3).join(" | ") : ""}`);
  return p;
};

// The Game Drawer link: on the home screen, in a round and on the results, over no other
// control. In a round it asks first; elsewhere it goes straight there.
groups.games = async size => {
  const host = "game-drawer-ae1cf530.vercel.app";
  const shown = (p, where) => p.waitForFunction(() => document.querySelector('[data-testid="games"]'), { timeout: 5000 }).then(() => p.evaluate(() => {
    const all = [...document.querySelectorAll('[data-testid="games"]')].map(el => ({ el, r: el.getBoundingClientRect() }));
    const top = all.filter(({ el, r }) => el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)));
    if (top.length !== 1) return { visible: top.length };
    const { el, r } = top[0], after = getComputedStyle(el, "::after"), abs = after.position === "absolute";
    const layer = el.closest(".z-50, .z-30") ?? document;
    const hits = [...layer.querySelectorAll("button, h1, h2, canvas:not([data-attract])")].filter(b => { const q = b.getBoundingClientRect();
      if (b.matches("h1, h2")) { const g = document.createRange(); g.selectNodeContents(b); return [...g.getClientRects()].some(t => t.left < r.right && t.right > r.left && t.top < r.bottom && t.bottom > r.top); }
      return q.width && (layer !== document || !b.closest(".z-50, .z-30")) && !(layer !== document && b.matches("canvas")) && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top; }).map(b => b.textContent.trim() || b.tagName);
    return { visible: 1, w: abs ? parseFloat(after.width) : r.width, h: abs ? parseFloat(after.height) : r.height, inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, hits };
  })).then(async g => { check(g.visible === 1 && g.inside && g.w >= 44 && g.h >= 44 && !g.hits.length, `${where}: Games is on screen, >= 44 px, covers nothing (${JSON.stringify(g)})`); await p.screenshot({ path: path.join(OUT, `${size.width}-games-${where}.png`) }); });
  // The top one: the results lie over the home screen's.
  const tap = p => p.evaluate(() => [...document.querySelectorAll('[data-testid="games"]')].find(el => { const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }).click());
  const goes = async (p, act) => { const asked = p.waitForRequest(r => new URL(r.url()).host === host && r.isNavigationRequest(), { timeout: 5000 }).then(() => true, () => false); await act(); return asked; };

  let p = await open("/", size);
  await waitText(p, "^Single Player$");
  await shown(p, "home");
  check(await goes(p, () => tap(p)), "home: goes to the Game Drawer without asking");
  await p.ctx.close();

  p = await open(CHALLENGE, size);
  await startChallenge(p);
  await shown(p, "round");
  await tap(p);
  check(await waitDialog(p, "Leave this game?", true).then(() => true, () => false), "round: asks before leaving");
  await p.screenshot({ path: path.join(OUT, `${size.width}-games-ask.png`) });
  await clickText(p, "^Keep playing$");
  check(await waitDialog(p, "Leave this game?", false).then(async () => (await nextState(p)) === "aim" && (await planAndThrow(p)).flew, () => false), "Keep playing: the round goes on");
  await tap(p);
  await waitDialog(p, "Leave this game?", true);
  await p.keyboard.press("Escape");
  check(await waitDialog(p, "Leave this game?", false).then(() => true, () => false), "Esc keeps playing too");
  if (size.width < 500) {
    for (const [width, height] of [[390, 664], [360, 640], [844, 390]]) {
      await p.setViewport({ width, height, isMobile: true });
      await p.waitForFunction((w, h) => innerWidth === w && innerHeight === h && document.querySelector("canvas:not([data-attract])").getBoundingClientRect().height <= h, { timeout: 5000, polling: 50 }, width, height);
      await new Promise(r => setTimeout(r, 300)); // the board resizes on the next frames
      await shown(p, `round-${width}x${height}`);
    }
    await p.setViewport({ ...size, isMobile: true });
  }
  await tap(p);
  await waitDialog(p, "Leave this game?", true);
  check(await goes(p, () => clickText(p, "^Leave$")), "Leave: goes to the Game Drawer");
  await p.ctx.close();

  p = await open(CHALLENGE, size);
  await startChallenge(p);
  await p.evaluate(() => window.__dga.finish());
  await p.waitForFunction(() => window.__dga.screen() === "gameComplete", { timeout: T, polling: 50 });
  for (let i = 0; i < 5 && await p.evaluate(() => { const b = [...document.querySelectorAll("button")].find(b => /^Skip$/.test(b.textContent.trim())) ?? document.querySelector('[aria-label*="evel"][role="dialog"] button'); b?.click(); return !!b; }); i++) await new Promise(r => setTimeout(r, 200));
  await shown(p, "results");
  check(await goes(p, () => tap(p)), "results: goes to the Game Drawer without asking");
  await p.ctx.close();

  // Between two tournament rounds the event is still on (leaving gives it up).
  p = await open("/", size);
  for (const t of ["^Single Player$", "^Tournaments", "^Play$"]) { await waitText(p, t); await clickText(p, t); }
  await nextState(p);
  await p.evaluate(() => window.__dga.finish());
  await waitText(p, "Quit tournament$");
  await p.evaluate(() => [...document.querySelectorAll('[data-testid="games"]')].at(-1).click());
  check(await waitDialog(p, "Leave this game?", true).then(() => true, () => false), "between tournament rounds: asks before leaving");
  await p.keyboard.press("Escape");
  check(await waitDialog(p, "Leave this game?", false).then(() => p.evaluate(() => window.__dga.screen() === "gameComplete"), () => false), "Esc stays in the tournament");
  check(p.errors.length === 0, `0 console errors${p.errors.length ? ": " + p.errors.slice(0, 3).join(" | ") : ""}`);
  return p;
};

// Desktop round menu: every ☰ action is a one-click button in the left column, and the
// icon stays on phones. Real mouse clicks, because a click must not leave Space on Restart.
groups.menu = async size => {
  const wide = size.width >= 1024;
  const read = p => p.evaluate(() => {
    const m = document.querySelector('[data-testid="round-menu"]'), bs = [...(m?.querySelectorAll("button") ?? [])], r = m?.getBoundingClientRect();
    const c = document.querySelector("canvas:not([data-attract])").getBoundingClientRect();
    return { icon: !!document.querySelector('button[aria-label="Menu"]'), items: bs.map(b => b.firstChild.textContent.trim()), minH: Math.min(...bs.map(b => b.getBoundingClientRect().height)),
      fits: !!r && r.top >= 0 && r.bottom <= innerHeight && r.right <= c.left && bs.every(b => b.scrollWidth <= b.clientWidth) };
  });
  const press = async (p, name) => { for (const b of await p.$$('[data-testid="round-menu"] button')) if ((await b.evaluate(e => e.textContent)).includes(name)) return b.click(); throw new Error(`no ${name} button`); };
  const items = async (p, want, where) => { const got = (await read(p)).items; check(got.join() === want.join(), `${where}: ${got.join(", ")}`); };
  const p = await open(CHALLENGE, size);
  await startChallenge(p);
  let m = await read(p);
  if (!wide) {
    check(m.icon && !m.items.length, "phone: ☰ icon, no side menu");
    // Turned sideways: the controls move beside the board, which keeps the height of the screen.
    const board = () => p.evaluate(() => { const c = document.querySelector("canvas:not([data-attract])").getBoundingClientRect(), b = [...document.querySelectorAll('[data-tut], button[aria-label="Menu"]')].map(e => e.getBoundingClientRect());
      return { w: Math.round(c.width), beside: b.length === 4 && b.every(r => r.left >= c.right && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight) }; });
    for (const [width, height] of [[844, 390], [667, 375], [568, 320]]) {
      await p.setViewport({ width, height, isMobile: true }); // flipping isMobile would reload the page
      const ok = await p.waitForFunction(h => { const c = document.querySelector("canvas:not([data-attract])").getBoundingClientRect().height; return innerHeight === h && c > h * 0.9 && c <= h; }, { timeout: 5000, polling: 50 }, height).then(() => true, () => false);
      const b = await board();
      check(ok && b.beside, `${width}x${height} (sideways): board ${b.w} px wide, all controls and ☰ beside it`);
      await p.screenshot({ path: path.join(OUT, `${width}x${height}-menu-round.png`) });
    }
    // Too short for the controls (browser bars on a small phone): the column scrolls to its very top and bottom.
    await p.setViewport({ width: 568, height: 200, isMobile: true });
    await p.waitForFunction(() => innerHeight === 200 && document.querySelector("canvas:not([data-attract])").getBoundingClientRect().height <= 200, { timeout: 5000, polling: 50 });
    const ends = await p.evaluate(() => { const inner = document.querySelector('[data-tut="disc"]').parentElement, col = inner.parentElement, c = col.getBoundingClientRect();
      col.scrollTop = 0; const top = Math.round(inner.getBoundingClientRect().top - c.top);
      col.scrollTop = col.scrollHeight; const bottom = Math.round(c.bottom - inner.getBoundingClientRect().bottom);
      return { over: col.scrollHeight - col.clientHeight, top, bottom, discs: document.querySelectorAll('[data-tut="disc"] button').length }; });
    check(ends.over > 0 && ends.top >= 0 && ends.bottom >= 0, `568x200 (sideways): the controls scroll from the bag to ☰ (${JSON.stringify(ends)})`);
    await p.setViewport({ ...size, isMobile: true });
    await p.waitForFunction(w => innerWidth === w && document.querySelector("canvas:not([data-attract])").getBoundingClientRect().width === w, { timeout: 5000, polling: 50 }, size.width);
    check(!(await board()).beside, "upright again: controls under a full-width board");
    await p.click('button[aria-label="Menu"]');
    check(await waitDialog(p, "Paused", true).then(() => true, () => false), "☰ opens the Paused dialog");
    return p;
  }
  // Landscape tablet and short laptop windows: still beside the board and fully on screen.
  for (const [width, height] of [[1024, 768], [1024, 600], [1366, 625], [size.width, size.height]]) {
    await p.setViewport({ width, height });
    await p.waitForFunction(w => innerWidth === w, { timeout: 5000, polling: 50 }, width);
    m = await read(p);
    check(!m.icon && m.fits && m.minH >= 44, `${width}x${height}: no ☰, buttons on screen left of the board, >= 44 px (min ${Math.round(m.minH)})`);
    await p.screenshot({ path: path.join(OUT, `${width}x${height}-menu-round.png`) });
  }
  await items(p, ["Pause", "Restart round", "Exit to home"], "solo round");
  await p.setViewport({ width: 1024, height: 1366 });
  check(await p.waitForSelector('button[aria-label="Menu"]', { timeout: 5000 }).then(async () => !(await read(p)).items.length, () => false), "1024x1366 (portrait): back to ☰, no side menu");
  await p.setViewport(size);
  await p.waitForSelector('[data-testid="round-menu"]', { timeout: 5000 });
  await press(p, "Pause");
  check(await waitDialog(p, "Paused", true).then(() => true, () => false), "Pause: one click opens the Paused dialog");
  await p.screenshot({ path: path.join(OUT, `${size.width}-menu-paused.png`) });
  await press(p, "Continue");
  check(await waitDialog(p, "Paused", false).then(() => true, () => false), "Continue in the side menu closes it");
  await planAndThrow(p);
  await p.keyboard.press("Space");
  let st = await nextState(p);
  if (st === "card") { await p.keyboard.press("Space"); st = await nextState(p); }
  const before = await lie(p);
  await press(p, "Restart");
  await p.waitForFunction(b => { const l = window.__dga.lie(); return l.hole === 0 && l.phase === "aim" && (b.hole > 0 || l.disc.y !== b.disc.y); }, { timeout: T, polling: 50 }, before);
  check(true, "Restart round: one click is back on hole 1's tee");
  await p.keyboard.press("ArrowUp"); await p.keyboard.press("Space");
  check((await lie(p)).phase === "fly", "Space still throws after clicking Restart");
  await press(p, "Exit");
  check(await waitText(p, "^Single Player$").then(async () => !(await p.$('[data-testid="round-menu"]')), () => false), "Exit to home: one click is home, menu gone");
  // Rounds that can't restart: a tournament round, and a Career event (Sim instead).
  await clickText(p, "^Single Player$"); await waitText(p, "^Tournaments"); await clickText(p, "^Tournaments");
  await waitText(p, "^Play$"); await clickText(p, "^Play$");
  await nextState(p);
  await items(p, ["Pause", "Exit to home"], "tournament");
  await press(p, "Exit");
  await p.waitForFunction(() => window.__dga.screen() === "title", { timeout: 5000, polling: 50 });
  await p.goto(`${BASE}/`); await waitText(p, "^Single Player$");
  await clickText(p, "^Single Player$"); await waitText(p, "^Career"); await clickText(p, "^Career");
  await waitText(p, "Empty slot"); await clickText(p, "Empty slot");
  await p.waitForSelector('input[aria-label="Your name"]'); await p.type('input[aria-label="Your name"]', "Tester");
  await clickText(p, "^Begin career$"); await waitText(p, "^Events$"); await clickText(p, "^Events$"); await waitText(p, "^Play$"); await clickText(p, "^Play$");
  await nextState(p);
  await items(p, ["Pause", "⚡ Sim rest of round", "Exit to home"], "Career event");
  await p.screenshot({ path: path.join(OUT, `${size.width}-menu-career.png`) });
  await press(p, "Sim");
  check(await p.waitForFunction(() => window.__dga.screen() === "title" && !document.querySelector('[data-testid="round-menu"]'), { timeout: 5000, polling: 50 }).then(() => true, () => false), "Sim: one click ends the event and opens the Career hub");
  // School events are listed at par 27; the nine holes drawn for one are mostly more.
  await clickText(p, "^Events$"); await waitText(p, "^Play$");
  await p.evaluate(() => { // a 9-hole one: the 18-hole courses always had their own par
    const rowOf = b => { let n = b; while (n && !/9-hole|Glendoveer|Winthrop/.test(n.innerText)) n = n.parentElement; return n?.innerText ?? ""; };
    [...document.querySelectorAll("button")].find(b => b.textContent === "Play" && /9-hole/.test(rowOf(b))).click();
  });
  await nextState(p);
  await p.evaluate(() => window.__dga.finish(0));
  const evenPar = await p.waitForFunction(() => document.body.innerText.match(/ of \d+ · (E|[+-]\d+) \((\d+)\)/)?.slice(1).join(" "), { timeout: 5000, polling: 50 }).then(h => h.jsonValue(), () => "no result");
  check(/^E /.test(evenPar), `a played Career event counts to par against its own holes (even par shows ${evenPar})`);
  // A quiet season has no wrap-up card, so a double tap lands on Advance twice.
  await clickText(p, "^Advance to next season"); await clickText(p, "^Advance to next season");
  await new Promise(r => setTimeout(r, 200));
  const season = await p.evaluate(() => document.body.innerText.match(/· Season (\d+)/)?.[1]);
  check(season === "2", `a double tap on Advance moves one season, not two (Season ${season})`);
  await tallButtons(p, "Career hub");
  check(p.errors.length === 0, `0 console errors${p.errors.length ? ": " + p.errors.slice(0, 3).join(" | ") : ""}`);
  return p;
};

groups.modes = async size => {
  const shots = [];
  let dailyFailed = false;
  for (const [name, route] of [["Daily", ["^▶ Play today's Daily"]], ["Pro Tour", ["^2026 Pro Tour", "STOP", "^Play 18$"]], ["Weekly Tour Stop", ["^Weekly Tour Stop[A-Z]"]], ["Surprise me", ["^🎲 Surprise me$"]]]) {
    const p = await open("/", size), before = laneFails();
    await waitText(p, "^Single Player$").catch(() => {});
    let ok = true; // all start from the home screen
    for (const s of route) {
      if (!ok) break;
      if (s === "STOP") {
        // Henry 2026-12-23: only playable stops, numbered 1..21, no "coming later" cards.
        const list = await p.waitForSelector("[data-stop]", { timeout: 15_000 }).then(() => p.evaluate(() => ({
          stops: [...document.querySelectorAll("[data-testid=pt-stops] [data-stop]")].map(b => `${b.tagName}${b.dataset.stop}`).join(),
          later: /coming (later|soon)|· later/i.test(document.querySelector("[data-testid=protour-panel]").innerText),
        })), () => null);
        check(list?.stops === Array.from({ length: 21 }, (_, i) => `BUTTON${i + 1}`).join() && !list.later, `Pro Tour lists 21 playable stops, 1 to 21, none "coming later"${list ? "" : " (no list)"}`);
        await p.screenshot({ path: path.join(OUT, `${size.width}-modes-protour.png`) });
        ok = await p.waitForSelector("button[data-stop]", { timeout: 15_000 }).then(b => b.click()).then(() => true, () => false);
      } else ok = await waitText(p, s, 15_000).then(() => clickText(p, s), () => false);
      // Henry 2026-12-16, 12-23: the Pro Tour plays whole courses only, no single holes.
      if (ok && s === "STOP") check(await waitText(p, "^Play 18$", 15_000).then(() => p.evaluate(() => !document.querySelector("[data-hole]") && !/practice a hole|hole \d/i.test(document.querySelector("[data-testid=protour-panel]").innerText)), () => false), "Pro Tour: course detail has no hole list or single-hole play");
      if (ok && s === "STOP") await p.screenshot({ path: path.join(OUT, `${size.width}-modes-protour-course.png`) });
      if (ok && s === "STOP" && size.width < 1024) { // the list and the course share one pane
        await clickText(p, "^‹ Season$");
        await p.waitForSelector("[data-stop='17']").then(b => b.click());
        await waitText(p, "^‹ Season$"); await clickText(p, "^‹ Season$");
        await p.waitForSelector("[data-stop='17']"); await new Promise(r => setTimeout(r, 100));
        check(await p.evaluate(() => { const r = document.querySelector("[data-stop='17']").getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight && document.activeElement?.dataset.stop === "17"; }), "Pro Tour: back from a course returns to its stop in the list");
        await p.$eval("[data-stop='1']", b => b.click());
      }
    }
    const st = ok ? await nextState(p).catch(() => "timeout") : "menu";
    if (check(st === "aim", `${name} loads to the first tee${st === "aim" ? "" : ` (got ${st})`}`)) {
      const from = (await lie(p)).disc;
      const r = await planAndThrow(p);
      check(r.ok && r.flew && (await discMoved(p, from)), `${name}: first __dga.throw moves the disc`);
    }
    check(p.errors.length === 0, `${name}: 0 console errors${p.errors.length ? ": " + p.errors.slice(0, 3).join(" | ") : ""}`);
    if (name === "Daily") dailyFailed = laneFails() > before;
    shots.push(p);
  }
  await shots[0].screenshot({ path: path.join(OUT, `${size.width}-modes-daily${dailyFailed ? "-FAIL" : ""}.png`) }).catch(() => {});
  await shots[0].ctx.close().catch(() => {});
  return shots[1];
};

// Left open overnight: the home card must move to the new day without a reload.
groups.newday = async size => {
  const p = await open("/", { ...size, storage: { "discgolf.dailybest.v1": JSON.stringify({ [dayOf(Date.now())]: -3 }) } });
  await p.evaluateOnNewDocument(() => {
    const now = Date.now.bind(Date), every = window.setInterval.bind(window);
    window.__skew = 0; Date.now = () => now() + window.__skew;
    window.setInterval = (f, ms, ...a) => every(f, ms === 30_000 ? 100 : ms, ...a); // the menu's minute clock
  });
  await p.reload({ waitUntil: "load" });
  const cardSays = t => p.waitForFunction(t => document.body.innerText.includes(t), { timeout: 10_000, polling: 50 }, t).then(() => true, () => false);
  check(await cardSays("Best today -3"), "the Daily card shows today's best");
  await p.evaluate(() => { window.__skew = 86_400_000; });
  check(await cardSays("not played yet today") && await cardSays("🔥 1"), "the next day's Daily shows without a reload, streak kept");
  // A Daily begun before the rollover and finished ten minutes after it still earns its day.
  await clickText(p, "^▶ Play today's Daily");
  await nextState(p);
  await p.evaluate(() => {
    const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Chicago", hour: "2-digit", minute: "2-digit" }).format(Date.now()).split(":").map(Number);
    window.__skew += (1440 - h * 60 - m + 10) * 60_000;
    window.__dga.finish(-1);
  });
  check(await p.waitForFunction(() => Object.values(JSON.parse(localStorage.getItem("discgolf.dailybest.v1") || "{}")).includes(-9), { timeout: 5000, polling: 50 }).then(() => true, () => false), "a Daily finished just after midnight keeps its stars and streak day");
  check(p.errors.length === 0, `0 console errors${p.errors.length ? ": " + p.errors.join(" | ") : ""}`);
  return p;
};
// Rounds that finish every daily and weekly goal in the pools of the day they're dated.
const dayOf = date => Date.parse(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(date)) / 86_400_000;
const goalRounds = date => {
  const scores = Array.from({ length: 18 }, (_, i) => (i < 6 ? 1 : 2)), pars = Array(18).fill(3);
  const row = (mode, seed) => ({ mode, seed, total: 30, date, scores, pars, putterBirdies: 2, longMakes: 2, stats: { c1x: [2, 2], c2: [4, 4], parked: 0, penalties: 0 } });
  return [...Array(8).fill(["ranked", 7]), ["daily", dayOf(date)], ["daily", dayOf(date)], ["tour", TOUR_SEED], ["tour", TOUR_SEED + 1], ["tour", TOUR_SEED + 2]].map(([m, seed]) => row(m, seed));
};
const openGoals = async p => {
  await waitText(p, "^Single Player$");
  await p.evaluate(() => [...document.querySelectorAll("button[aria-label]")].find(b => b.getAttribute("aria-label").split(",")[0] === "Goals").click());
  await waitText(p, "^Goals$");
};
// The Goals panel in the first full week of finish-in-a-sitting goals (or today, once that's past).
groups.goals = async size => {
  const at = Math.max(Date.now(), Date.parse("2026-12-29T18:00:00Z"));
  const p = await open("/", { ...size, storage: { "discgolf.history.v1": JSON.stringify(goalRounds(at)) } });
  await p.evaluateOnNewDocument(skew => { const now = Date.now.bind(Date); Date.now = () => now() + skew; }, at - Date.now());
  await p.reload({ waitUntil: "load" });
  await openGoals(p);
  const read = () => p.evaluate(() => ({ rows: document.querySelectorAll(".z-30 .bg-\\[\\#1a1d23\\]").length, sw: document.documentElement.scrollWidth, iw: innerWidth, coins: Number(localStorage.getItem("discgolf.coins.v1")), text: document.querySelector(".z-30").innerText }));
  const a = await read();
  check(a.rows === 8 && (a.text.match(/Bonus: finish all three/g) ?? []).length === 2, `three goals and a bonus, daily and weekly (${a.rows} rows)`);
  check(!/\d+ rounds (today|this week)|birdies this week/.test(a.text), "no \"play N rounds\" goals");
  check(a.sw <= a.iw, `no horizontal overflow (${a.sw} <= ${a.iw})`);
  await tallButtons(p, "Goals");
  await p.screenshot({ path: path.join(OUT, `${size.width}-goals-ready.png`) });
  const claim = () => p.evaluate(() => { const b = document.querySelector('.z-30 button[aria-label^="Claim 150 coins, Bonus"]'); b?.click(); return !!b; });
  check(await claim(), "the daily bonus is ready once all three goals are done");
  const b = await read();
  check(b.coins === a.coins + 150 && !(await claim()), `it pays 150 coins, once (${a.coins} -> ${b.coins})`);
  const rest = await p.evaluate(() => { const b = [...document.querySelectorAll(".z-30 button")].find(b => /^Claim all/.test(b.textContent)); const t = b?.textContent; b?.click(); return Number(/\+(\d+)/.exec(t)?.[1]); });
  await p.waitForFunction(() => !document.querySelector('.z-30 button[aria-label^="Claim "]'), { timeout: 5000, polling: 50 }).catch(() => {});
  const c = await read();
  check(rest > 0 && c.coins === b.coins + rest && (c.text.match(/Claimed/g) ?? []).length === 6 && !/Claim all/.test(c.text), `Claim all takes the other five finished goals, not the two unfinished (+${rest}: ${b.coins} -> ${c.coins})`);
  check(p.errors.length === 0, `0 console errors${p.errors.length ? ": " + p.errors.join(" | ") : ""}`);
  return p;
};
// Goals finished yesterday but never claimed pay out on the next visit, once.
groups["missed-goals"] = async size => {
  const date = Date.now() - 86_400_000;
  const history = goalRounds(date), today = dayOf(Date.now());
  const goals = today - 1 >= 20812 ? 4 : 3; // the all-three bonus starts Dec 25 2026
  const p = await open("/", { ...size, storage: { "discgolf.history.v1": JSON.stringify(history), "discgolf.dailybest.v1": JSON.stringify({ [today]: -3 }) } });
  check(await p.waitForFunction(() => document.querySelector('[role="status"]')?.textContent.includes("Goals you finished: +"), { timeout: 20_000, polling: 50 }).then(() => true, () => false), "a toast says how many coins yesterday's unclaimed goals paid");
  const read = () => p.evaluate(() => ({ coins: Number(localStorage.getItem("discgolf.coins.v1")), daily: JSON.parse(localStorage.getItem("discgolf.owned.v1") || "[]").filter(k => k.startsWith("daily:")).length }));
  const paid = await read();
  check(paid.coins > 0 && paid.daily === goals, `yesterday's goals are claimed (${paid.daily} claimed, ${paid.coins} coins)`);
  await p.screenshot({ path: path.join(OUT, `${size.width}-missed-goals-toast.png`) });
  await p.reload({ waitUntil: "load" });
  // Today's best shows once both the save and the clock are in, which is what the payout waits for;
  // opening Goals then makes React run any effect still pending, so a second payment is already stored.
  await p.waitForFunction(() => document.body.innerText.includes("Best today -3"), { timeout: 20_000, polling: 50 });
  await openGoals(p);
  const again = await read();
  check(again.coins === paid.coins, `a second visit pays nothing more (${again.coins})`);
  check(p.errors.length === 0, `0 console errors${p.errors.length ? ": " + p.errors.join(" | ") : ""}`);
  return p;
};
// A round left mid-way continues from the menu: a Pro Tour round too, and a best
// round finished after a resume keeps its ghost lines on the right holes.
groups.resume = async size => {
  const snap = (mode, seed, holes) => ({ "discgolf.resume.v1": JSON.stringify({ v: 1, mode, seed, scores: Array(holes).fill(3) }) });
  const t = await open("/", { ...size, storage: snap("tour", TOUR_SEED, 3) });
  check(await waitText(t, "Continue round .* hole 4$").then(() => clickText(t, "Continue round"), () => false), "the menu offers the Pro Tour round at hole 4");
  check((await nextState(t).catch(() => "timeout")) === "aim" && (await lie(t)).hole === 3, "it resumes on hole 4's tee");
  for (let i = 0; i < 25 && (await nextState(t).catch(() => "timeout")) === "aim"; i++) await planAndThrow(t);
  const left = await t.evaluate(() => { const r = JSON.parse(localStorage.getItem("discgolf.resume.v1")); return { holes: r.scores.length, throws: r.paths?.map((h) => h.length), discs: r.discs?.map((h) => h.length), kb: Math.round(JSON.stringify(r).length / 102.4) / 10 }; });
  check(left.holes === 4 && left.throws?.length === 4 && left.throws[3] > 0 && left.discs?.[3] === left.throws[3], `a finished hole saves its throws (${JSON.stringify(left)})`);
  await t.evaluate(() => window.__dga.finish());
  const tour = await t.waitForFunction(k => localStorage.getItem(k), { timeout: 5000 }, `discgolf.ghost.tour-${TOUR_SEED}`).then(h => h.jsonValue(), () => null);
  check(!!tour && JSON.parse(tour).length === 18, `a Pro Tour best round is kept as a ghost (${tour?.length ?? 0} characters)`);
  check(t.errors.length === 0, `0 console errors${t.errors.length ? ": " + t.errors.join(" | ") : ""}`);
  await t.ctx.close();
  const p = await open("/", { ...size, storage: snap("course", 5, 17) });
  await waitText(p, "Continue round");
  await clickText(p, "Continue round");
  await nextState(p);
  const from = (await lie(p)).disc;
  await planAndThrow(p);
  await discMoved(p, from);
  await p.evaluate(() => window.__dga.finish());
  const ghost = await p.waitForFunction(() => JSON.parse(localStorage.getItem("discgolf.ghost.course") || "null"), { timeout: 5000 }).then(h => h.jsonValue(), () => []);
  check(ghost.length === 18 && ghost[0].length === 0 && ghost[17].length > 0, `the best round's ghost lines sit on hole 18, not hole 1 (${ghost.length} holes)`);
  // The throws before the break count too: stats, goals, mastery and the ghost.
  const q = await open("/", { ...size, storage: { "discgolf.resume.v1": JSON.stringify({ v: 1, mode: "course", seed: 5, scores: Array(17).fill(3),
    paths: Array(17).fill([[{ x: 0, y: 0 }, { x: 50, y: 50 }], [{ x: 50, y: 50 }, { x: 60, y: 60 }]]), discs: Array(17).fill(["wraith", "aviar"]) }) } });
  await waitText(q, "Continue round");
  await clickText(q, "Continue round");
  await nextState(q);
  await q.evaluate(() => window.__dga.finish());
  const kept = await q.waitForFunction(() => { const h = JSON.parse(localStorage.getItem("discgolf.history.v1") || "[]"), g = JSON.parse(localStorage.getItem("discgolf.ghost.course") || "null"); return g && h.length && { ghost: g.map((x) => x.length), penalties: h.at(-1).stats.penalties, long: h.at(-1).longMakes }; }, { timeout: 5000 }).then(h => h.jsonValue(), () => null);
  check(kept?.ghost.slice(0, 17).every((n) => n === 2) && kept.penalties > 0 && kept.long === 17, `throws from before the break still count (${JSON.stringify(kept)})`);
  await q.ctx.close();
  // A Ranked round in between: its field must not turn up in the round that is picked up again.
  const k = await open("/", { ...size, storage: snap("course", 5, 13) });
  const tap = async t => { await waitText(k, t); await clickText(k, t); };
  await tap("^Online$"); await tap("Ranked"); await tap("^Play placement round"); await nextState(k);
  await k.evaluate(() => window.__dga.finish());
  await k.waitForFunction(() => window.__dga.screen() === "gameComplete", { timeout: T });
  await k.evaluate(() => [...document.querySelectorAll("button")].find(b => /Back to Ranked/.test(b.textContent)).click());
  await k.waitForFunction(() => window.__dga.screen() === "title", { timeout: T });
  for (let i = 0; i < 4; i++) await k.evaluate(() => [...document.querySelectorAll('[aria-label="Close"]')].at(-1)?.click());
  await clickText(k, "‹ Back$");
  await tap("Continue round .* hole 14$");
  let at = await nextState(k).catch(() => "timeout");
  for (let i = 0; i < 25 && at === "aim"; i++) { await planAndThrow(k); at = await nextState(k).catch(() => "timeout"); }
  const field = await k.evaluate(() => /Leaderboard/i.test(document.querySelector("canvas").parentElement.innerText));
  check(at === "card" && !field, `after a Ranked round, a resumed round shows no rivals' board between holes (${at})`);
  await k.screenshot({ path: path.join(OUT, `${size.width}-resume-after-ranked.png`) });
  await k.ctx.close();
  return p;
};
// A round that ends with no connection is kept for later, and isn't posted over and over
// (it once went out ~100 times a second for as long as the results were up).
groups.offpost = async size => {
  const p = await open("/", { ...size, storage: { "discgolf.boardname.v1": JSON.stringify({ kind: "name", name: "Verify" }) } });
  await p.evaluate(() => {
    const real = window.fetch, every = window.setInterval; window.__posts = 0;
    window.setInterval = (f, ms, ...a) => { if (ms === 30_000) window.__retry = f; return every(f, ms, ...a); };
    window.fetch = (u, o) => {
      if (o?.method !== "POST" || !new Headers(o.headers).has("next-action")) return real(u, o);
      if (String(o.body).includes("Verify")) window.__posts++;
      if (window.__server) return window.__server;
      return Promise.reject(new TypeError("Failed to fetch"));
    };
  });
  await waitText(p, "^Weekly Tour Stop[A-Z]"); await clickText(p, "^Weekly Tour Stop[A-Z]");
  if (!check(await nextState(p).catch(() => "timeout") === "aim", "offline: the weekly round starts")) return p;
  await p.evaluate(() => window.__dga.finish(1));
  check(await waitText(p, "^No connection\\. This score posts by itself", 10_000).then(() => true, () => false), "offline: the results say the score posts later");
  await new Promise(r => setTimeout(r, 1000));
  const { posts, kept } = await p.evaluate(() => ({ posts: window.__posts, kept: JSON.parse(localStorage.getItem("discgolf.pendingposts.v1") || "[]").length }));
  check(kept === 1 && posts > 0 && posts <= 3, `offline: the score is kept, not posted in a loop (${posts} tries, ${kept} kept)`);
  // The server answers again with no "online" event: the timed retry posts it. A new round
  // started before that answer lands is still unsaved, so it must post its own score.
  await p.evaluate(() => {
    window.__posts = 0;
    window.__server = new Promise(r => { window.__answer = () => r(new Response('0:{"a":"$@1","f":"","b":"x"}\n1:{"ok":true,"name":"Verify"}\n', { headers: { "content-type": "text/x-component" } })); }).then(r => { window.__server = null; return r; });
    window.__retry?.();
  });
  check(await p.waitForFunction(() => window.__posts === 1, { timeout: 5000 }).then(() => true, () => false), "offline: the kept score is tried again without an online event");
  await clickText(p, "Play again$");
  if (!check(await nextState(p).catch(() => "timeout") === "aim", "offline: a new round starts while it posts")) return p;
  await p.evaluate(() => window.__answer());
  check(await p.waitForFunction(() => !localStorage.getItem("discgolf.pendingposts.v1"), { timeout: 5000 }).then(() => true, () => false), "offline: the kept score posted");
  await p.evaluate(() => window.__dga.finish(2));
  check(await waitText(p, "^No connection\\. This score posts by itself", 10_000).then(() => true, () => false), "offline: the new round posts its own score, not marked saved by the old one");
  return p;
};

// A Putting score finished without a connection is kept and posts itself (as minus the putts made).
groups.offmini = async size => {
  const p = await open("/", { ...size, storage: { "discgolf.boardname.v1": JSON.stringify({ kind: "name", name: "Verify" }) } });
  // In place before the game runs: its retry timer starts once, when the page opens.
  await p.evaluateOnNewDocument(() => {
    const real = window.fetch, every = window.setInterval; window.__sent = [];
    window.setInterval = (f, ms, ...a) => { if (ms === 30_000) window.__retry = f; return every(f, ms, ...a); };
    window.fetch = (u, o) => {
      if (o?.method !== "POST" || !new Headers(o.headers).has("next-action")) return real(u, o);
      if (!window.__up) return Promise.reject(new TypeError("Failed to fetch"));
      if (String(o.body).includes("Verify")) window.__sent.push(String(o.body));
      return Promise.resolve(new Response('0:{"a":"$@1","f":"","b":"x"}\n1:{"ok":true,"name":"Verify"}\n', { headers: { "content-type": "text/x-component" } }));
    };
  });
  await p.reload({ waitUntil: "load" });
  for (const t of ["^Practice", "^Putting$"]) { await waitText(p, t); await clickText(p, t); }
  if (!check(await nextState(p).catch(() => "timeout") === "aim", "offline mini: Putting starts")) return p;
  await planAndThrow(p); // sink the first, then putt the wrong way: one miss ends it
  if (!check(await nextState(p).catch(() => "timeout") === "aim", "offline mini: the first putt drops")) return p;
  await p.evaluate(() => { const d = window.__dga, s = d.plan(); d.throw(s.angle + Math.PI, s.power); });
  check(await waitText(p, "^No connection\\. This score posts by itself", 15_000).then(() => true, () => false), "offline mini: the results say the score posts later");
  const kept = await p.evaluate(() => JSON.parse(localStorage.getItem("discgolf.pendingposts.v1") || "[]").map(k => `${k.course}:${k.strokes}`).join());
  check(kept === "putt:-1", `offline mini: the score is kept (${kept})`);
  await p.evaluate(() => { window.__up = true; window.__retry(); });
  check(await waitText(p, "^Posted as Verify").then(() => true, () => false), "offline mini: it posts by itself and the card says so");
  const sent = await p.evaluate(() => ({ sent: window.__sent, left: localStorage.getItem("discgolf.pendingposts.v1") }));
  check(sent.sent.length === 1 && /"Verify",1,"putt"/.test(sent.sent[0]) && !sent.left, `offline mini: sent once, as 1 putt made (${sent.sent})`);
  return p;
};

// One Shot: a throw shows the card, keeps the best stars, and pays each star once.
groups.oneshot = async size => {
  const p = await open("/", size);
  const saved = () => p.evaluate(() => ({ stars: JSON.parse(localStorage.getItem("discgolf.shotstars.v1") || "{}").open ?? 0, coins: Number(localStorage.getItem("discgolf.coins.v1") || 0) }));
  for (const t of ["^Practice", "^One Shot \\d", "^1\\. Open air"]) { await waitText(p, t); await clickText(p, t); }
  if (!check(await nextState(p).catch(() => "timeout") === "aim", "one shot: the shot starts")) return p;
  check(await p.evaluate(() => document.querySelectorAll("h1").length) === 1, "in play: one page heading");
  const before = await saved();
  await p.evaluate(() => window.__dga.throw(Math.PI / 2, 0.4)); // the wrong way
  check(await waitText(p, "ft from the pin").then(() => true, () => false), "one shot: a miss shows the distance");
  check((await saved()).stars === 0, "one shot: a miss earns nothing");
  check(await p.evaluate(() => document.activeElement?.textContent) === "↻ Retry", "one shot: Retry is ready after a miss");
  await p.keyboard.press("Enter");
  if (!check(await nextState(p, 5_000).catch(() => "timeout") === "aim", "one shot: Enter presses Retry")) return p;
  await planAndThrow(p);
  check(await waitText(p, "In the basket|ft from the pin").then(() => true, () => false), "one shot: a good throw shows its card");
  await p.screenshot({ path: path.join(OUT, `${size.width}-oneshot-result.png`) });
  const after = await saved();
  check(after.stars === 3 && after.coins === before.coins + 30, `one shot: 3 stars saved and paid (${JSON.stringify(after)})`);
  // A pad's stick and A button arrive as untrusted keys: left from Next to Retry, then press it.
  await p.evaluate(() => { for (const key of ["ArrowLeft", " "]) window.dispatchEvent(new KeyboardEvent("keydown", { key, cancelable: true })); });
  if (!check(await nextState(p, 5_000).catch(() => "timeout") === "aim", "one shot: a pad presses Retry")) return p;
  await planAndThrow(p);
  await waitText(p, "In the basket|ft from the pin");
  check((await saved()).coins === after.coins, "one shot: the same stars don't pay twice");
  await clickText(p, "^Next$"); await nextState(p);
  await p.screenshot({ path: path.join(OUT, `${size.width}-oneshot-aim.png`) });
  check(await waitText(p, "^The gap").then(() => true, () => false), "one shot: Next opens the second shot");
  await p.evaluate(() => window.__dga.throw(Math.PI / 2, 0.4));
  await waitText(p, "ft from the pin"); await p.keyboard.press("Escape");
  check(await waitText(p, "^3/60 ★").then(() => true, () => false), "one shot: the list shows the stars");
  // 27 stars from before the badges existed + 3 now = the 30-star badge, paid once.
  await p.evaluate(() => {
    const ids = ["gap", "pond", "lefty", "righty", "gate", "climb", "drop", "headwind", "tailwind"];
    localStorage.setItem("discgolf.shotstars.v1", JSON.stringify(Object.fromEntries(ids.map(id => [id, 3]))));
  });
  const rich = await saved();
  await clickText(p, "^1\\. Open air"); await nextState(p); await planAndThrow(p);
  check(await waitText(p, "Badge: Dead Aim").then(() => true, () => false), "one shot: 30 stars show the badge");
  await p.screenshot({ path: path.join(OUT, `${size.width}-oneshot-badge.png`) });
  const paid = (await saved()).coins - rich.coins;
  check(paid === 180, `one shot: the badge pays once with the stars (${paid})`);
  await p.keyboard.press("Escape"); await waitText(p, "^30/60 ★");
  await clickText(p, "‹ Back$");
  check(await waitText(p, "^One Shot 30/60 ★").then(() => true, () => false), "one shot: the Practice card shows the stars");
  await p.screenshot({ path: path.join(OUT, `${size.width}-oneshot-practice.png`) });
  // A friend's dare: the link names the shot, a miss leaves it standing, a better throw wins it.
  await p.goto(`${BASE}/?shot=open.35.Sam`); await waitText(p, "Sam dares you: 35 ft from the pin on Open air");
  await p.screenshot({ path: path.join(OUT, `${size.width}-oneshot-dared.png`) });
  const card = await p.evaluate(async () => {
    const url = document.querySelector('meta[property="og:image"]')?.content ?? "";
    const { pathname, search } = new URL(url, location.href), r = await fetch(pathname + search);
    return { title: document.title, search, type: r.ok && r.headers.get("content-type") };
  });
  check(card.title.startsWith("Sam dares you") && card.search === "?shot=open.35.Sam" && card.type === "image/png", `one shot: a dare link has its own preview (${JSON.stringify(card)})`);
  await clickText(p, "Sam dares you"); await nextState(p);
  await p.evaluate(() => window.__dga.throw(Math.PI / 2, 0.4));
  check(await waitText(p, "Sam still leads").then(() => true, () => false), "one shot: a miss leaves the dare standing");
  await p.keyboard.press("Enter"); await nextState(p); await planAndThrow(p);
  check(await waitText(p, "You beat Sam").then(() => true, () => false), "one shot: a closer throw beats the dare");
  await p.evaluate(() => { navigator.share = async d => { window.__shared = d.text; }; });
  await clickText(p, "Dare a friend$");
  const sent = await p.waitForFunction(() => window.__shared, { timeout: 5000 }).then(h => h.jsonValue(), () => "");
  check(/on "Open air"[^]*\/\?shot=open\.\d+\./.test(sent), `one shot: Dare a friend shares a link (${sent.split("\n")[1]})`);
  await p.screenshot({ path: path.join(OUT, `${size.width}-oneshot-dare-won.png`) });
  await p.keyboard.press("Escape"); await waitText(p, "^30/60 ★"); await clickText(p, "‹ Back$");
  check(await p.evaluate(() => !document.body.innerText.includes("dares you") && !location.search), "one shot: a dare you won is gone");
  await p.screenshot({ path: path.join(OUT, `${size.width}-oneshot-list.png`) });
  // The shot of the day: announced at home, one tap from Practice, kept on top of the list.
  await p.evaluate(() => localStorage.removeItem("discgolf.dayshot.v1")); // it may be a shot thrown above
  await clickText(p, "‹ Back$");
  check(await waitText(p, "^Practice.*New shot of the day").then(() => true, () => false), "one shot: home says there's a new shot of the day");
  await p.screenshot({ path: path.join(OUT, `${size.width}-oneshot-day-home.png`) });
  await clickText(p, "^Practice"); await waitText(p, "^Shot of the day");
  await p.screenshot({ path: path.join(OUT, `${size.width}-oneshot-day-practice.png`) });
  await clickText(p, "^Shot of the day"); await nextState(p); await planAndThrow(p);
  check(await waitText(p, "Shot of the day: .+ · 1 try").then(() => true, () => false), "one shot: the shot of the day counts the try");
  await p.screenshot({ path: path.join(OUT, `${size.width}-oneshot-day.png`) });
  await p.keyboard.press("Escape");
  check(await waitText(p, "^Shot of the day.*· 1 try").then(() => true, () => false), "one shot: the list shows today's best");
  await p.screenshot({ path: path.join(OUT, `${size.width}-oneshot-day-list.png`) });
  await clickText(p, "‹ Back$"); await waitText(p, "^Hole Practice"); await clickText(p, "‹ Back$"); await waitText(p, "^Practice");
  check(!(await p.evaluate(() => document.body.innerText.includes("New shot of the day"))), "one shot: once tried, home stops saying it's new");
  return p;
};

// Weekly Tour Stop: the home card plays this week's course; its results show the
// weekly board (top 10 + time left); Leaderboards opens on it. Supabase is dead
// here, so the board is empty and nothing posts (Skip at the name prompt).
groups.weekly = async size => {
  const p = await open("/", size);
  const ok = await waitText(p, "^Weekly Tour Stop[A-Z]").then(() => clickText(p, "^Weekly Tour Stop[A-Z]"), () => false);
  const st = ok ? await nextState(p).catch(() => "timeout") : "menu";
  if (!check(st === "aim", `weekly card loads to the first tee${st === "aim" ? "" : ` (got ${st})`}`)) return p;
  await p.evaluate(() => window.__dga.finish(-1));
  check(await waitText(p, "^🏆 Weekly Tour Stop · .+Top 10 · \\d+[dhm]", 10_000).then(() => true, () => false), "results show the weekly board with time left");
  for (let i = 0; i < 10; i++) { // level-up picks, then the name prompt: Skip posts nothing
    const r = await p.evaluate(() => {
      if ([...document.querySelectorAll("button")].some(b => b.textContent.trim() === "Skip")) return "skip";
      const h = [...document.querySelectorAll("p,h2,h3")].find(e => /Pick a new disc/.test(e.textContent));
      let box = h; while (box && !box.querySelector("button")) box = box.parentElement;
      box?.querySelector("button").click();
      return box ? "level" : "none";
    });
    if (r === "skip") { await clickText(p, "^Skip$"); break; }
    if (r === "none") await new Promise(r => setTimeout(r, 150));
  }
  check(await waitText(p, "^Share$", 5000).then(() => true, () => false), "weekly results offer Share");
  await p.screenshot({ path: path.join(OUT, `${size.width}-weekly-results.png`) }).catch(() => {});
  // Tour Passport: an in-week Weekly Tour Stop finish is a gold stamp, one results line.
  const gold = await p.evaluate(() => [...document.querySelectorAll("button")].filter(b => /^🥇 Gold stamp: .+\(1\/\d+\)/.test(b.textContent.trim())).length);
  check(gold === 1, `results: one "🥇 Gold stamp" passport line (found ${gold})`);
  if (gold) {
    await clickText(p, "^🥇 Gold stamp");
    check(await waitText(p, "^1 of 21 stamps · \\d/63 ★ · 1 gold$", 5000).then(() => true, () => false), "Passport opens at 1 stamp, 1 gold");
  }
  await p.goto(`${BASE}/`); await p.waitForSelector('button[aria-label="Leaderboards"]', { timeout: 20_000 }).then(b => b.evaluate(e => e.click()), () => {});
  check(await waitText(p, "^This week · top 10 · \\d+[dhm]", 10_000).then(() => true, () => false), "Leaderboards opens on the weekly board with time left");
  check(p.errors.length === 0, `0 console errors${p.errors.length ? ": " + p.errors.slice(0, 3).join(" | ") : ""}`);
  return p;
};

// First-visit tutorial: a fresh signed-out visitor lands in a one-hole lesson
// that lights up the disc rack, angle, stance and wind, waits for a real drag
// throw (started away from the disc) and the hole-out, then goes home having
// recorded nothing. Returning, signed-in and Skip paths go straight home.
groups.tutorial = async size => {
  const p = await open("/", { ...size, firstVisit: true });
  const coach = (re, timeout = T) => p.waitForFunction(r => new RegExp(r).test(document.querySelector('[data-testid="tutorial"] h2')?.textContent ?? ""), { timeout, polling: 50 }, re).then(() => true, () => false);
  // The card takes focus just after its text shows; a key pressed before that is lost.
  const focused = () => p.waitForFunction(() => !!document.activeElement?.closest('[data-testid="tutorial"]'), { timeout: 5000, polling: 50 }).then(() => true, () => false);
  if (!check(await coach("^Welcome"), "fresh visitor lands in the lesson")) return p;
  check(await focused(), "the first card's button has focus");
  await p.keyboard.press("Enter");
  check(await coach("^Pick a disc"), "Enter on the focused card button moves on");
  check(await focused(), "the card's Next has focus");
  await p.keyboard.press("p");
  check(await waitDialog(p, "Paused", true).then(() => true, () => false), "P pauses even with the card focused");
  await p.keyboard.press("Escape");
  check(await waitDialog(p, "Paused", false).then(() => true, () => false) && await coach("^Pick a disc"), "Esc unpauses back to the same step");
  await p.evaluate(() => document.querySelector('[data-tut="disc"] button')?.click());
  check(await coach("^Choose your line"), "tapping a disc in the rack moves on to the angle");
  await clickText(p, "^Hyzer");
  check(await coach("^Shot type"), "tapping Hyzer moves on to stance");
  await clickText(p, "Forehand$");
  check(await coach("^Check the wind"), "tapping Forehand moves on to the wind");
  const ring = await p.waitForFunction(() => !!document.querySelector('[data-testid="tutorial"] .border-2'), { timeout: 5000, polling: 50 }).then(() => true, () => false);
  check(ring, "the wind arrow is ringed");
  await clickText(p, "^Next$");
  check(await coach("^Throw it"), "step: throw it");
  // A real drag, pressed well away from the disc: "drag from anywhere".
  await p.waitForFunction(() => window.__dga.lie()?.phase === "aim", { timeout: T, polling: 50 });
  const c = await p.evaluate(() => { const r = document.querySelector("canvas:not([data-attract])").getBoundingClientRect(); return { x: r.left + r.width * 0.3, y: r.top + r.height * 0.25, h: r.height }; });
  await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.mouse.move(c.x + 10, c.y + c.h * 0.3, { steps: 12 }); await p.mouse.up();
  check(await coach("^Finish the hole"), "a drag started away from the disc throws and moves on");
  let holed = false;
  for (let i = 0; i < 25 && !holed; i++) {
    const st = await nextState(p).catch(() => "timeout");
    if (st === "card") holed = true; else if (st === "aim") await planAndThrow(p); else break;
  }
  check(holed && await coach("^You're ready"), "holing out shows the lesson-complete card");
  await clickText(p, "^Start playing$");
  check(await waitText(p, "^Single Player$").then(() => true, () => false), "Start playing goes home");
  const keys = await p.evaluate(() => Object.keys(localStorage));
  const recorded = keys.filter(k => /hist|lifetime|best|daily|streak|coin|wallet|resume|ghost|ach/i.test(k));
  check(recorded.length === 0, `lesson records no rounds, bests, coins or Daily${recorded.length ? ": " + recorded.join(", ") : ""}`);
  await p.reload(); await waitText(p, "^Single Player$").catch(() => {});
  check(!(await p.$('[data-testid="tutorial"]')), "a returning visitor goes straight home");
  await clickText(p, "^New here\\? Watch How to Play$");
  await clickText(p, "^Try it yourself");
  check(await coach("^Welcome"), "How to Play › Try it yourself replays the lesson");
  await clickText(p, "^Skip tutorial$");
  check(await waitText(p, "^Single Player$").then(() => true, () => false), "Skip tutorial goes home");
  check(p.errors.length === 0, `0 console errors${p.errors.length ? ": " + p.errors.slice(0, 3).join(" | ") : ""}`);
  // Signed in (a stored Supabase session) on a fresh device: no lesson.
  const q = await open("/", { ...size, firstVisit: true, storage: { "sb-127-auth-token": "{}" } });
  await waitText(q, "^Single Player$").catch(() => {});
  await new Promise(r => setTimeout(r, 300));
  check(!(await q.$('[data-testid="tutorial"]')), "a signed-in player isn't shown the lesson");
  await q.ctx.close().catch(() => {});
  return p;
};

// Everyday comfort: a stray tap can be taken back, a saved round outlives the Daily, views
// reopen where they were left, and no menu cuts a name short or has a button under 44 px.
groups.comfort = async size => {
  const bag = ["thunderbird", "sidewinder", "destroyer", "leopard", "firebird"];
  const p = await open("/", { ...size, storage: {
    "discgolf.owned.v1": JSON.stringify(bag), "discgolf.bag.v1": JSON.stringify(bag), "discgolf.bagseen.v1": JSON.stringify(bag), "discgolf.coins.v1": "5000",
    "discgolf.profile.v1": JSON.stringify({ name: "Maximiliano Long", avatar: "🥏" }),
    "discgolf.resume.v1": JSON.stringify({ v: 1, mode: "course", seed: 5, scores: Array(13).fill(3) }),
  } });
  const read = k => p.evaluate(k => JSON.parse(localStorage.getItem(k) || "null"), k);
  const press = label => p.waitForSelector(`button[aria-label^="${label}"]`, { timeout: 10_000 }).then(b => b.evaluate(e => e.click()));
  const tap = async t => { await waitText(p, t); await clickText(p, t); };
  const close = () => p.evaluate(() => [...document.querySelectorAll('[aria-label="Close"]')].at(-1).click());
  const undoText = () => p.waitForFunction(() => document.querySelector("[data-testid=undo] span")?.textContent, { timeout: 3000, polling: 50 }).then(h => h.jsonValue(), () => null);
  const audit = async name => {
    const a = await p.evaluate(() => ({
      cut: [...document.querySelectorAll("*")].filter(e => { const s = getComputedStyle(e); return (s.textOverflow === "ellipsis" && e.scrollWidth > e.clientWidth) || (s.webkitLineClamp !== "none" && e.scrollHeight > e.clientHeight + 1); }).map(e => e.textContent.trim()),
      low: [...document.querySelectorAll(".absolute.inset-0 button, .fixed.inset-0 button")].filter(b => b.offsetHeight && b.offsetHeight < 44).map(b => b.textContent.trim().slice(0, 30)),
      sw: document.documentElement.scrollWidth,
    }));
    check(!a.cut.length && !a.low.length && a.sw <= size.width, `${name}: no name cut short, buttons 44 px${a.cut.length ? `, cut: ${a.cut.slice(0, 3).join(" | ")}` : ""}${a.low.length ? `, low: ${a.low.slice(0, 4).join(" | ")}` : ""}`);
  };
  await waitText(p, "Continue round");
  await audit("Home");
  // The bag: Undo puts the disc back in its own slot.
  await press("Bag"); await waitText(p, "^Your Bag"); await press("Remove Sidewinder");
  check(await undoText() === "Sidewinder is out of your bag" && (await read("discgolf.bag.v1")).length === 4, "taking a disc out of the bag offers Undo");
  await audit("Bag"); await clickText(p, "^Undo$");
  check((await read("discgolf.bag.v1")).join() === bag.join(), "Undo puts it back in the same slot");
  // Drag the second disc's number past the fourth row, then back above the first; a click alone moves nothing.
  const dragDisc = async (from, to, shot) => {
    const at = await p.$$eval("[data-testid=bag-handle]", (hs, i) => { const r = hs[i].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; }, from);
    const y = await p.$$eval("[data-testid=bag-handle]", (hs, i) => { const r = hs[i].getBoundingClientRect(); return r.y + r.height / 2; }, to);
    const via = size.width < 600 ? { down: () => p.touchscreen.touchStart(at.x, at.y), move: y => p.touchscreen.touchMove(at.x, y), up: () => p.touchscreen.touchEnd() }
      : { down: async () => { await p.mouse.move(at.x, at.y); await p.mouse.down(); }, move: y => p.mouse.move(at.x, y), up: () => p.mouse.up() };
    await via.down();
    for (let k = 1; k <= 8; k++) await via.move(at.y + (y - at.y) * k / 8);
    if (shot) await p.screenshot({ path: path.join(OUT, `${size.width}-bag-drag.png`) });
    await via.up();
    return at;
  };
  const grip = await dragDisc(1, 3, true);
  check((await read("discgolf.bag.v1")).join() === "thunderbird,destroyer,leopard,sidewinder,firebird", "dragging a disc's number moves it down the bag");
  check(grip.w >= 40 && grip.h >= 44, `the drag handle is big enough for a thumb (${Math.round(grip.w)}x${Math.round(grip.h)})`);
  await dragDisc(3, 0);
  check((await read("discgolf.bag.v1")).join() === "sidewinder,thunderbird,destroyer,leopard,firebird", "and up the bag");
  await dragDisc(2, 2);
  await press("Move Sidewinder down");
  check((await read("discgolf.bag.v1")).join() === bag.join(), "a tap on the number moves nothing, and the arrows still work");
  // A flick: the finger is up before the last move has rendered. The disc goes where it was let go.
  const grab = async i => { const at = await p.$$eval("[data-testid=bag-handle]", (hs, i) => { const r = hs[i].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, i); await p.mouse.move(at.x, at.y); await p.mouse.down(); };
  await grab(0);
  await p.$$eval("[data-testid=bag-handle]", hs => {
    hs[4].dispatchEvent(new PointerEvent("pointerup", { bubbles: true, isPrimary: false, pointerId: 9 })); // a second finger moves nothing
    const r = hs[2].getBoundingClientRect(), o = { bubbles: true, isPrimary: true, pointerId: 1, clientX: r.x, clientY: r.y + r.height / 2 };
    for (const type of ["pointermove", "pointerup"]) hs[0].dispatchEvent(new PointerEvent(type, o));
  });
  await p.mouse.up();
  check((await read("discgolf.bag.v1")).join() === "sidewinder,destroyer,thunderbird,leopard,firebird", "a quick flick drops the disc where it was let go");
  await dragDisc(2, 0);
  // The held disc leaves the bag mid-drag (a cloud merge can do that; × here): its handle never gets the release.
  await grab(1);
  await p.mouse.move(0, 0);
  const shifted = () => p.$$eval("[data-testid=bag-handle]", hs => hs.filter(h => h.closest("[style*=translate]")).length);
  const before = await shifted();
  await press("Remove Sidewinder"); await undoText();
  check(before > 0 && await shifted() === 0, "a disc that leaves the bag mid-drag ends the drag");
  await p.mouse.up(); await clickText(p, "^Undo$");
  check((await read("discgolf.bag.v1")).join() === bag.join(), "and nothing else moved");
  await close();
  // The shop: coins need two taps, and the open tab is remembered.
  await press("Shop"); await waitText(p, "^Shop$"); await tap("Trails$");
  const coins = await read("discgolf.coins.v1");
  await p.evaluate(() => document.querySelector('.z-30 button[aria-label^="Buy "]:not([disabled])').click());
  const armed = await waitText(p, "^Buy\\?", 3000).then(() => true, () => false);
  check(armed && await read("discgolf.coins.v1") === coins, "one tap on a price asks \"Buy?\" and spends nothing");
  await clickText(p, "^Buy\\?");
  check(await p.waitForFunction(c => Number(localStorage.getItem("discgolf.coins.v1")) < c, { timeout: 3000 }, coins).then(() => true, () => false), "the second tap buys");
  await audit("Shop"); await close(); await press("Shop"); await waitText(p, "^Shop$");
  check(await p.evaluate(() => [...document.querySelectorAll('[aria-pressed="true"]')].some(b => /Trails/.test(b.textContent))), "the Shop reopens on the tab you left");
  await close();
  // The Daily doesn't cost you the saved round, and leaving a round can be taken back.
  await tap("Play today's Daily"); await nextState(p); await planAndThrow(p); await nextState(p);
  const mid = await lie(p);
  await p.keyboard.press("p"); await tap("^Exit to home$");
  check(await undoText() === "Left the round", "leaving a round offers Undo");
  await clickText(p, "^Undo$"); await nextState(p);
  const back = await lie(p);
  check(back.hole === mid.hole && back.disc.x === mid.disc.x && back.disc.y === mid.disc.y, "Undo is back at the same lie");
  await p.evaluate(() => window.__dga.finish(1)); await p.goto(`${BASE}/`);
  check(await waitText(p, "Continue round .* hole 14$").then(() => true, () => false), "a finished Daily leaves the saved round alone");
  await press("Clear the saved round");
  const cleared = await undoText() === "Saved round cleared" && await read("discgolf.resume.v1") === null;
  await clickText(p, "^Undo$");
  check(cleared && (await read("discgolf.resume.v1"))?.scores.length === 13, "the saved round can be cleared, with Undo");
  await tap("Continue round"); await nextState(p);
  await p.keyboard.press("p"); await tap("^Restart round$");
  const again = (await undoText()) === "Round restarted" && (await lie(p)).hole === 0;
  await clickText(p, "^Undo$");
  check(again && (await lie(p)).hole === 13, "Restart round offers Undo, back to hole 14");
  await p.goto(`${BASE}/`);
  // A tournament is dropped the moment you leave it: Undo brings it back.
  await tap("^Single Player$"); await tap("^Tournaments"); await waitText(p, "^Play$"); await audit("Tournaments"); await clickText(p, "^Play$"); await nextState(p);
  await planAndThrow(p); await nextState(p);
  await p.keyboard.press("p"); await tap("^Exit to home$");
  const left = await undoText() === "Left the round" && await read("discgolf.tournament.v1") === null;
  await clickText(p, "^Undo$"); await nextState(p);
  check(left && !!(await read("discgolf.tournament.v1")), "Undo brings a tournament round back");
  // Its board: tied players share a place, and everyone has a score to par.
  for (let more = true; more;) {
    await p.evaluate(() => window.__dga.finish(0)); await waitText(p, "Standings$|Play round [23]");
    more = await clickText(p, "Play round [23]");
    if (more) await nextState(p);
  }
  await tap("Standings$"); await p.waitForSelector("tbody tr");
  const rows = await p.$$eval("tbody tr", rs => rs.map(r => [...r.cells].map(c => c.textContent)));
  const wide = await p.$eval("table", t => t.scrollWidth - t.parentElement.clientWidth);
  await p.screenshot({ path: path.join(OUT, `${size.width}-tournament-board.png`) });
  const inIt = rows.filter(r => r[0] !== "—"); // the rest missed the cut
  const places = inIt.map(r => { const same = inIt.filter(o => o.at(-2) === r.at(-2)); return (same.length > 1 ? "T" : "") + (inIt.indexOf(same[0]) + 1) === r[0]; });
  check(rows.length === 36 && places.every(Boolean) && rows.every(r => /^(E|[+-]\d+)$/.test(r.at(-1))) && rows.some(r => r[1].startsWith("You") && r.at(-1) === "E") && wide <= 0,
    `tournament board shares places between ties, with scores to par (${rows[0].join(" ")})`);
  await p.goto(`${BASE}/`);
  // Careers: a deleted one comes back.
  await tap("^Single Player$"); await tap("^Career$"); await tap("Empty slot");
  await p.waitForSelector('input[aria-label="Your name"]'); await p.type('input[aria-label="Your name"]', "Keeper"); await clickText(p, "^Begin career$");
  await tap("^Bag$"); await audit("Career bag"); await tap("^Sponsors$"); await audit("Career sponsors"); await tap("^Events$"); await audit("Career events"); await close();
  await press("Delete Keeper"); await tap("^Yes$");
  const gone = await undoText() === "Deleted Keeper" && (await read("discgolf.careers.v1")).every(c => !c);
  await audit("Career slots"); await clickText(p, "^Undo$");
  check(gone && (await read("discgolf.careers.v1")).some(c => c?.name === "Keeper") && Object.values(await read("discgolf.careersgone.v1")).join() === "2", "a deleted career has Undo, and other devices hear of both");
  await close();
  // Views that remember themselves, and the rest of the menus.
  await tap("^Courses$"); await tap("Tour Venues$"); await audit("Courses"); await close(); await tap("^Courses$");
  check(await p.evaluate(() => [...document.querySelectorAll('[aria-pressed="true"]')].some(b => /Tour Venues/.test(b.textContent))), "Courses reopens on the tab you left");
  await close(); await tap("^‹ Back$");
  await tap("^Practice"); await tap("^Hole Practice$");
  await press("Practice course"); await audit("Practice courses"); await p.evaluate(() => [...document.querySelectorAll("[role=option]")].find(o => /Olympus/.test(o.textContent)).click());
  await tap("^15$"); await tap("^4par"); await nextState(p); await p.evaluate(() => window.__dga.finish());
  await tap("^Hole 5 ›$"); await nextState(p);
  check(await p.evaluate(() => window.__dga.screen()) === "playing", "after a practice hole, one tap plays the next");
  await p.goto(`${BASE}/`); await tap("^Practice"); await tap("^Hole Practice$");
  check(await p.evaluate(() => /Olympus/.test(document.querySelector('[aria-label^="Practice course"]').textContent) && document.querySelector('[aria-label="15 mph"]').getAttribute("aria-pressed") === "true"), "Hole Practice remembers the course and wind");
  // The course list opens at the current course, walks with the arrow keys, and Esc closes only the list.
  const option = () => p.evaluate(() => { const o = document.activeElement, l = o.closest("[role=listbox]")?.getBoundingClientRect(), r = o.getBoundingClientRect(); return l ? { name: o.textContent, seen: r.top >= l.top && r.bottom <= l.bottom } : o.getAttribute("aria-label"); });
  await press("Practice course"); const opened = await option();
  await p.keyboard.press("ArrowDown"); const below = await option(); await p.keyboard.press("ArrowUp"); const upAgain = await option();
  await p.keyboard.press("Escape"); const after = await option();
  check(/Olympus/.test(opened.name) && opened.seen && below.seen && below.name !== opened.name && upAgain.name === opened.name && /^Practice course: Olympus/.test(after), `the course list opens at ${opened.name}, arrows walk it, Esc gives focus back`);
  await tap("^‹ Back$"); await tap("^‹ Back$");
  await tap("^2026 Pro Tour"); await p.waitForSelector("[data-stop='6']"); await audit("Pro Tour"); await p.$eval("[data-stop='6']", b => b.click()); await waitText(p, "^Play 18$"); await audit("Pro Tour course");
  // An invite link: no real server here, so the lobby opens and offers its own link.
  await p.goto(`${BASE}/?join=K7QX`); await waitText(p, "join game K7QX"); await audit("Invite link");
  await clickText(p, "join game K7QX"); await waitText(p, "Send an invite link"); await audit("Lobby");
  await p.evaluate(() => { Object.defineProperty(navigator, "share", { value: (d) => { window.__shared = d.url; return Promise.resolve(); }, configurable: true }); });
  await clickText(p, "Send an invite link");
  check(await p.evaluate(() => window.__shared === `${location.origin}/?join=K7QX` && location.search === ""), "an invite link opens that lobby, which shares the same link");
  await press("Leave lobby");
  // A challenge link: dismissed, back again, played; then the name prompt, results and replay.
  await p.goto(`${BASE}${CHALLENGE}`); await waitText(p, "challenged you"); await press("Dismiss the challenge");
  const off = await undoText() === "Challenge dismissed" && !(await clickText(p, "challenged you"));
  await clickText(p, "^Undo$");
  check(off && await waitText(p, "challenged you", 3000).then(() => true, () => false), "a challenge can be dismissed, with Undo");
  await clickText(p, "challenged you"); await nextState(p); await p.evaluate(() => window.__dga.finish(-1));
  for (let i = 0; i < 10; i++) { // level-up picks come first
    const r = await p.waitForFunction(() => {
      if ([...document.querySelectorAll("button")].some(b => b.textContent.trim() === "Skip")) return "skip";
      const b = document.querySelector('[aria-label*="pick a new disc"] button'); b?.click(); return b ? "level" : null;
    }, { timeout: 10_000, polling: 150 }).then(h => h.jsonValue(), () => "none");
    if (r !== "level") break;
  }
  await audit("Name prompt"); await clickText(p, "^Skip$"); await p.evaluate(() => document.querySelector("details summary")?.click());
  await waitText(p, "Not posted"); await audit("Results");
  await p.screenshot({ path: path.join(OUT, `${size.width}-comfort-results.png`), fullPage: false });
  await clickText(p, "Watch replay$"); await waitText(p, "^Skip hole"); await audit("Replay");
  await close().catch(() => {});
  check(p.errors.length === 0, `0 console errors${p.errors.length ? ": " + p.errors.slice(0, 3).join(" | ") : ""}`);
  return p;
};

// ── Challenge Friends: a second round in the same lobby ─────────────────
groups.online = async size => {
  const p = await open("/", size);
  // A stand-in for Supabase Realtime: accepts the join, says what the test tells it to.
  await p.evaluateOnNewDocument(() => {
    const Real = window.WebSocket; // next dev needs its own socket
    window.WebSocket = class {
      static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
      readyState = 0; bufferedAmount = 0;
      constructor(url, protocols) { if (!String(url).includes("/realtime/")) return new Real(url, protocols); setTimeout(() => { this.readyState = 1; this.onopen?.({}); }, 0); }
      close() { this.readyState = 3; this.onclose?.({ code: 1000 }); }
      send(raw) {
        if (typeof raw !== "string") { (window.__sent ??= []).push(new TextDecoder().decode(raw)); return; } // broadcasts go out as bytes
        const m = JSON.parse(raw), [join, ref, topic, event] = Array.isArray(m) ? m : [m.join_ref, m.ref, m.topic, m.event];
        const say = (event, payload, ref = null) => this.onmessage?.({ data: JSON.stringify(Array.isArray(m) ? [join, ref, topic, event, payload] : { topic, event, payload, ref, join_ref: join }) });
        if (event === "phx_join") window.__peer = say;
        setTimeout(() => say("phx_reply", { status: "ok", response: { postgres_changes: [] } }, ref), 0);
      }
    };
  });
  const start = (seed, at) => p.evaluate((seed, at) => window.__peer("broadcast", { type: "broadcast", event: "start", payload: { seed, mode: "tour", at } }), seed, at);
  const roster = who => p.evaluate(who => window.__peer("presence_state", Object.fromEntries(who.map(n => [n, { metas: [{ phx_ref: n, id: n, name: n, host: n === "Hosty" }] }]))), who);
  const tap = async t => { await waitText(p, t); await clickText(p, t); };
  const backToLobby = async () => { await nextState(p); await p.evaluate(() => window.__dga.finish()); await tap("Back to lobby$"); };
  const playing = () => p.waitForFunction(() => window.__dga.screen() === "playing", { timeout: 5000 }).then(() => true, () => false);

  await p.goto(`${BASE}/`); await tap("^Online"); await tap("^Challenge Friends$"); await tap("^Create Game$");
  await waitText(p, "^Start round$"); await p.click('[aria-label^="Choose course"]');
  const venue = await p.evaluate(() => { const o = [...document.querySelectorAll("[role=option]")].at(-1); o.click(); return o.textContent.trim(); });
  await tap("^Start round$");
  await nextState(p); await roster(["Hosty", "Sam"]);
  const card = thru => p.evaluate(thru => window.__peer("broadcast", { type: "broadcast", event: "score", payload: { id: "Sam", name: "Sam", scores: Array(thru).fill(3) } }), thru);
  const lobbyText = () => p.evaluate(() => document.body.innerText);
  await p.evaluate(() => window.__peer("broadcast", { type: "broadcast", event: "score", payload: { id: "Hosty", name: "Hosty", scores: Array(18).fill(3) } }));
  await card(4); await nextState(p); await p.evaluate(() => window.__dga.finish()); await waitText(p, "Match complete!");
  const mid = await lobbyText(); await p.screenshot({ path: path.join(OUT, `${size.width}-online-results.png`) });
  await card(18); await p.waitForFunction(() => !/still playing/.test(document.body.innerText), { timeout: 5000 }).catch(() => {});
  const end = await lobbyText();
  await card(4); await roster(["Hosty"]); await p.waitForFunction(() => /· left/.test(document.body.innerText), { timeout: 5000 }).catch(() => {});
  const gone = await lobbyText();
  check(/Sam · still playing/.test(mid) && !/🏆 (Hosty|Sam)/.test(mid) && /🏆 (Hosty|Sam)/.test(end) && /Sam · left/.test(gone) && /🏆 Hosty/.test(gone), "results: a friend still on the course isn't shown as gone, and nobody has won yet");
  check(/thru 4\s+[−-]\d\s+12/.test(mid), "results: a friend's score is against par for the holes they played");
  await roster(["Hosty", "Sam"]); await tap("Back to lobby$");
  const slow = await waitText(p, "Starting now ends their round", 5000).then(lobbyText, () => "");
  await p.screenshot({ path: path.join(OUT, `${size.width}-online-lobby.png`) });
  await card(18);
  const allIn = await p.waitForFunction(() => !/still playing/.test(document.body.innerText), { timeout: 5000 }).then(() => true, () => false);
  check(/On hole 5/.test(slow) && !/On hole [^5]/.test(slow) && allIn, "the lobby says who is still on the last round, until they finish");
  const hello = async back => {
    await p.evaluate(back => { window.__sent = []; window.__peer("broadcast", { type: "broadcast", event: "hello", payload: { id: "New", back } }); }, back);
    await roster(["Hosty", "Sam", "New"]); await p.waitForFunction(() => /^New$/m.test(document.body.innerText), { timeout: 5000 });
    return p.evaluate(() => ({ sent: window.__sent, text: document.body.innerText }));
  };
  const between = await hello();
  check(!between.sent.some(m => m.includes("start")) && !/On hole|Starting now ends/.test(between.text), "a friend who joins between rounds waits in the lobby for the next one");
  const round = await p.evaluate(() => JSON.parse(localStorage.getItem("discgolf.lobby.v1")).card.start);
  const older = await hello({ ...round, at: round.at - 60000 });
  check(!older.sent.some(m => m.includes("start")), "a friend back with an older round's card waits too: they missed this one");
  const back1 = await hello(round);
  check(/start/.test(back1.sent[0]), "a friend whose phone reloaded gets the round back, even when everyone else is done");
  await p.click('[aria-label^="Choose course"]'); await p.evaluate(() => [...document.querySelectorAll("[role=option]")].at(-1).click());
  check(await p.evaluate(() => JSON.parse(localStorage.getItem("discgolf.lobby.v1")).card != null), "picking the next course keeps the host's card of the last round");
  await card(4); const during = await hello();
  check(/start/.test(during.sent[0]), "a friend who joins while someone plays on is let into the round");
  await tap("^Start round$");
  check(await playing(), `the host can start a second round on the same course (${venue})`);

  await p.evaluate(() => { localStorage.clear(); localStorage.setItem("dga.tutorialSeen", "1"); });
  await p.goto(`${BASE}/?join=K7QX`); await tap("join game K7QX"); await p.waitForFunction(() => window.__peer);
  const seed = 777;
  await roster(["Hosty", "Sam"]); await start(seed, 1000); await backToLobby();
  await waitText(p, "^Waiting for the host to start");
  await start(seed, 1000);
  check(await p.evaluate(() => window.__dga.screen()) === "title", "a start sent again for a round you finished doesn't replay it");
  await start(seed, 2000);
  check(await playing(), "a friend is pulled into the second round on the same course");
  await roster(["Sam"]); await backToLobby();
  check(await waitText(p, "^The host left the lobby", 5000).then(() => true, () => false), "after a round, the lobby says when the host has left");

  // The last lobby is still remembered: a new invite wins over it, the same one goes straight back in.
  await p.goto(`${BASE}/?join=ABCD`);
  await waitText(p, "join game ABCD");
  check(await p.waitForFunction(() => /Join code/i.test(document.body.innerText), { timeout: 2000 }).then(() => false, () => true), "an invite to a new game isn't covered by the last lobby");
  // Back after a reload: the running round's start gets here before the idle preload has the Pro Tour holes.
  await p.evaluateOnNewDocument(() => { window.requestIdleCallback = () => 0; });
  await p.goto(`${BASE}/?join=K7QX`); await p.waitForFunction(() => window.__peer && /Join code/i.test(document.body.innerText));
  check(!await p.evaluate(() => /join game/.test(document.body.innerText)), "an invite to the lobby you are back in is gone");
  await roster(["Hosty", "Sam"]); await start(0x2026c001, 3000);
  check(await playing(), "a Pro Tour round starts even when its holes haven't loaded yet");
  // A reload in the middle of the round: on from the next hole, with the card.
  for (let i = 0; i < 40 && await nextState(p) === "aim"; i++) { const from = (await lie(p)).disc; await planAndThrow(p); await discMoved(p, from); }
  const kept = () => p.evaluate(() => JSON.parse(localStorage.getItem("discgolf.lobby.v1")).card?.scores ?? []);
  const back = async () => { await p.goto(`${BASE}/`); await p.waitForFunction(() => window.__peer && /Join code/i.test(document.body.innerText)); await roster(["Hosty", "Sam"]); await start(0x2026c001, 3000); };
  const before = await kept(); await back(); await playing();
  check(await p.evaluate(() => (window.__sent ?? []).some(m => /hello.*"back":\{[^}]*"at":3000/s.test(m))), "after a reload it asks for the round it was in");
  check(before.length === 1 && before[0] > 0 && (await lie(p)).hole === 1 && await p.evaluate(() => (window.__sent ?? []).some(m => m.includes("score"))), "a reload in an online round goes on at the next hole, and the others get the card again");
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem("discgolf.lobby.v1")); s.card.scores = Array(18).fill(3); localStorage.setItem("discgolf.lobby.v1", JSON.stringify(s)); });
  await back(); await waitText(p, "On hole 1", 5000).catch(() => {});
  check(await p.evaluate(() => window.__dga.screen() === "title" && /On hole 1/.test(document.body.innerText)), "a reload after your last hole waits in the lobby while the others finish");
  check(p.errors.length === 0, `0 console errors${p.errors.length ? ": " + p.errors.slice(0, 3).join(" | ") : ""}`);
  return p;
};

// Signed in, a cloud merge lands while a career slot is open and puts another device's career
// there (or removes the open one): the next save must not land on the career that took the slot.
groups.careermerge = async size => {
  const p = await open("/", { ...size, storage: { "sb-127-auth-token": JSON.stringify({
    access_token: "verify", refresh_token: "verify", token_type: "bearer", expires_in: 1e6, expires_at: 4e9, user: { id: "verify" } }) } });
  const tap = async t => { await waitText(p, t); await clickText(p, t); };
  const careers = () => p.evaluate(() => JSON.parse(localStorage.getItem("discgolf.careers.v1") || "[]"));
  const begin = async () => { await p.waitForSelector('input[aria-label="Your name"]'); await p.type('input[aria-label="Your name"]', "Mine"); };
  // The dead address starts answering: the row holds `slots` and `gone`, and hiding the page saves (so merges).
  const merge = async (slots, gone) => {
    await p.evaluate((slots, gone) => {
      const real = window.fetch, json = b => Promise.resolve(new Response(JSON.stringify(b), { headers: { "content-type": "application/json" } }));
      const data = { best: null, winthropBest: null, holeBest: [], achievements: [], history: [], settings: null, career: slots[0], careers: slots, careersGone: gone,
        coins: 0, daily: null, owned: [], profile: null, ranked: null, bag: [], bagSeen: [], levelRewarded: null };
      window.fetch = (u, o) => {
        const url = String(u?.url ?? u);
        if (!url.includes("127.0.0.1:9/")) return real(u, o);
        if (url.includes("/auth/")) return json({ id: "verify" });
        if (o?.method === "POST") { window.__merged = true; return Promise.resolve(new Response(null, { status: 201 })); }
        return json(new Headers(o?.headers).get("accept")?.includes("pgrst.object") ? { data } : [{ data }]);
      };
    }, slots, gone);
    await p.waitForFunction(() => window.__merged || (window.dispatchEvent(new Event("pagehide")), false), { timeout: 10_000, polling: 300 });
  };
  const picker = () => waitText(p, "Empty slot", 3000).then(() => true, () => false);
  let theirs = null;
  for (const at of ["hub", "round", "form"]) {
    await p.evaluate(() => { localStorage.removeItem("discgolf.careers.v1"); localStorage.removeItem("discgolf.careersgone.v1"); });
    await p.goto(`${BASE}/`);
    await tap("^Single Player$"); await tap("^Career$"); await tap("Empty slot"); await begin();
    if (at !== "form") {
      await clickText(p, "^Begin career$"); await waitText(p, "^Events$");
      const slots = await careers(), mine = slots.find(Boolean);
      theirs = { ...mine, name: "Theirs", seed: mine.seed + 1 };
      if (at === "round") { await tap("^Events$"); await tap("^Play$"); await nextState(p); }
      await merge(slots.map(c => c && theirs), { [mine.seed]: 1 });
      if (at === "round") await p.evaluate(() => window.__dga.finish()); else await clickText(p, "^Advance to next season");
    } else {
      await merge([null, null, theirs], {}); // clickText opened the last empty slot
      await clickText(p, "^Begin career$");
    }
    const shown = await picker(), names = (await careers()).filter(Boolean).map(c => `${c.name} S${c.season}`).join();
    check(shown && names === `Theirs S${theirs.season}`, `a merge that takes the open career slot (${at}) goes back to the slots and keeps the career there (${shown ? "slots" : "still open"}, ${names})`);
  }
  check(p.errors.length === 0, `0 console errors${p.errors.length ? ": " + p.errors.slice(0, 3).join(" | ") : ""}`);
  return p;
};

// ── main ────────────────────────────────────────────────────────────────
const argv = process.argv.slice(2);
const full = argv.includes("--full");
const unknown = argv.filter(a => a !== "--full" && !groups[a] && a !== "offline-safe");
if (unknown.length) { console.error(`Unknown group(s): ${unknown.join(", ")}. Groups: ${Object.keys(groups).join(", ")}, offline-safe`); process.exit(64); }
const picked = argv.filter(a => groups[a]);
const run = picked.length ? picked : Object.keys(groups);
const t0 = Date.now();
let interrupted = false;
const halt = () => new Promise(() => {}); // after Ctrl-C, bail() alone writes the log and exits
const jobs = SIZES.flatMap(size => run.map(g => ({ size, g, lines: [], fails: 0 }))); // each group's lines, buffered until the end
const PAGES = 6; // groups played at once; each has its own page and storage
const bail = async sig => {
  if (interrupted) return;
  interrupted = true;
  for (const j of jobs) j.lines.splice(0).forEach(s => log(s)); // keep what got played
  log(`\n${sig}: stopping the dev server and Chrome`);
  stopServer();
  await closeBrowser();
  log(`${sig}: stopped (partial run). Screenshots + log: ${OUT}`);
  closeLog();
  process.exit(130);
};
process.on("SIGINT", () => bail("SIGINT"));
process.on("SIGTERM", () => bail("SIGTERM"));

async function play({ size, g }) {
  log(`\n[${size.width}] ${g}`);
  const tg = Date.now();
  let p = null;
  try { p = await groups[g](size); } catch (e) { check(false, `${g} threw: ${String(e.message || e).split("\n")[0]}`); }
  if (p) {
    const file = `${size.width}-${g}${laneFails() ? "-FAIL" : ""}.png`;
    await p.screenshot({ path: path.join(OUT, file) }).catch(() => {});
    await p.ctx.close().catch(() => {});
  }
  log(`  (${((Date.now() - tg) / 1000).toFixed(0)} s)`);
}

try {
  if (full) {
    log("[full] static checks");
    step("tsc", "npx", ["tsc", "--noEmit"]);
    step("eslint", "npx", ["eslint"]);
    step("vitest", "npx", ["vitest", "run"]);
    step("build", "npx", ["next", "build", "--webpack"]);
  }
  log(`\n[server] next dev on :4990`);
  const ts = Date.now();
  await startServer();
  log(`  up in ${((Date.now() - ts) / 1000).toFixed(0)} s`);
  await launch();
  const todo = [...jobs];
  await Promise.all(Array.from({ length: PAGES }, async () => {
    for (let job; (job = todo.shift());) await lane.run(job, play, job);
  }));
  if (interrupted) await halt();
  for (const j of jobs) j.lines.forEach(s => log(s));
  if (!picked.length || argv.includes("offline-safe")) {
    log("\n[all] offline-safe");
    log("  (browser requests only; the Next server and build may still GET Google Fonts)");
    log(`  blocked hosts: ${aborted.size ? [...aborted].map(([h, n]) => `${h} x${n}`).join(", ") : "none"}`);
    check(supabaseWrites.length === 0, `no POST/PATCH aimed at Supabase${supabaseWrites.length ? ": " + supabaseWrites.slice(0, 3).join(" | ") : ""}`);
    const st = await fetch(`${BASE}/api/stats`).then(r => r.status).catch(() => 0);
    check(st === 401, `/api/stats without a token is 401 (got ${st})`);
  }
} catch (e) {
  if (interrupted) await halt();
  check(false, `verify crashed: ${String(e.message || e).split("\n")[0]}`);
} finally {
  if (interrupted) await halt();
  await closeBrowser();
  stopServer();
}
if (!interrupted) process.exit(Math.min(summary((Date.now() - t0) / 1000), 125));
