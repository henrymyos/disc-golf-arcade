"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import {
  submitArcadeScore, getArcadeLeaderboard, submitMiniScore, getMiniLeaderboard, submitWeeklyScore, getWeeklyLeaderboard,
} from "@/actions/arcade";
import {
  BEST_KEY, WBEST_KEY, OBEST_KEY, HOLEBEST_KEY, COURSEHOLEBEST_KEY, courseHoleBestKey, readCourseHoleBest, SETTINGS_KEY, ACH_KEY, HIST_KEY, CAREER_KEY, CAREERS_KEY, CAREER_SLOTS, countCareerGone, dropOldClaims, COINS_KEY, DAILY_KEY, OWNED_KEY, PROFILE_KEY, RANKED_KEY, BAG_KEY, BAGSEEN_KEY, LEVELREWARD_KEY, DAILYSTARS_KEY, DAILYBEST_KEY, COINSEARNED_KEY, COINSSPENT_KEY, LIFETIME_KEY, MASTERY_KEY, touchPrefs, touchAutoBag, writeSettings, readMastery, readLifetime, nextLifetime, readLocalProgress, applyProgress, mergeProgress, clearLocalProgress, trimDailyStars, trimDailyBests, TOURBEST_KEY, GOLDSTAMPS_KEY, STREAK_KEY, SHOTSTARS_KEY, DAYSHOT_KEY, readDayShot, readShotStars, readTourBests, readGoldStamps, type HistoryRow,
} from "@/lib/progress";
import {
  dayNumber, coinsForRound, modeCoinMult, fmtCoins, dailyStarCoins, type DailyReward,
} from "@/lib/discgolf/wallet";
import {
  DEFAULT_AVATAR, avatarOwnKey, playerXp, levelFromXp, type PlayerProfile,
} from "@/lib/discgolf/profile";
import { DEFAULT_TRAIL, trailByKey } from "@/lib/discgolf/trails";
import { contrastRatio, discOutline } from "@/lib/discgolf/contrast";
import {
  DISC_SKINS, BASKET_SKINS, AIM_STYLES, GROUND_THEMES, CELEBRATIONS, DEFAULT_DISC_SKIN, DEFAULT_BASKET_SKIN, DEFAULT_AIM_STYLE, DEFAULT_GROUND_THEME, DEFAULT_CELEBRATION, COSMETIC_PREFIX, cosmeticOwnKey, cosmeticByKey, GOLD_FINISH,
} from "@/lib/discgolf/cosmetics";
import { applyMastery, roundMastery, masteryAchievements, countsForMastery, MASTERY_TIERS, GOLD_TIER, type DiscMastery, type MasteryGain } from "@/lib/discgolf/mastery";
import {
  applyRankedRound, applyPlacementRound, rolloverSeason, tierFromRP, rankedFieldMean, RANKED_FIELD, PLACEMENT_MIN_RATING, PLACEMENT_MAX_RATING, RANKED_BOARD_KEY, encodeToParScore, TIERS, type RankedState, type RankedResult, type PlacementResult, type SeasonRecord,
} from "@/lib/discgolf/ranked";
import { centralDayRange, centralWeekFromDay, centralMonth, centralMonthLabel, dailyCounts } from "@/lib/discgolf/time";
import {
  isLegacyHost, transferUrl, readTransferToken, clearTransferToken, CANONICAL_HOST,
} from "@/lib/discgolf/transfer";
import {
  dailyChallenges, weeklyChallenges, roundsThisDay, roundsThisWeek, challengeDone, dailyClaimKey, eventClaimKey, missedClaims, countPutterBirdies, type EventRound,
} from "@/lib/discgolf/events";
import {
  W, H, DISC_R, CATCH_R, MAX_DRAG, CANCEL_R, CANCEL_POWER, HOLES, leaderboardCourse, TOURN_KEY, TOURNAMENTS, tournDef, tournRoundPlayHoles, tournPlace, tournFieldRound, tournLiveStandings, ACHIEVEMENTS, earnedAchievements, achievementReward, scoreLabel, STRAIGHT_SPEED_MUL, releaseSpeedMul, ADV_DISCS, levelUpChoices, validDiscIndex, DEFAULT_DISC_INDEX, BAG_MAX, discByKey, discIndexByKey, unlockedDiscKeys, reconcileBag, tourVenue, isProTourSeed, proTourCourseBySeed, loadProTour, needsProTour, aimAt, camXFor, buildTournGhosts, buildRacerGhosts, ghostPosAt, AudioEngine, dailySeed, dailyStarThresholds, dailyStarsEarned, buildRound, withWindMph, elevAt, vibrate, pxToFeet, distBetween, autoDiscIndex, windAlong, resolvePenalty, isTeeLie, catchRFor, treesAtLie, stepFlight, type Vec, type Hole, type Mode, type Tournament, type TournLiveRow, type Achievement, type FlightPath, type Release, type Flight, type GhostState,
} from "@/lib/discgolf/engine";
import { parseChallenge, challengeParam, isChallengeTourSeed } from "@/lib/discgolf/challenge";
import { cleanName } from "@/lib/leaderboard/server-core";
import { buildReplay, padHoles, replayFrame, type Replay } from "@/lib/discgolf/replay";
import { saveReplay, loadReplay } from "@/actions/replays";
import { replayCard, mapHoleIndex, replayHoleSvg, svgDataUri, resultColor, shareText, dailyDateLabel } from "@/lib/discgolf/replayCard";
import { renderShareCard, sharePng } from "./game/shareCard";
import { canFilm, filmBoard, shareClip, type Film } from "./game/clip";
import { dailyStreak } from "@/lib/discgolf/goals";
import { surpriseCourse } from "@/lib/discgolf/protour/stopSummary";
import { passportCells, passportTotals, newPassportRewards, nextPassportReward, stampLine, type PassportTotals } from "@/lib/discgolf/passport";
import { PassportPanel } from "./panels/PassportPanel";
import { EMPTY_STREAK, finishDaily, heldFreezes, longestRun, milestoneLine, normalizeStreak, reconcileStreak, streakDays, streakNote, streakNow, weekStrip, type DayMark, type StreakState } from "@/lib/discgolf/streak";
import {
  newCareer, normalizeCareer, skillMods, momentumAfter, simEvent, recordResult, advanceSeason, retire, IDENTITY_MODS, signSponsor, unsignSponsor, buyTrainingPoint, spendSkillPoint, careerCoins as coinsForFinish, buyCareerDisc, toggleCareerBag, buyCareerCosmetic, equipCareerLook, DEFAULT_CAREER_LOOK, type CareerLook, careerFieldForRound, careerCardRacers, careerLiveStandings, livePlace, careerHoleLenScale, rankedFieldForRound, rankedPlacementField, rankedCardRacers, type Career, type CareerEvent, type EventResult, type CareerSkills, type FieldPlayer,
} from "@/lib/discgolf/career";
import {
  freshHole, puttHole, targetHole, puttFeet, targetRadiusPx, type GameState, type Screen, type HudInfo, type RoundMenu,
} from "./game/state";
import {
  readResume, writeResume, readGhost, saveGhost, readPlaceMarks, PLACEMARKS_KEY, TOURNBEST_KEY, RESUME_KEY, ENTRY_KEY, PLACEMENT_START_RP, writeLobbySession, clearLobbySession, readLobbySession, saveLobbyCard, lobbyCard, type ResumeSnap,
} from "./game/storage";
import {
  catchUpMessages,
  makeClientId, ghostColorFor, inviteCode, makeLobbyCode, sendThrows, onlineGhostPos, replayCaption, type LobbyPlayer, type OnlineScore, type OnlineGhost, type StartSignal, isRepeatStart, stillPlaying,
} from "./game/online";
import {
  CHALLENGE_COURSES, challengeKey, FIXED_COURSES, TOUR_COURSE_INFOS, type CourseInfo,
} from "./game/courses";
import { themeInk, treeStyleFor, drawBasket, drawTree, drawAimLine, drawTrail, drawWeather, drawPowerRing, drawRough, drawHoleFeatures } from "./game/draw";
import { Coin, hubCard, titleCardSm, GoalStar, Overlay, btn, ordinal, boardNote, type BoardRows } from "./panels/ui";
import { HolePracticePicker } from "./panels/HolePracticePicker";
import { DayShotCard, OneShotPicker, ShotResultCard, type ShotResult } from "./panels/OneShotPanels";
import { SHOTS, STAR_RINGS, COINS_PER_STAR, shotStars, shotBadges, totalShotStars, dareResult, dayShotAfter, dayShotLine, landed, parseShotDare, shotOfDay, shotDareLink, type ShotDare } from "@/lib/discgolf/shots";
import { TutorialPanel } from "./panels/TutorialPanel";
import { TutorialCoach } from "./play/TutorialCoach";
import { TUTORIAL_SEEN_KEY, TUTORIAL_STEPS, hasAuthSession, shouldAutoStartTutorial, tutorialHole, type TutorialTarget } from "@/lib/discgolf/tutorial";
import { yearRecap } from "@/lib/discgolf/yearRecap";
import { StatsPanel, GameStatsGrid } from "./panels/StatsPanel";
import { LeaderboardPanel } from "./panels/LeaderboardPanel";
import { CoursesPanel } from "./panels/CoursesPanel";
import { BagPanel, LevelUpPanel, MasteryLine } from "./panels/BagPanels";
import { RankedPanel, PlacementReveal, PlacementDots } from "./panels/RankedPanel";
import { ChallengesPanel } from "./panels/ChallengesPanel";
import { SettingsPanel } from "./panels/SettingsPanel";
import { AttractBackdrop } from "./menu/AttractBackdrop";
import { DailyCard } from "./menu/DailyCard";
import { UndoToast, type Undo } from "./menu/UndoToast";
import { DailyBoardPreview, WeeklyBoardPreview, useWideMenu } from "./menu/WeeklyBoardPreview";
import { SupportLink, SupportNudge } from "./support/Support";
import { UtilityRow } from "./menu/UtilityRow";
import { nudgeEligible } from "@/lib/support";
import { scoreColor } from "@/lib/discgolf/contrast";
import { GoalToast } from "./menu/NextGoal";
import { useNextGoal } from "./menu/useNextGoal";
import { BoardNamePrompt } from "./menu/BoardNamePrompt";
import { ControlPanel } from "./play/ControlPanel";
import { GAMES_URL, GamesLink } from "./GamesLink";
import { RoundSidebar } from "./play/RoundSidebar";
import { roundLayout, type RoundLayout } from "@/lib/discgolf/layout";
import { simFrame, FAST_FORWARD } from "@/lib/discgolf/sim";
import { countLongMakes, roundStats, type RoundStats } from "@/lib/discgolf/stats";
import { TIPS, claimTip, lieTips, type TipId } from "@/lib/discgolf/tips";
import { keyAim, pullFor, KEY_AIM_START_POWER } from "@/lib/discgolf/keyAim";
import { padKeys, padPresses, cycleBag, spatialNext, menuLayer, MENU_FOCUSABLE, topClose, tabWrap } from "@/lib/discgolf/gamepad";
import { useBackButton } from "./game/useBackButton";
import { weeklyStopForRound, timeLeftLabel, type WeeklyStop } from "@/lib/discgolf/weekly";
import { WeeklyStopCard, useMinuteClock } from "./menu/WeeklyStopCard";
import { track } from "@/lib/counters";
import { saveAndSignOut, syncProgress } from "@/lib/progress-sync";
import { flushPending, queuePost } from "@/lib/leaderboard/pending";
import { miniScore, postMiniResult, postRoundResult, readBoardChoice, writeBoardChoice, type BoardChoice, type PostOutcome } from "@/lib/leaderboard/post";


// ─────────────────────────────────────────────────────────────────────────────
// Retro pixel disc-golf game. You throw from the bottom of the screen toward
// the top across the 18-hole Glendoveer East course (or a seeded Daily
// Challenge). Drag back to aim/power; pick a disc + flight shape; mind wind,
// elevation and OB. Scores persist: a personal best + per-hole bests +
// achievements in localStorage, and a saved-by-name leaderboard in Supabase.
// Everything renders to a small portrait canvas upscaled with image-rendering:
// pixelated for the crunchy old-school look.
// ─────────────────────────────────────────────────────────────────────────────

// Dev-only hole sheet (/?holesheet=<course-id>): every Pro Tour hole drawn whole
// at one scale. The constant folds to null in production, so the sheet's module
// is never bundled there.
const HoleSheet = process.env.NODE_ENV !== "production" ? dynamic(() => Promise.all([import("./dev/HoleSheet"), loadProTour()]).then(([m]) => m), { ssr: false }) : null;

// Menu overlays that only open on a tap load as their own chunks, keeping them
// out of the first-load bundle. preloadPanels() fetches them once the page is idle
// so the network-first service worker caches them for offline play.
const loadOnline = () => import("./panels/OnlinePanels");
const loadTournament = () => import("./panels/TournamentPanel");
const loadCareer = () => import("./panels/CareerPanel");
const loadShop = () => import("./panels/ShopPanel");
const loadProfile = () => import("./panels/ProfilePanel");
const loadAuth = () => import("./panels/AuthPanel");
// The Pro Tour panel counts water holes and island greens, so it waits for the course data too.
const loadProTourPanel = () => Promise.all([import("./panels/ProTourPanel"), loadProTour()]).then(([m]) => m);
const ChallengePanel = dynamic(() => loadOnline().then((m) => m.ChallengePanel), { ssr: false });
const LobbyPanel = dynamic(() => loadOnline().then((m) => m.LobbyPanel), { ssr: false });
const TournamentPanel = dynamic(() => loadTournament().then((m) => m.TournamentPanel), { ssr: false });
const CareerSlots = dynamic(() => loadCareer().then((m) => m.CareerSlots), { ssr: false });
const CareerPanel = dynamic(() => loadCareer().then((m) => m.CareerPanel), { ssr: false });
const ShopPanel = dynamic(() => loadShop().then((m) => m.ShopPanel), { ssr: false });
const ProfilePanel = dynamic(() => loadProfile().then((m) => m.ProfilePanel), { ssr: false });
const AuthPanel = dynamic(() => loadAuth().then((m) => m.AuthPanel), { ssr: false });
const ProTourPanel = dynamic(() => loadProTourPanel().then((m) => m.ProTourPanel), { ssr: false });
// Pro Tour holes load on demand (engine loadProTour; the Pro Tour panel and the
// idle preload fetch them). Menu entries that can start a Pro Tour round before
// that (a resume banner, a ?ch= challenge link) run through here: now if the
// holes are in, else once they load.
const PRO_TOUR_LOAD_ERR = "Couldn't load that Pro Tour course. Check your connection and try again.";
function runWithProTour(mode: Mode, seed: number | undefined, run: () => void, onError: (msg: string) => void) {
  if (needsProTour(mode, seed)) loadProTour().then(run, () => onError(PRO_TOUR_LOAD_ERR));
  else run();
}
function preloadPanels() {
  for (const load of [loadOnline, loadTournament, loadCareer, loadShop, loadProfile, loadAuth, loadProTourPanel]) load().catch(() => {});
}

export function DiscGolfGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<GameState | null>(null);
  const fastRef = useRef(false); // this flight is fast-forwarding (tap / Space mid-flight)
  const [roundSerial, setRoundSerial] = useState(0); // +1 per recorded full round (goal toasts)
  const playAreaRef = useRef<HTMLDivElement | null>(null); // the board's container (sizing + letterbox colour)
  // Which in-round layout this viewport gets (null until mounted). Dev builds
  // accept ?layout=single to measure the single-column board for comparison.
  const [viewportLayout, setViewportLayout] = useState<RoundLayout | null>(null);
  useEffect(() => {
    const forceSingle = process.env.NODE_ENV !== "production" && new URLSearchParams(location.search).get("layout") === "single";
    const update = () => { const l = roundLayout(window.innerWidth, window.innerHeight); setViewportLayout(forceSingle ? { ...l, sides: false, beside: false } : l); };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  // Fetch the lazy menu panels once the first screen has settled (Safari has no requestIdleCallback).
  useEffect(() => {
    if (typeof window.requestIdleCallback !== "function") {
      const t = window.setTimeout(preloadPanels, 2000);
      return () => window.clearTimeout(t);
    }
    const id = window.requestIdleCallback(preloadPanels, { timeout: 5000 });
    return () => window.cancelIdleCallback(id);
  }, []);
  // Dev-only: ?holesheet=<course-id> swaps the game for the hole sheet.
  const [holeSheetId, setHoleSheetId] = useState<string | null>(null);
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    const id = new URLSearchParams(location.search).get("holesheet");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from the URL after mount
    if (id) setHoleSheetId(id);
  }, []);
  // Dev-only probe: the power the ring was last drawn at (headless checks read it).
  const powerRingDebugRef = useRef<{ drawn: number; at: number } | null>(null);
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as { __dga?: unknown }).__dga = {
      power: () => stateRef.current?.power ?? null,
      ring: () => powerRingDebugRef.current,
      // Where the disc and basket are (canvas units), for headless play-throughs.
      lie: () => {
        const g = stateRef.current;
        if (!g) return null;
        const hole = g.roundHoles[g.holeIndex];
        return { phase: g.phase, hole: g.holeIndex, disc: g.disc, basket: hole.basket, camX: g.camX, camY: g.camY, W, H, maxDrag: MAX_DRAG, feet: pxToFeet(distBetween(g.disc, hole.basket)) };
      },
    };
  }, []);
  // Drag-to-throw (Wii-golf style): pull back to set power + aim, release to throw.
  // ax/ay: where the press started (the anchor); cx/cy: the current pointer.
  // Pull is measured anchor→pointer so you can grab anywhere on screen.
  // kb: aimed with the arrow keys (window pointerup must not throw it).
  const dragRef = useRef<{ active: boolean; ax: number; ay: number; cx: number; cy: number; kb?: boolean }>({ active: false, ax: 0, ay: 0, cx: 0, cy: 0 });
  const camRef = useRef({ x: 0, y: 0 }); // current camera scroll, mirrored for the pointer handlers
  const ghostRef = useRef<Vec[][][] | null>(null); // best-round flight paths for the active course
  // Juice: short-lived particles (world coords), camera shake, basket rattle.
  type Particle = { x: number; y: number; vx: number; vy: number; g: number; life: number; max: number; color: string; size: number };
  const particlesRef = useRef<Particle[]>([]);
  // Ambient wind streaks (screen-fixed): faint lines drifting in the wind
  // direction so you can SEE the wind blowing, not just read the arrow.
  const windStreaksRef = useRef<{ x: number; y: number; len: number; a: number; sp: number }[]>([]);
  const shakeRef = useRef({ until: 0, mag: 0 });
  const rattleRef = useRef(0); // timestamp the basket chains were last hit
  const ghostsRef = useRef<GhostState | null>(null); // tournament rivals playing the current hole
  const audioRef = useRef<AudioEngine | null>(null);
  const rafRef = useRef<number>(0);

  // Everyone starts on the menu as a guest; signing in is optional (the "Sign in
  // to sync" chip and the profile panel). The static initial value keeps SSR/CSR
  // markup identical; an effect moves to the title after mount, and until then
  // `entryResolved` is false and we paint a neutral splash (logo only).
  const [screen, setScreen] = useState<Screen>("landing");
  const [entryResolved, setEntryResolved] = useState(false);
  const [muted, setMuted] = useState(false);
  const [discIndex, setDiscIndex] = useState(DEFAULT_DISC_INDEX); // Buzzz (core mid) by default
  const [throwStyle, setThrowStyle] = useState<"BH" | "FH">("BH");
  const [hud, setHud] = useState<HudInfo>({ hole: 1, par: 3, throws: 0, holes: 18, scores: [], pars: [] });

  // An interrupted solo round to offer "Resume" on the title screen.
  const [resumeRound, setResumeRound] = useState<ResumeSnap | null>(null);

  // End-of-round state
  const [scorecard, setScorecard] = useState<number[]>([]);
  const [finalTotal, setFinalTotal] = useState(0);
  const [finalSeed, setFinalSeed] = useState(0);
  const [finalWeekly, setFinalWeekly] = useState<WeeklyStop | null>(null); // this round counts for a Weekly Tour Stop board
  const [finalPracticeHole, setFinalPracticeHole] = useState<number | null>(null);
  // Hole Practice wind pick (mph, null = the course's own wind), reused by Retry hole.
  const practiceWindRef = useRef<number | null>(null);
  const [statsOpen, setStatsOpen] = useState(false);
  const [boardsOpen, setBoardsOpen] = useState<boolean | "daily" | "weekly">(false); // a name opens that board, true the one picked last
  const [coursesOpen, setCoursesOpen] = useState(false);
  const [proTourOpen, setProTourOpen] = useState(false);
  // The last thing you can take back, for 5 s and only on the screen it was offered on.
  const [undo, setUndo] = useState<Undo | null>(null);
  useEffect(() => {
    if (!undo) return;
    const id = window.setTimeout(() => setUndo(null), undo.on === screen ? 5000 : 0);
    return () => window.clearTimeout(id);
  }, [undo, screen]);
  const [pauseMenu, setPauseMenu] = useState<RoundMenu | null>(null); // in-round menu (restart / sim / home / continue)
  const [tournamentOpen, setTournamentOpen] = useState(false);
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const tournamentRef = useRef<Tournament | null>(null);
  useEffect(() => { tournamentRef.current = tournament; }, [tournament]);
  const tournamentPlayRef = useRef(false); // current round is a tournament round
  const [finalTournament, setFinalTournament] = useState(false);
  const [tournLiveView, setTournLiveView] = useState<{ rows: TournLiveRow[]; thru: number } | null>(null);

  // ── Career mode (persisted locally + synced to the cloud when signed in) ──
  const [careerOpen, setCareerOpen] = useState(false);
  // Up to CAREER_SLOTS independent career saves. `careerSlot` is the open one
  // (null = the slot picker is showing); `career` mirrors that slot for the hub.
  const [careers, setCareers] = useState<(Career | null)[]>(() => Array(CAREER_SLOTS).fill(null));
  const careersRef = useRef<(Career | null)[]>(careers);
  useEffect(() => { careersRef.current = careers; }, [careers]);
  const [careerSlot, setCareerSlot] = useState<number | null>(null);
  const careerSlotRef = useRef<number | null>(null);
  useEffect(() => { careerSlotRef.current = careerSlot; }, [careerSlot]);
  const [career, setCareer] = useState<Career | null>(null);
  const careerRef = useRef<Career | null>(null);
  useEffect(() => { careerRef.current = career; }, [career]);
  const careerPlayRef = useRef(false); // current round is a played Career event
  const careerEventRef = useRef<CareerEvent | null>(null); // the event being played
  const careerFieldRef = useRef<FieldPlayer[] | null>(null); // the field's per-hole scores (card + live board)
  const rankedPlayRef = useRef(false); // current round is a ranked round (AI field, placement RP)
  const rankedFieldRef = useRef<FieldPlayer[] | null>(null); // the ranked AI field's per-hole scores
  const rankedPlaceSpanRef = useRef<[number, number]>([PLACEMENT_MIN_RATING, PLACEMENT_MAX_RATING]); // rating band of the current placement field (for the estimate)
  const [careerLastResult, setCareerLastResult] = useState<EventResult | null>(null);
  const [careerNotes, setCareerNotes] = useState<string[]>([]);
  const [careerCoins, setCareerCoins] = useState(0); // account coins paid by the last PLAYED career round (0 when simmed)
  // Write the active career into its slot and persist all slots. A null `c` clears
  // the open slot (abandon). The whole array is saved under CAREERS_KEY; the cloud
  // sync reads it from there (see saveProgress → readLocalProgress).
  const saveCareer = useCallback((c: Career | null) => {
    setCareer(c);
    careerRef.current = c;
    const slot = careerSlotRef.current;
    if (slot == null) return; // no slot open — nothing to persist
    const next = careersRef.current.slice();
    next[slot] = c;
    careersRef.current = next;
    setCareers(next);
    try { localStorage.setItem(CAREERS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  }, []);
  // Open a save slot into the hub (an empty slot shows the "Begin career" form).
  const openCareerSlot = useCallback((slot: number) => {
    const c = careersRef.current[slot] ?? null;
    careerSlotRef.current = slot; careerRef.current = c;
    setCareerSlot(slot); setCareer(c);
    setCareerLastResult(null); setCareerNotes([]);
  }, []);
  // Leave the open career → back to the slot picker (the career itself is untouched).
  const leaveCareer = useCallback(() => {
    careerSlotRef.current = null; careerRef.current = null;
    setCareerSlot(null); setCareer(null);
    setCareerLastResult(null); setCareerNotes([]);
  }, []);
  // Delete a save from the picker (or via Abandon in the hub).
  const deleteCareerSlot = useCallback((slot: number) => {
    const put = (at: number, c: Career | null) => {
      const next = careersRef.current.slice();
      next[at] = c;
      careersRef.current = next;
      setCareers(next);
      try { localStorage.setItem(CAREERS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    };
    const gone = careersRef.current[slot];
    put(slot, null);
    if (gone) countCareerGone(gone.seed);
    if (gone) setUndo({ text: `Deleted ${gone.name}`, on: "title", run: () => {
      const at = careersRef.current[slot] ? careersRef.current.findIndex((c) => !c) : slot; // a new career may have taken the slot
      if (at < 0) return;
      put(at, gone);
      countCareerGone(gone.seed);
      if (careerSlotRef.current === at) openCareerSlot(at);
    } });
  }, [openCareerSlot]);

  // ── Online Friendly Challenge lobby (Supabase Realtime) ──
  const [lobby, setLobby] = useState<{ code: string; isHost: boolean; mode: Mode; seed?: number; courseKey: string; courseLabel: string } | null>(null);
  const [lobbyPlayers, setLobbyPlayers] = useState<LobbyPlayer[]>([]);
  const [hadHost, setHadHost] = useState(false); // this lobby has had a host (so none now is a real drop, not a join flash)
  const sawHostRef = useRef(false); // same, for the join timer
  const [lobbyError, setLobbyError] = useState<string | null>(null); // joiner: bad/dead code → no game found
  const lobbyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [onlineScores, setOnlineScores] = useState<Record<string, OnlineScore>>({});
  const [onlineView, setOnlineView] = useState<{ hole: number; par: number; myId: string } | null>(null);
  const [finalOnline, setFinalOnline] = useState(false);
  const onlineRef = useRef<{ channel: RealtimeChannel; code: string; myId: string; myName: string; isHost: boolean; mode: Mode; seed?: number } | null>(null);
  const onlineScoresRef = useRef<Record<string, OnlineScore>>({});
  // Friends' recorded throws (per player id), replayed as ghost discs on the hole.
  const onlineGhostsRef = useRef<Record<string, OnlineGhost>>({});
  const onlineGhostHoleRef = useRef<number>(-1); // hole the ghost replay clock is keyed to
  const onlineGhostStartRef = useRef<number>(0); // perf time you arrived on that hole
  // The round the host has launched, kept so the host can answer a late joiner's
  // "hello" by re-sending the start signal. Also the idempotency key: a peer
  // ignores a "start" for a seed it has already begun (so a resend aimed at the
  // late joiner doesn't yank everyone else back to hole 1).
  const onlineStartedRef = useRef<StartSignal | null>(null);
  const onlineHolesRef = useRef(0); // holes in that round
  const waitingRef = useRef(new Set<string>()); // friends who came in after it was over
  const saveTournament = useCallback((t: Tournament | null) => {
    setTournament(t);
    try {
      if (t) localStorage.setItem(TOURN_KEY, JSON.stringify(t));
      else localStorage.removeItem(TOURN_KEY);
    } catch { /* ignore */ }
  }, []);

  // ── Challenge links: ?ch=<mode>.<seed>.<score>.<name> replays the exact
  // same round (same pins + wind) so two players can compare fairly. ──
  type Challenge = { mode: Mode; seed: number; score: number; name: string; label: string };
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const challengePlayRef = useRef(false); // current round IS the challenge round
  const [finalChallenge, setFinalChallenge] = useState<Challenge | null>(null);
  useEffect(() => {
    try {
      // Use the shared, crash-safe parser (handles malformed encoding + dotted
      // names) rather than a drifting inline copy.
      const c = parseChallenge(new URLSearchParams(location.search).get("ch"));
      if (c) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setChallenge({ mode: c.mode, seed: c.seed, score: c.score, name: c.name, label: c.mode === "daily" ? "a Daily course" : c.courseLabel });
        track("challenge_open", { mode: c.mode });
      }
    } catch { /* ignore malformed links */ }
  }, []);
  // ── Invite links: ?join=CODE opens a friend's lobby in one tap. ──
  const [invite, setInvite] = useState<string | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setInvite(inviteCode(location.search)), []);
  // ── Dare links: ?shot=… is a friend's One Shot throw to beat. ──
  const [dare, setDare] = useState<ShotDare | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setDare(parseShotDare(new URLSearchParams(location.search).get("shot"))), []);
  const clearDare = useCallback(() => { setDare(null); try { window.history.replaceState(null, "", location.pathname); } catch { /* ignore */ } }, []);
  const clearInvite = () => { setInvite(null); try { window.history.replaceState(null, "", location.pathname); } catch { /* ignore */ } };
  const challengeRef = useRef<Challenge | null>(null);
  useEffect(() => { challengeRef.current = challenge; }, [challenge]);
  const dareRef = useRef<ShotDare | null>(null);
  useEffect(() => { dareRef.current = dare; }, [dare]);
  const [finalPars, setFinalPars] = useState<number[]>(HOLES.map((h) => h.par));
  const [finalMode, setFinalMode] = useState<Mode>("course");
  const [finalRankedField, setFinalRankedField] = useState<FieldPlayer[] | null>(null); // ranked field snapshot for the finish screen
  // Today's Daily-Challenge star result for the finish screen: stars earned this
  // round, the day's (difficulty-adjusted) to-par goals, the day's best so far,
  // and the coin bonus paid for any newly earned star tiers.
  const [finalStats, setFinalStats] = useState<RoundStats | null>(null); // C1X/C2/parked/penalties for the summary
  const [finalDailyStars, setFinalDailyStars] = useState<{ earned: number; best: number; thresholds: [number, number, number]; coins: number } | null>(null);
  // Daily-Challenge stars by day index (persisted; per-day best of 1–3).
  const [dayStars, setDayStars] = useState<Record<string, number>>({});
  const [dayBests, setDayBests] = useState<Record<string, number>>({}); // day → best to-par on that day's own Daily
  const [bestScore, setBestScore] = useState<number | null>(null);
  const [winthropBest, setWinthropBest] = useState<number | null>(null);
  const [olympusBest, setOlympusBest] = useState<number | null>(null);
  const [isNewBest, setIsNewBest] = useState(false);
  const [leaderboard, setLeaderboard] = useState<BoardRows>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  // Leaderboard identity: a guest's remembered choice (a name, or Skip), the
  // open "post under which name?" prompt, and how the last result was handled.
  const [boardChoice, setBoardChoice] = useState<BoardChoice | null>(null);
  const [namePrompt, setNamePrompt] = useState<{ error: string | null; resume: (c: BoardChoice) => void } | null>(null);
  const [postStatus, setPostStatus] = useState<"asking" | "skipped" | "queued" | null>(null); // round results
  const queuedCourseRef = useRef<string | null>(null); // the board the shown round waits to post to
  const [postedAs, setPostedAs] = useState<string | null>(null);
  const [miniPost, setMiniPost] = useState<PostOutcome | { status: "queued"; course: string } | null>(null);
  // Re-entry points for the name prompt (the posting callbacks resume through these).
  const saveScoreRef = useRef<(c?: BoardChoice) => Promise<void>>(async () => {});
  const runMiniPostRef = useRef<(res: { kind: "putt" | "target"; makes: number; best: number; points: number; coins: number }, c: BoardChoice | null, isActive: () => boolean) => Promise<void>>(async () => {});
  const [shareMsg, setShareMsg] = useState<string | null>(null); // transient share/copy confirmation (replay link, bottom)
  const [cardMsg, setCardMsg] = useState<string | null>(null); // same for the results Share button (top)
  // First-visit lesson: index into TUTORIAL_STEPS while it runs, else null.
  const [tutStep, setTutStep] = useState<number | null>(null);
  const tutStepRef = useRef<number | null>(null);
  useEffect(() => { tutStepRef.current = tutStep; }, [tutStep]);
  const windBoxRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null); // wind arrow, canvas px (coach ring)
  // Disc golf 101: a one-line rules tip, shown once per device per moment.
  const [tip, setTip] = useState<TipId | null>(null);
  const tipTimerRef = useRef(0);
  const offerTip = useCallback((candidates: TipId[]) => {
    if (tutStepRef.current != null) return; // the lesson's coach card is already talking
    const id = claimTip(candidates);
    if (!id) return;
    window.clearTimeout(tipTimerRef.current);
    setTip(id);
    tipTimerRef.current = window.setTimeout(() => setTip(null), 7000);
  }, []);

  const screenRef = useRef<Screen>("title");
  const pausedRef = useRef(false); // freezes the sim while the pause menu is open
  const pauseRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);
  useEffect(() => { pausedRef.current = pauseMenu != null; }, [pauseMenu]);
  const roundMenu = useCallback((): RoundMenu => {
    const g = stateRef.current;
    return { canRestart: !!g && !g.online && !g.mini && !tournamentPlayRef.current && !careerPlayRef.current, isCareer: careerPlayRef.current };
  }, []);
  const openPauseMenu = useCallback(() => setPauseMenu(roundMenu()), [roundMenu]);
  const askLeave = (e: React.MouseEvent) => { e.preventDefault(); setPauseMenu({ ...roundMenu(), leave: true }); };

  const discIndexRef = useRef(1);
  useEffect(() => {
    discIndexRef.current = discIndex;
  }, [discIndex]);

  const throwStyleRef = useRef<"BH" | "FH">("BH");
  useEffect(() => {
    throwStyleRef.current = throwStyle;
  }, [throwStyle]);

  const [release, setRelease] = useState<Release>("flat");
  const releaseRef = useRef<Release>("flat");
  useEffect(() => {
    releaseRef.current = release;
  }, [release]);

  // Your saved DEFAULT shot shape (set in Settings) — distinct from the current,
  // in-round shape above. Each hole tees off from these; in-round stance/angle
  // tweaks are temporary and never overwrite the default (see the tee-reset effect).
  const [defaultThrowStyle, setDefaultThrowStyle] = useState<"BH" | "FH">("BH");
  const defaultThrowStyleRef = useRef<"BH" | "FH">("BH");
  useEffect(() => { defaultThrowStyleRef.current = defaultThrowStyle; }, [defaultThrowStyle]);
  const [defaultRelease, setDefaultRelease] = useState<Release>("flat");
  const defaultReleaseRef = useRef<Release>("flat");
  useEffect(() => { defaultReleaseRef.current = defaultRelease; }, [defaultRelease]);

  // ── Settings (persisted) ──
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  useEffect(() => { if (tutorialOpen) track("tutorial_open"); }, [tutorialOpen]);
  const [musicVolume, setMusicVolume] = useState(0.7);
  const [leftHanded, setLeftHanded] = useState(false);
  const [showGhost, setShowGhost] = useState(true);
  const showGhostRef = useRef(true);
  useEffect(() => { showGhostRef.current = showGhost; }, [showGhost]);
  const leftHandedRef = useRef(false);
  useEffect(() => { leftHandedRef.current = leftHanded; }, [leftHanded]);
  const modeRef = useRef<Mode>("course");

  // Best-per-hole, achievements, round history (all persisted).
  const holeBestRef = useRef<(number | null)[]>(Array(18).fill(null));
  const [holeBestNote, setHoleBestNote] = useState<{ best: number; isNew: boolean } | null>(null);
  const [unlocked, setUnlocked] = useState<string[]>([]);
  const [shotTotal, setShotTotal] = useState(0); // One Shot stars in all
  const unlockedRef = useRef<string[]>([]);
  const [newAchievements, setNewAchievements] = useState<Achievement[]>([]);
  const [roundsPlayed, setRoundsPlayed] = useState(0);
  // Set once the saved history has loaded, so returning players never see the first-run nudge flash.
  const [newPlayer, setNewPlayer] = useState(false);
  const roundsPlayedRef = useRef(0);
  const [history, setHistory] = useState<EventRound[]>([]); // recorded rounds (for weekly events)

  // ── Coins economy + daily reward (persisted + cloud-synced) ──
  const [coins, setCoins] = useState(0);
  const coinsRef = useRef(0);
  useEffect(() => { coinsRef.current = coins; }, [coins]);
  // Monotonic lifetime totals behind the balance, so cross-device sync can merge
  // coins without restoring spent ones or dropping coins earned elsewhere.
  const coinsEarnedRef = useRef(0);
  const coinsSpentRef = useRef(0);
  const [daily, setDaily] = useState<DailyReward | null>(null);
  // Current day number, 0 until mounted. Follows the clock: an installed app left open
  // overnight used to keep yesterday's stars, goals and a "Claimed" daily reward.
  const clock = useMinuteClock();
  const today = useMemo(() => (clock == null ? 0 : dayNumber(clock)), [clock]);
  const dailyRef = useRef<DailyReward | null>(null);
  const [streakState, setStreakState] = useState<StreakState>(EMPTY_STREAK);
  const streakRef = useRef<StreakState>(EMPTY_STREAK);
  const keptDays = useMemo(() => streakDays(dayBests, dayStars, daily, streakState.frozenDays), [dayBests, dayStars, daily, streakState]);
  // What the menu shows: freezes already cover missed days here, but are spent on finishing the next Daily.
  const { state: liveStreak, event: streakEvent } = useMemo(() => reconcileStreak(keptDays, streakState, today), [keptDays, streakState, today]);
  const streak = streakNow(keptDays, liveStreak, today);
  const [finalDailyReward, setFinalDailyReward] = useState<{ coins: number; streak: number; note: string | null; strip: DayMark[]; extra: string[] } | null>(null);
  const saveStreak = useCallback((st: StreakState) => {
    streakRef.current = st; setStreakState(st);
    try { localStorage.setItem(STREAK_KEY, JSON.stringify(st)); } catch { /* ignore */ }
  }, []);
  const [coinReward, setCoinReward] = useState(0); // coins earned by the round just finished
  // Disc Mastery: points per disc (ref for the canvas's gold finish) + the last round's gains.
  const [mastery, setMastery] = useState<DiscMastery>({});
  const masteryRef = useRef<DiscMastery>({});
  const [masteryResult, setMasteryResult] = useState<{ gains: MasteryGain[]; coins: number } | null>(null);
  const [miniResult, setMiniResult] = useState<{ kind: "putt" | "target"; makes: number; best: number; points: number; coins: number } | null>(null);
  const [shotPlay, setShotPlay] = useState<{ index: number; result?: ShotResult } | null>(null); // One Shot: the shot being played, then its result
  const [miniBoard, setMiniBoard] = useState<BoardRows>(null); // global board for the finished mini (putt / accuracy)
  // Add coins (or spend, with a negative amount): updates state, storage, cloud.
  const addCoins = useCallback((delta: number) => {
    const next = Math.max(0, Math.round(coinsRef.current + delta));
    coinsRef.current = next;
    setCoins(next);
    // Feed the monotonic earned/spent accumulators that back the loss-free merge.
    if (delta > 0) coinsEarnedRef.current += delta;
    else if (delta < 0) coinsSpentRef.current += -delta;
    try {
      localStorage.setItem(COINS_KEY, String(next));
      localStorage.setItem(COINSEARNED_KEY, String(Math.round(coinsEarnedRef.current)));
      localStorage.setItem(COINSSPENT_KEY, String(Math.round(coinsSpentRef.current)));
    } catch { /* ignore */ }
  }, []);

  // Owned discs + cosmetics (purchased with coins) — discs are keyed by their
  // disc key, avatars by "avatar:<key>". Usable on top of achievement unlocks.
  const [owned, setOwned] = useState<string[]>([]);
  const ownedRef = useRef<string[]>([]);
  const [shopOpen, setShopOpen] = useState(false);

  // ── The bag: the ≤5 discs carried into a round (only these are selectable).
  // Discs unlock into the collection; the bag auto-fills, then the player
  // curates it. `bagSeen` records which unlocks were already auto-processed. ──
  const [bag, setBag] = useState<string[]>([]);
  const bagRef = useRef<string[]>([]);
  useEffect(() => { bagRef.current = bag; }, [bag]);
  // The bag actually carried into the round in progress: normally your account
  // bag, but during a Career round it's the career's OWN (separate) bag. The
  // disc rack + in-round disc logic read this; account bag editing is untouched.
  const [activeBag, setActiveBag] = useState<string[]>([]);
  const activeBagRef = useRef<string[]>([]);
  useEffect(() => { activeBagRef.current = activeBag; }, [activeBag]);
  useEffect(() => { if (!careerPlayRef.current) setActiveBag(bag); }, [bag]); // mirror account bag when not mid-career-round
  const [bagSeen, setBagSeen] = useState<string[]>([]);
  const [bagOpen, setBagOpen] = useState(false);
  const [bagLoaded, setBagLoaded] = useState(false); // gates auto-fill until storage is read
  // Level-up disc draft: pick 1 of 2 discs each level. `levelRewarded` is the
  // highest level already resolved (null until the first load migrates).
  const [levelRewarded, setLevelRewarded] = useState<number | null>(null);
  const [levelUp, setLevelUp] = useState<{ level: number; choices: string[] } | null>(null);
  // Move a disc between bag and collection (keeps at least 1 disc in the bag).
  const setBagDiscs = useCallback((next: string[]) => {
    bagRef.current = next; setBag(next);
    try { localStorage.setItem(BAG_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    touchPrefs();
  }, []);
  const addToBag = useCallback((key: string) => {
    if (bagRef.current.includes(key) || bagRef.current.length >= BAG_MAX) return;
    setBagDiscs([...bagRef.current, key]);
  }, [setBagDiscs]);
  const removeFromBag = useCallback((key: string) => {
    if (bagRef.current.length <= 1) return; // never empty the bag
    const at = bagRef.current.indexOf(key);
    if (at < 0) return;
    setBagDiscs(bagRef.current.filter((k) => k !== key));
    setUndo({ text: `${discByKey(key)?.name ?? "Disc"} is out of your bag`, on: "title", run: () => {
      const cur = bagRef.current;
      if (!cur.includes(key) && cur.length < BAG_MAX) setBagDiscs([...cur.slice(0, at), key, ...cur.slice(at)]);
    } });
  }, [setBagDiscs]);
  // Move a disc to another slot in the bag; the ones between shift by one. The
  // order sets the rack layout and the 1–5 number-key slots.
  const moveInBag = useCallback((key: string, to: number) => {
    const cur = bagRef.current;
    if (!cur.includes(key) || to < 0 || to >= cur.length) return;
    const next = cur.filter((k) => k !== key);
    next.splice(to, 0, key);
    setBagDiscs(next);
  }, [setBagDiscs]);
  const buyItem = useCallback((ownKey: string, price: number) => {
    if (coinsRef.current < price || ownedRef.current.includes(ownKey)) return;
    addCoins(-price);
    const next = [...ownedRef.current, ownKey];
    ownedRef.current = next;
    setOwned(next);
    try { localStorage.setItem(OWNED_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  }, [addCoins]);
  // Claim a disc from the level-up draft: own it, drop it in the bag if there's
  // room (else it waits in the collection), and mark this level resolved.
  const claimLevelUp = useCallback((key: string) => {
    if (!ownedRef.current.includes(key)) {
      const no = [...ownedRef.current, key];
      ownedRef.current = no; setOwned(no);
      try { localStorage.setItem(OWNED_KEY, JSON.stringify(no)); } catch { /* ignore */ }
    }
    if (!bagRef.current.includes(key) && bagRef.current.length < BAG_MAX) {
      const nb = [...bagRef.current, key];
      bagRef.current = nb; setBag(nb);
      try { localStorage.setItem(BAG_KEY, JSON.stringify(nb)); } catch { /* ignore */ }
      touchPrefs();
    }
    setLevelUp((lu) => {
      const lvl = lu?.level ?? 0;
      if (lvl) { setLevelRewarded(lvl); try { localStorage.setItem(LEVELREWARD_KEY, String(lvl)); } catch { /* ignore */ } }
      return null;
    });
  }, []);

  // Player profile (name + avatar + cosmetics). Persisted + cloud-synced.
  const [profile, setProfile] = useState<PlayerProfile>({ name: "", avatar: DEFAULT_AVATAR, trail: DEFAULT_TRAIL });
  const [profileOpen, setProfileOpen] = useState(false);
  // Chosen cosmetics, mirrored to refs so the render loop can read them cheaply.
  const trailKeyRef = useRef<string>(DEFAULT_TRAIL);
  const discSkinRef = useRef<string>(DEFAULT_DISC_SKIN);
  const basketSkinRef = useRef<string>(DEFAULT_BASKET_SKIN);
  const aimStyleRef = useRef<string>(DEFAULT_AIM_STYLE);
  const celebrationRef = useRef<string>(DEFAULT_CELEBRATION);
  useEffect(() => { trailKeyRef.current = profile.trail || DEFAULT_TRAIL; }, [profile.trail]);
  useEffect(() => { discSkinRef.current = profile.discSkin || DEFAULT_DISC_SKIN; }, [profile.discSkin]);
  useEffect(() => { basketSkinRef.current = profile.basketSkin || DEFAULT_BASKET_SKIN; }, [profile.basketSkin]);
  useEffect(() => { aimStyleRef.current = profile.aimStyle || DEFAULT_AIM_STYLE; }, [profile.aimStyle]);
  useEffect(() => { celebrationRef.current = profile.celebration || DEFAULT_CELEBRATION; }, [profile.celebration]);
  const profileRef = useRef(profile);
  useEffect(() => { profileRef.current = profile; }, [profile]);
  // Career rounds wear the career's OWN bought cosmetics; normal play wears your
  // account profile's. These swap the render refs at round start / end.
  const applyCareerLook = useCallback((look: CareerLook) => {
    discSkinRef.current = look.discSkin; basketSkinRef.current = look.basketSkin;
    aimStyleRef.current = look.aimStyle;
    celebrationRef.current = look.celebration; trailKeyRef.current = look.trail;
  }, []);
  const applyAccountLook = useCallback(() => {
    const p = profileRef.current;
    discSkinRef.current = p.discSkin || DEFAULT_DISC_SKIN; basketSkinRef.current = p.basketSkin || DEFAULT_BASKET_SKIN;
    aimStyleRef.current = p.aimStyle || DEFAULT_AIM_STYLE;
    celebrationRef.current = p.celebration || DEFAULT_CELEBRATION; trailKeyRef.current = p.trail || DEFAULT_TRAIL;
  }, []);
  const saveProfile = useCallback((next: PlayerProfile) => {
    setProfile(next);
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    touchPrefs();
  }, []);
  const buyAvatar = useCallback((key: string, price: number) => buyItem(avatarOwnKey(key), price), [buyItem]);

  // ── Ranked ladder (lifetime RP + tier, persisted + cloud-synced) ──
  const [ranked, setRanked] = useState<RankedState | null>(null);
  const rankedRef = useRef<RankedState | null>(null);
  const [rankedOpen, setRankedOpen] = useState(false);
  const [rankedResult, setRankedResult] = useState<RankedResult | PlacementResult | null>(null); // outcome of the ranked round just finished (placement or ranked)
  const [placeMarks, setPlaceMarks] = useState<(number | null)[]>([null, null, null]); // finish place per placement round → the dot colors
  const placeMarksRef = useRef<(number | null)[]>(placeMarks);
  useEffect(() => { placeMarksRef.current = placeMarks; }, [placeMarks]);
  const [placementReveal, setPlacementReveal] = useState<PlacementResult | null>(null); // the "you're placed!" celebration after round 3
  const [seasonReward, setSeasonReward] = useState<SeasonRecord | null>(null); // last season's payout, shown as a one-time card

  // ── Recurring daily + weekly challenges (rotating objectives that pay coins) ──
  const [challengesOpen, setChallengesOpen] = useState(false);
  // Claiming marks the reward in `owned` (cloud-synced, union-merged) under its
  // claim key so it can't be double-claimed, and pays the coins.
  const claimChallenge = useCallback((claimKey: string, reward: number) => {
    if (ownedRef.current.includes(claimKey)) return;
    addCoins(reward);
    const next = [...ownedRef.current, claimKey];
    ownedRef.current = next; setOwned(next);
    try { localStorage.setItem(OWNED_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  }, [addCoins]);
  // Free permanent unlocks (streak milestones): own them, no coins involved.
  const grantOwned = useCallback((keys: string[]) => {
    const add = keys.filter((k) => !ownedRef.current.includes(k));
    if (!add.length) return;
    const next = [...ownedRef.current, ...add];
    ownedRef.current = next; setOwned(next);
    try { localStorage.setItem(OWNED_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  }, []);

  // Player level — drives the level-up draft. XP counts DISCS owned, not cosmetics
  // (avatar:/trail:/event: … keys), so every level readout matches the profile.
  const discsOwned = owned.filter((k) => !k.includes(":")).length;
  const playerLevel = levelFromXp(playerXp(roundsPlayed, unlocked.length, discsOwned)).level;

  // Level-up disc draft. On the first load under this system, grandfather every
  // disc the player already had (so nothing's lost) and mark all past levels
  // resolved. Thereafter, each new level offers a 1-of-2 disc choice (one popup
  // per level, oldest first). Skips levels with nothing new to offer.
  useEffect(() => {
    if (!bagLoaded || levelUp) return; // wait for storage; resolve one popup at a time
    if (levelRewarded == null) {
      // Migration: own everything previously accessible (bagSeen captured it) so
      // nothing's lost. Mark resolved at the POST-grandfather level (owning those
      // discs adds XP) so existing players don't get a flood of retro drafts.
      const grand = Array.from(new Set([...ownedRef.current, ...bagSeen]));
      if (grand.length !== ownedRef.current.length) {
        ownedRef.current = grand; setOwned(grand);
        try { localStorage.setItem(OWNED_KEY, JSON.stringify(grand)); } catch { /* ignore */ }
      }
      const lvl = levelFromXp(playerXp(roundsPlayed, unlocked.length, grand.filter((k) => !k.includes(":")).length)).level;
      setLevelRewarded(lvl);
      try { localStorage.setItem(LEVELREWARD_KEY, String(lvl)); } catch { /* ignore */ }
      return;
    }
    if (playerLevel > levelRewarded) {
      const next = levelRewarded + 1;
      const choices = levelUpChoices(next, unlocked, owned);
      if (choices.length === 0) {
        setLevelRewarded(next); // nothing to draft at this level — advance
        try { localStorage.setItem(LEVELREWARD_KEY, String(next)); } catch { /* ignore */ }
      } else {
        setLevelUp({ level: next, choices });
      }
    }
  }, [bagLoaded, levelUp, levelRewarded, playerLevel, roundsPlayed, unlocked, owned, bagSeen]);

  // Keep the bag reconciled with what's unlocked: auto-add freshly-unlocked
  // discs until the bag is full, leaving the rest in the collection. Gated until
  // the level-up migration has run so a saved bag is never stripped.
  useEffect(() => {
    if (!bagLoaded || levelRewarded == null) return;
    const unlockedKeys = unlockedDiscKeys(unlocked, owned, playerLevel);
    const res = reconcileBag(bagRef.current, bagSeen, unlockedKeys);
    const bagChanged = JSON.stringify(res.bag) !== JSON.stringify(bagRef.current);
    const seenChanged = res.seen.length !== bagSeen.length;
    if (bagChanged && bagSeen.length) touchAutoBag(); // not the starter fill: a new device's default bag mustn't beat the cloud's
    if (bagChanged) { bagRef.current = res.bag; setBag(res.bag); try { localStorage.setItem(BAG_KEY, JSON.stringify(res.bag)); } catch { /* ignore */ } }
    if (seenChanged) { setBagSeen(res.seen); try { localStorage.setItem(BAGSEEN_KEY, JSON.stringify(res.seen)); } catch { /* ignore */ } }
  }, [bagLoaded, levelRewarded, unlocked, owned, playerLevel, bagSeen]);

  // Title-screen navigation: a small hub so the menu isn't a wall of buttons.
  const [hub, setHub] = useState<"home" | "solo" | "online" | "challenge" | "practice" | "holePractice" | "oneShot">("home");
  // How many challenge rewards (daily + weekly) are ready to claim (badged).
  const claimableEvents = useMemo(() => {
    const hist = history as EventRound[];
    const wk = centralWeekFromDay(today); // the Central week that contains today
    const dayRows = roundsThisDay(hist, today);
    const weekRows = roundsThisWeek(hist, wk);
    const dailyN = dailyChallenges(today).filter((c) => challengeDone(c, dayRows) && !owned.includes(dailyClaimKey(today, c.id))).length;
    const weeklyN = weeklyChallenges(wk).filter((c) => challengeDone(c, weekRows) && !owned.includes(eventClaimKey(wk, c.id))).length;
    return dailyN + weeklyN;
  }, [history, owned, today]);

  // Goals finished but not claimed before the day or week turned over pay out by
  // themselves, with a toast saying how much.
  const [missedCoins, setMissedCoins] = useState(0);
  useEffect(() => {
    if (!bagLoaded || !today) return; // wait for storage and the clock
    const missed = missedClaims(history as EventRound[], ownedRef.current, today);
    if (!missed.length) return;
    missed.forEach((m) => claimChallenge(m.key, m.reward));
    setMissedCoins(missed.reduce((s, m) => s + m.reward, 0));
  }, [bagLoaded, today, history, claimChallenge]);
  useEffect(() => {
    if (!missedCoins) return;
    const t = window.setTimeout(() => setMissedCoins(0), 5000);
    return () => window.clearTimeout(t);
  }, [missedCoins]);

  // An interrupted solo round shows as a resume banner above the menu. The Daily is
  // deliberately excluded — it's one-and-done, so exiting it means starting over.
  const resumeBanner = resumeRound && resumeRound.mode !== "daily" ? resumeRound : null;
  const menuTopMargin = challenge || resumeBanner ? "mt-3" : "mt-4";

  // Per-venue best scores for the standalone pro-tour courses (keyed by seed).
  const [tourBests, setTourBests] = useState<Record<number, number>>({});
  // Tour Passport: courses with a gold stamp, the panel, the results line.
  const [goldStamps, setGoldStamps] = useState<number[]>([]);
  const [passportOpen, setPassportOpen] = useState(false);
  const [proTourInitial, setProTourInitial] = useState<{ stop: number; courseId: string } | null>(null);
  const [finalPassport, setFinalPassport] = useState<string | null>(null);
  useEffect(() => { if (passportOpen) track("passport_open"); }, [passportOpen]);
  const passportT = useMemo(() => passportTotals(passportCells(tourBests, goldStamps)), [tourBests, goldStamps]);
  // Pays the milestones these totals reach, once each, and returns the new ones.
  const grantPassport = useCallback((t: PassportTotals) => {
    const fresh = newPassportRewards(t, ownedRef.current);
    if (!fresh.length) return fresh;
    grantOwned(fresh.map((r) => r.key));
    fresh.forEach((r) => track("passport_reward", { tier: r.tier }));
    return fresh;
  }, [grantOwned]);
  // Bests from before the Passport (or from another device) pay on load.
  useEffect(() => { if (bagLoaded) grantPassport(passportT); }, [bagLoaded, passportT, grantPassport]);
  const [tournBests, setTournBests] = useState<Record<string, number>>({}); // best finishing place per tournament id

  // Read all persisted progress from localStorage into state/refs. Runs once on
  // mount and again after a cloud sync overwrites localStorage.
  const loadLocal = useCallback(() => {
    try {
      const best = localStorage.getItem(BEST_KEY);
      setBestScore(best && Number.isFinite(Number(best)) ? Number(best) : null);
      const wBest = localStorage.getItem(WBEST_KEY);
      setWinthropBest(wBest && Number.isFinite(Number(wBest)) ? Number(wBest) : null);
      const oBest = localStorage.getItem(OBEST_KEY);
      setOlympusBest(oBest && Number.isFinite(Number(oBest)) ? Number(oBest) : null);

      const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
      if (s.throwStyle === "BH" || s.throwStyle === "FH") { setDefaultThrowStyle(s.throwStyle); setThrowStyle(s.throwStyle); }
      if (s.release === "hyzer" || s.release === "flat" || s.release === "anny") { setDefaultRelease(s.release); setRelease(s.release); }
      if (typeof s.musicVolume === "number") setMusicVolume(s.musicVolume);
      if (typeof s.leftHanded === "boolean") setLeftHanded(s.leftHanded);
      if (typeof s.showGhost === "boolean") setShowGhost(s.showGhost);
      if (typeof s.muted === "boolean") setMuted(s.muted);

      const hb = JSON.parse(localStorage.getItem(HOLEBEST_KEY) || "null");
      holeBestRef.current = Array(18).fill(null).map((_, i) => (Array.isArray(hb) && typeof hb[i] === "number" ? hb[i] : null));
      const ach = JSON.parse(localStorage.getItem(ACH_KEY) || "[]");
      if (Array.isArray(ach)) { unlockedRef.current = ach; setUnlocked(ach); }
      setShotTotal(totalShotStars(readShotStars()));
      const hist = JSON.parse(localStorage.getItem(HIST_KEY) || "[]");
      if (Array.isArray(hist)) {
        const rounds = Math.max(hist.length, readLifetime()?.rounds ?? 0); // all-time: history keeps only the last 100
        roundsPlayedRef.current = rounds; setRoundsPlayed(rounds); setHistory(hist); setNewPlayer(hist.length === 0);
      }
      const tourn = JSON.parse(localStorage.getItem(TOURN_KEY) || "null");
      if (tourn && typeof tourn.id === "string" && tournDef(tourn.id) && Array.isArray(tourn.myTotals)) setTournament(tourn);
      setResumeRound(readResume());
      // Load all career save slots (migrating a legacy single career into slot 0).
      const slotsRaw = JSON.parse(localStorage.getItem(CAREERS_KEY) || "null");
      const legacyCar = JSON.parse(localStorage.getItem(CAREER_KEY) || "null");
      const rawSlots: unknown[] = Array.isArray(slotsRaw) ? slotsRaw : (legacyCar ? [legacyCar] : []);
      const loadedCareers = Array.from({ length: CAREER_SLOTS }, (_, i) => {
        const c = rawSlots[i] as Career | null;
        return c && c.v === 1 && c.skills ? normalizeCareer(c) : null;
      });
      careersRef.current = loadedCareers; setCareers(loadedCareers);
      // A cloud merge can move the open career to another slot: follow it, or its next save lands on the one that took its place.
      // If the merge removed it, or filled the empty slot a new one was about to start in, back to the slot picker.
      const slot = careerSlotRef.current, open = careerRef.current;
      const openAt = open ? loadedCareers.findIndex((c) => c?.seed === open.seed) : slot != null && !loadedCareers[slot] ? slot : -1;
      if (openAt >= 0) {
        careerSlotRef.current = openAt; careerRef.current = loadedCareers[openAt];
        setCareerSlot(openAt); setCareer(loadedCareers[openAt]);
      } else if (slot != null) leaveCareer();
      // One-time: course backgrounds are now fixed per course, so ground themes are
      // no longer purchasable. Refund coins spent on any owned ones and drop them
      // from the owned set (guarded so it runs exactly once).
      try {
        if (!localStorage.getItem("discgolf.groundrefund.v1")) {
          const ownRaw = JSON.parse(localStorage.getItem(OWNED_KEY) || "[]");
          if (Array.isArray(ownRaw)) {
            let refund = 0;
            const kept = ownRaw.filter((k) => {
              const t = GROUND_THEMES.find((g) => cosmeticOwnKey(COSMETIC_PREFIX.ground, g.key) === k);
              if (t) { refund += t.price; return false; }
              return true;
            });
            if (kept.length !== ownRaw.length) localStorage.setItem(OWNED_KEY, JSON.stringify(kept));
            if (refund > 0) localStorage.setItem(COINS_KEY, String((Number(localStorage.getItem(COINS_KEY)) || 0) + refund));
          }
          localStorage.setItem("discgolf.groundrefund.v1", "1");
        }
      } catch { /* ignore */ }
      const coinRaw = localStorage.getItem(COINS_KEY);
      const co = coinRaw != null && Number.isFinite(Number(coinRaw)) ? Number(coinRaw) : 0;
      coinsRef.current = co; setCoins(co);
      // Earned/spent back the balance; legacy saves without them treat the
      // current balance as "earned" so balance = earned − spent still holds.
      const ceRaw = localStorage.getItem(COINSEARNED_KEY);
      coinsEarnedRef.current = ceRaw != null && Number.isFinite(Number(ceRaw)) ? Number(ceRaw) : co;
      const csRaw = localStorage.getItem(COINSSPENT_KEY);
      coinsSpentRef.current = csRaw != null && Number.isFinite(Number(csRaw)) ? Number(csRaw) : 0;
      dailyRef.current = JSON.parse(localStorage.getItem(DAILY_KEY) || "null"); setDaily(dailyRef.current);
      masteryRef.current = readMastery(); setMastery(masteryRef.current);
      const ds = JSON.parse(localStorage.getItem(DAILYSTARS_KEY) || "{}");
      setDayStars(ds && typeof ds === "object" ? ds : {});
      const dbs = JSON.parse(localStorage.getItem(DAILYBEST_KEY) || "{}");
      setDayBests(dbs && typeof dbs === "object" ? dbs : {});
      streakRef.current = normalizeStreak(JSON.parse(localStorage.getItem(STREAK_KEY) || "null")); setStreakState(streakRef.current);
      setBoardChoice(readBoardChoice(localStorage));
      ownedRef.current = dropOldClaims(JSON.parse(localStorage.getItem(OWNED_KEY) || "[]")); setOwned(ownedRef.current);
      const prof = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null");
      if (prof && typeof prof === "object") {
        setProfile({
          name: typeof prof.name === "string" ? prof.name : "",
          avatar: typeof prof.avatar === "string" ? prof.avatar : DEFAULT_AVATAR,
          trail: typeof prof.trail === "string" ? prof.trail : DEFAULT_TRAIL,
          discSkin: typeof prof.discSkin === "string" ? prof.discSkin : DEFAULT_DISC_SKIN,
          basketSkin: typeof prof.basketSkin === "string" ? prof.basketSkin : DEFAULT_BASKET_SKIN,
          aimStyle: typeof prof.aimStyle === "string" ? prof.aimStyle : DEFAULT_AIM_STYLE,
          groundTheme: typeof prof.groundTheme === "string" ? prof.groundTheme : DEFAULT_GROUND_THEME,
          celebration: typeof prof.celebration === "string" ? prof.celebration : DEFAULT_CELEBRATION,
        });
      }
      const rk = JSON.parse(localStorage.getItem(RANKED_KEY) || "null");
      // Roll Ranked into the current monthly season — resets the ladder + redoes
      // placement when the month turns over, remembering last season's finish.
      const rankedMonth = centralMonth(Date.now());
      const { state: st, reward: seasonReward } = rolloverSeason(rk && typeof rk === "object" ? rk : null, rankedMonth);
      rankedRef.current = st; setRanked(st);
      if (!rk || rk.season !== rankedMonth) { try { localStorage.setItem(RANKED_KEY, JSON.stringify(st)); } catch { /* ignore */ } }
      // Placement dot colors track the current run; a rollover that wiped
      // placement clears them, otherwise restore where the run left off.
      const pm = st.placeEstimates.length === 0 ? [null, null, null] : readPlaceMarks();
      placeMarksRef.current = pm; setPlaceMarks(pm);
      if (st.placeEstimates.length === 0) { try { localStorage.setItem(PLACEMARKS_KEY, JSON.stringify(pm)); } catch { /* ignore */ } }
      // A season just ended → pay out the gold and show the season-end card.
      if (seasonReward) { addCoins(seasonReward.coins); setSeasonReward(seasonReward); }
      setTourBests(readTourBests());
      setGoldStamps(readGoldStamps());
      const tnb = JSON.parse(localStorage.getItem(TOURNBEST_KEY) || "{}");
      if (tnb && typeof tnb === "object") setTournBests(tnb);
      const sb = JSON.parse(localStorage.getItem(BAG_KEY) || "[]");
      if (Array.isArray(sb)) { bagRef.current = sb; setBag(sb); }
      const ss = JSON.parse(localStorage.getItem(BAGSEEN_KEY) || "[]");
      if (Array.isArray(ss)) setBagSeen(ss);
      const lr = localStorage.getItem(LEVELREWARD_KEY);
      setLevelRewarded(lr != null && Number.isFinite(Number(lr)) ? Number(lr) : null);
    } catch {
      /* ignore */
    }
    setBagLoaded(true); // let the bag-reconcile effect run now that storage is read
  }, [addCoins, leaveCareer]);

  // Snapshot / clear the resumable solo round. The Daily is one-and-done: exit it and
  // you start over, so it is never snapshotted. Rounds that aren't kept leave the kept one alone.
  const keepsRound = useCallback((g: GameState) =>
    !(g.replay || g.mode === "daily" || g.mode === "ranked" || g.practice || g.online || g.career || tournamentPlayRef.current || challengePlayRef.current || careerPlayRef.current), []);
  const persistResume = useCallback((g: GameState) => {
    if (!keepsRound(g)) return;
    const scores = g.scores.slice(0, g.holeIndex + 1).map((n) => n ?? 0);
    writeResume({
      v: 1, mode: g.mode, seed: g.seed, scores,
      paths: padHoles([...g.roundPaths, g.shotPaths], scores.length),
      discs: padHoles([...g.roundDiscs, g.shotDiscs], scores.length),
    });
  }, [keepsRound]);
  const clearResume = useCallback(() => {
    setResumeRound(null);
    try { localStorage.removeItem(RESUME_KEY); } catch { /* ignore */ }
  }, []);

  // Load once after mount (keeps SSR/CSR markup identical).
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => { loadLocal(); }, [loadLocal]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // ── Optional login + cloud progress (Supabase, the arcade_progress table) ──
  // Loaded after first paint so supabase-js stays out of the initial bundle; null until then (and when unconfigured or offline).
  const [supa, setSupa] = useState<SupabaseClient | null>(null);
  useEffect(() => {
    let on = true;
    import("@/lib/supabase/browser").then((m) => { if (on) setSupa(m.getSupabase()); }).catch(() => { /* stay local-only */ });
    return () => { on = false; };
  }, []);
  // Guest-first: open straight to the title menu (no login gate).
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setScreen((s) => (s === "landing" ? "title" : s));
    setEntryResolved(true);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */
  const [user, setUser] = useState<{ id: string; email: string } | null>(null);
  const userRef = useRef<{ id: string; email: string } | null>(null);
  useEffect(() => { userRef.current = user; }, [user]);
  // The signed-in session's access token, for posting scores under the account.
  const sessionToken = useCallback(async () => {
    try { return (await supa?.auth.getSession())?.data.session?.access_token ?? null; } catch { return null; }
  }, [supa]);
  const [authOpen, setAuthOpen] = useState(false);
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authErr, setAuthErr] = useState<string | null>(null);
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [recovering, setRecovering] = useState(false); // arrived via a password-reset link → set a new password
  // A failed email link (expired or already-used reset/confirmation) bounces back
  // here with the error in the URL hash. Surface it in the auth panel — silently
  // landing on the title screen reads as "the link did nothing".
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (typeof location === "undefined" || !location.hash.includes("error")) return;
    const h = new URLSearchParams(location.hash.slice(1));
    const desc = h.get("error_description") || h.get("error");
    if (!desc) return;
    setAuthErr(h.get("error_code") === "otp_expired"
      ? "That email link has expired. Enter your email and tap Forgot password to get a fresh one."
      : desc);
    setAuthMsg(null);
    setScreen("title");
    setAuthOpen(true);
    window.history.replaceState(null, "", location.pathname + location.search); // strip the error from the URL
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Push this device's progress to the signed-in user's row, merging the row in
  // first until that has worked once (lib/progress-sync). (Previously stored in
  // auth user_metadata, but that bloated the session JWT — which the cookie-based
  // sister apps store in a cookie — past Vercel's request-header limit.)
  const mergedForRef = useRef<string | null>(null); // user id whose cloud row is merged into this device
  const pushCloud = useCallback(async () => (supa ? syncProgress(supa, mergedForRef, loadLocal) : false), [supa, loadLocal]);

  // Debounced cloud save (called after rounds, hole bests, settings changes).
  const saveProgress = useCallback(() => {
    if (!supa || !user) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => { void pushCloud(); }, 1200);
  }, [supa, user, pushCloud]);

  // Flush any pending save the moment the app is backgrounded or closed, so the
  // last change (a finished career round, a new best, a purchase) is never lost
  // to the 1.2s debounce when you swipe the PWA away or switch tabs.
  useEffect(() => {
    if (!supa || !user) return;
    const flush = () => {
      if (saveTimer.current) { clearTimeout(saveTimer.current); saveTimer.current = null; }
      void pushCloud();
    };
    const onVis = () => { if (document.visibilityState === "hidden") flush(); };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", flush);
    return () => { document.removeEventListener("visibilitychange", onVis); window.removeEventListener("pagehide", flush); };
  }, [supa, user, pushCloud]);

  // On sign-in (and at startup if already signed in), merge cloud progress with
  // local so nothing is lost, then write the union back.
  useEffect(() => {
    if (!supa) return;
    let active = true;
    const onSession = async (sessUser: { id: string; email?: string } | null) => {
      if (!active) return;
      if (!sessUser) { setUser(null); return; }
      setUser({ id: sessUser.id, email: sessUser.email ?? "player" });
      mergedForRef.current = null; // merge again: another device may have saved since
      await pushCloud();
    };
    const { data: sub } = supa.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        // Arrived from a reset-password email link: sign them in, then prompt for
        // a new password.
        void onSession(session?.user ?? null);
        setRecovering(true); setAuthErr(null); setAuthMsg(null); setScreen("title"); setAuthOpen(true);
      } else if (event === "INITIAL_SESSION" || event === "SIGNED_IN") void onSession(session?.user ?? null);
      else if (event === "SIGNED_OUT") setUser(null);
      // ignore TOKEN_REFRESHED / USER_UPDATED to avoid update loops
    });
    return () => { active = false; sub.subscription.unsubscribe(); };
  }, [supa, pushCloud]);

  // Progress carried over from the old `*.vercel.app` link arrives as a URL token
  // (see lib/discgolf/transfer). Merge it loss-free into this domain's progress —
  // same merge the cloud sign-in uses — then strip the token and confirm.
  const [transferred, setTransferred] = useState(false);
  const [legacyHost, setLegacyHost] = useState(false); // on the old vercel.app link → offer to move progress
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setLegacyHost(isLegacyHost());
    const incoming = readTransferToken();
    if (!incoming) return;
    clearTransferToken();
    applyProgress(mergeProgress(readLocalProgress(), incoming));
    loadLocal();
    void pushCloud(); // if also signed in, push the union to the cloud
    setTransferred(true);
  }, [loadLocal, pushCloud]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const signIn = useCallback(async () => {
    if (!supa) return;
    setAuthBusy(true); setAuthErr(null); setAuthMsg(null);
    const { error } = await supa.auth.signInWithPassword({ email: authEmail.trim(), password: authPassword });
    if (error) setAuthErr(error.message);
    else { setAuthOpen(false); setAuthPassword(""); }
    setAuthBusy(false);
  }, [supa, authEmail, authPassword, setAuthErr, setAuthMsg, setAuthOpen, setAuthPassword]); // setters listed so the React Compiler can keep this memo (stable at runtime)

  const signUp = useCallback(async () => {
    if (!supa) return;
    setAuthBusy(true); setAuthErr(null); setAuthMsg(null);
    const { data, error } = await supa.auth.signUp({
      email: authEmail.trim(),
      password: authPassword,
      options: { emailRedirectTo: typeof location !== "undefined" ? location.origin : undefined },
    });
    if (error) setAuthErr(error.message);
    // An already-registered email comes back as a FAKE user with no identities
    // (Supabase hides account existence) — and no email is sent. Saying "check
    // your email" would strand them waiting for mail that never comes.
    else if (data.user && !data.session && (data.user.identities?.length ?? 0) === 0)
      setAuthErr("An account with this email already exists — log in instead, or tap Forgot password.");
    else if (!data.session) setAuthMsg("Account created! Check your email for a confirmation link to finish signing in.");
    else { setAuthOpen(false); setAuthPassword(""); }
    setAuthBusy(false);
  }, [supa, authEmail, authPassword, setAuthErr, setAuthMsg, setAuthOpen, setAuthPassword]); // setters listed so the React Compiler can keep this memo (stable at runtime)

  // Send a password-reset link to the entered email.
  const resetPassword = useCallback(async () => {
    if (!supa) return;
    const email = authEmail.trim();
    if (!email) { setAuthErr("Enter your email above first, then tap Forgot password."); return; }
    setAuthBusy(true); setAuthErr(null); setAuthMsg(null);
    const { error } = await supa.auth.resetPasswordForEmail(email, { redirectTo: typeof location !== "undefined" ? location.origin : undefined });
    if (error) setAuthErr(error.message);
    // Supabase reports success even when no account matches (so email addresses
    // can't be probed), so phrase it conditionally — a wrong address otherwise
    // sends people hunting for an email that will never come.
    else setAuthMsg(`If an account exists for ${email}, a reset link is on its way. No email? Check spam, and make sure that's the address you signed up with.`);
    setAuthBusy(false);
  }, [supa, authEmail, setAuthErr, setAuthMsg]); // setters listed so the React Compiler can keep this memo (stable at runtime)

  // Set a new password (after following the reset link → PASSWORD_RECOVERY).
  const updatePassword = useCallback(async () => {
    if (!supa) return;
    if (authPassword.length < 6) { setAuthErr("Password must be at least 6 characters."); return; }
    setAuthBusy(true); setAuthErr(null); setAuthMsg(null);
    const { error } = await supa.auth.updateUser({ password: authPassword });
    if (error) setAuthErr(error.message);
    else { setRecovering(false); setAuthPassword(""); setAuthOpen(false); }
    setAuthBusy(false);
  }, [supa, authPassword, setAuthErr, setAuthMsg, setRecovering, setAuthPassword, setAuthOpen]); // setters listed so the React Compiler can keep this memo (stable at runtime)

  const signOut = useCallback(async () => {
    if (!supa) return;
    if (saveTimer.current) clearTimeout(saveTimer.current); // the push below covers it
    if (!(await saveAndSignOut(supa, mergedForRef, loadLocal))) {
      setProfileOpen(false); setAuthMsg(null); setAuthOpen(true);
      setAuthErr("Couldn't finish logging out, so your progress is still on this device. Check your connection and try again.");
      return;
    }
    setUser(null);
    // Leaving the account wipes THIS DEVICE'S copy so the next guest session or
    // sign-up starts a fresh account (the cloud keeps the signed-out account's
    // data — logging back in restores it). Device settings are kept. Reload so
    // every in-memory value resets cleanly and we land on the menu as a guest.
    try {
      localStorage.removeItem(ENTRY_KEY);
      [RESUME_KEY, TOURN_KEY, TOURNBEST_KEY].forEach((k) => localStorage.removeItem(k));
    } catch { /* ignore */ }
    clearLocalProgress();
    if (typeof location !== "undefined") location.reload();
  }, [supa, loadLocal, setAuthErr, setAuthMsg, setAuthOpen]);

  // Open the sign-in panel (from the "Sign in to sync" chip or the profile).
  const openSignIn = useCallback(() => {
    setAuthErr(null); setAuthMsg(null); setAuthOpen(true);
  }, [setAuthErr, setAuthMsg, setAuthOpen]); // setters listed so the React Compiler can keep this memo (stable at runtime)

  // Persist settings + push the music volume to the live engine.
  useEffect(() => {
    audioRef.current?.setMusicVolume(musicVolume);
    if (!bagLoaded) return; // storage not read yet: these are still the defaults
    if (writeSettings({ throwStyle: defaultThrowStyle, release: defaultRelease, musicVolume, leftHanded, showGhost, muted })) touchPrefs();
    saveProgress();
  }, [bagLoaded, defaultThrowStyle, defaultRelease, musicVolume, leftHanded, showGhost, muted, saveProgress]);

  // Each hole tees off with your DEFAULT shot shape. In-round stance/angle tweaks
  // last only for the hole you're on — reaching the next tee (the screen returns to
  // "playing") snaps the shape back to your saved default, mirroring how the
  // auto-caddie re-clubs the disc for every lie.
  useEffect(() => {
    if (screen !== "playing") return;
    throwStyleRef.current = defaultThrowStyleRef.current;
    releaseRef.current = defaultReleaseRef.current;
    setThrowStyle(defaultThrowStyleRef.current);
    setRelease(defaultReleaseRef.current);
  }, [screen]);

  // Sync the career save to the cloud whenever it changes (debounced; no-op
  // when signed out). localStorage is already written by saveCareer.
  // Sync to the cloud whenever any career slot changes (skip the initial hydration
  // so we don't push an empty array before the saved slots have loaded).
  const careersHydrated = useRef(false);
  useEffect(() => {
    if (!careersHydrated.current) { careersHydrated.current = true; return; }
    saveProgress();
  }, [careers, saveProgress]);
  // Sync coins + daily-reward + owned items + profile + ranked to the cloud on change.
  useEffect(() => { saveProgress(); }, [coins, daily, owned, profile, ranked, bag, bagSeen, levelRewarded, saveProgress]);

  const syncHud = useCallback(() => {
    const g = stateRef.current;
    if (!g) return;
    const hole = g.roundHoles[g.holeIndex];
    setHud({
      hole: g.holeIndex + 1, par: hole.par, throws: g.throws, holes: g.roundHoles.length,
      practiceHole: g.practice ? g.practiceHole : undefined,
      scores: g.roundHoles.map((_, i) => (typeof g.scores[i] === "number" ? g.scores[i] : null)),
      pars: g.roundHoles.map((h) => h.par),
      // For the desktop side column (same numbers the canvas HUD draws).
      pinFt: g.phase === "holed" ? 0 : pxToFeet(distBetween(g.rest, hole.basket)),
      holeFt: hole.bookFt ?? pxToFeet(distBetween(hole.tee, hole.basket)), // real courses show the book length
      course: g.mode === "tour" ? proTourCourseBySeed(g.seed)?.course.name : undefined,
      windMph: Math.round(((hole.windMag ?? 0) / 0.018) * 15),
      windAng: Math.atan2(hole.wind?.y ?? 0, hole.wind?.x ?? 0),
      menu: roundMenu(),
    });
  }, [roundMenu]);

  // Auto-caddie: equip the disc the current lie calls for — a straight driver
  // off the tee, a midrange/putter as the basket gets close. The player can
  // still switch by hand for any shot. Skipped during the putt/target minis.
  const equipForLie = useCallback(() => {
    const g = stateRef.current;
    if (!g || g.mini) return;
    const hole = g.roundHoles[g.holeIndex];
    // Club for the lie: distance to the basket, the slope AT this lie, and the
    // wind along the shot (headwind → club up, tailwind → club down).
    const i = autoDiscIndex(distBetween(g.rest, hole.basket), activeBagRef.current, elevAt(hole, g.rest.y), windAlong(hole, g.rest));
    g.discIndex = i;
    discIndexRef.current = i;
    setDiscIndex(i);
    // A tree you've come to rest right behind is "ghosted": you throw through it
    // (real-life gap past the trunk), and it's drawn translucent so you can see.
    g.ghostTrees = treesAtLie(hole, g.rest.x, g.rest.y);
    const tee = isTeeLie(hole, g.rest);
    offerTip(lieTips({ firstTee: tee && g.holeIndex === 0, tee, windAlong: windAlong(hole, g.rest), distFt: pxToFeet(distBetween(g.rest, hole.basket)) }));
  }, [offerTip]);

  // Auto-caddie for the practice minis (putting / accuracy): equip the disc the
  // station's distance calls for and reflect it everywhere — the game state the
  // throw reads (g.discIndex / discIndexRef) AND the React state the UI shows, so
  // the disc on screen always matches the one that flies. (equipForLie bails out
  // during minis; this is its mini-specific counterpart, run from a fresh tee.)
  const equipForMini = useCallback((g: GameState, hole: Hole) => {
    const i = autoDiscIndex(distBetween(g.rest, hole.basket), activeBagRef.current, elevAt(hole, g.rest.y), windAlong(hole, g.rest));
    g.discIndex = i;
    discIndexRef.current = i;
    setDiscIndex(i);
  }, []);

  const startGame = useCallback((mode?: Mode, seedOverride?: number) => {
    // "tour" only exists inside Career events — never fall back to it for a
    // plain title-screen round (default to Glendoveer instead).
    const m = mode ?? (modeRef.current === "tour" ? "course" : modeRef.current);
    modeRef.current = m;
    track("round_start", { mode: m });
    if (!audioRef.current) {
      audioRef.current = new AudioEngine();
      audioRef.current.setMusicVolume(musicVolume);
    }
    audioRef.current.resume();
    audioRef.current.setMuted(muted);
    audioRef.current.startMusic();
    challengePlayRef.current = false; // the challenge button re-arms this after calling
    tournamentPlayRef.current = false; // ditto for the tournament launcher
    careerPlayRef.current = false;
    rankedPlayRef.current = false; // ranked uses its own launcher (startRankedRound)
    ghostsRef.current = null; // cached per hole number: the last event's rivals would play this hole 1
    const seed = seedOverride ?? (m === "daily" ? dailySeed() : (Math.random() * 1e9) | 0);
    const roundHoles = buildRound(seed, m);
    const discIndex = validDiscIndex(discIndexRef.current, bagRef.current);
    discIndexRef.current = discIndex;
    setDiscIndex(discIndex);
    stateRef.current = {
      holeIndex: 0, scores: [], discIndex, roundPaths: [], roundDiscs: [],
      mode: m, skill: IDENTITY_MODS, seed, roundHoles, ...freshHole(roundHoles[0]),
    };
    // Load this course's best-round ghost (drawn as faint gold lines).
    ghostRef.current = readGhost(m, seed);
    setSaved(false); setPostStatus(null);
    setSaveErr(null);
    setIsNewBest(false);
    setNewAchievements([]);
    setHoleBestNote(null);
    setOnlineView(null);
    setSettingsOpen(false);
    setScreen("playing");
    syncHud();
  }, [muted, musicVolume, syncHud]);

  // Start the next unplayed round of a tournament. Tournaments are played straight
  // through — there's no save-and-continue; you finish the event in one sitting or
  // abandon it (see the abandon-on-leave effect below).
  const playTournamentRound = useCallback((t: Tournament) => {
    const def = tournDef(t.id);
    if (!def) return;
    const rd = def.rounds[t.myTotals.length];
    if (!rd) return;
    setTournamentOpen(false);
    // Tour rounds play their fixed venue seed; Glendoveer/Winthrop get a per-round
    // seed so each round's pins/wind differ.
    const seed = rd.seed ?? ((t.seed + t.myTotals.length * 1013904223) | 0);
    startGame(rd.mode, seed);
    tournamentPlayRef.current = true;
    syncHud(); // startGame synced before the flag was set: no Restart in the desktop menu
  }, [startGame, syncHud]);

  // Leaving a tournament before it's finished abandons it: the moment we're back on
  // the title with an unfinished event in hand (Home from the results, quitting a
  // round, or a reload that restored one), drop it. So you either play the whole
  // tournament through or forfeit — never resume a half-finished one.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (screen === "title" && tournament && !tournament.finished) saveTournament(null);
  }, [screen, tournament, saveTournament]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Play a ranked round: a FRESH course every time, against an AI field whose
  // strength scales with your tier, with live standings + ghost racers on-course
  // (placement drives your RP). Its own launcher so it can wire up the field; play
  // as many as you like.
  const startRankedRound = useCallback(() => {
    if (!audioRef.current) {
      audioRef.current = new AudioEngine();
      audioRef.current.setMusicVolume(musicVolume);
    }
    audioRef.current.resume();
    audioRef.current.setMuted(muted);
    audioRef.current.startMusic();
    challengePlayRef.current = false;
    tournamentPlayRef.current = false;
    careerPlayRef.current = false;
    rankedPlayRef.current = true;
    modeRef.current = "ranked";
    // Catch a month rollover that happened since load (e.g. the app stayed open
    // across midnight on the 1st) so this round counts in the right season.
    {
      const month = centralMonth(Date.now());
      if ((rankedRef.current?.season ?? 0) !== month) {
        const { state: rolled, reward } = rolloverSeason(rankedRef.current, month);
        rankedRef.current = rolled; setRanked(rolled);
        try { localStorage.setItem(RANKED_KEY, JSON.stringify(rolled)); } catch { /* ignore */ }
        if (reward) { addCoins(reward.coins); setSeasonReward(reward); }
      }
    }
    const seed = (Math.random() * 1e9) | 0; // a brand-new course each round
    const roundHoles = buildRound(seed, "ranked");
    // Your first rounds are placement. Round 1 is a fixed SILVER-level field; each
    // later placement round re-centers on your PROJECTED division (its tier mean
    // ±14) — beat them and the next field is harder, lose and it's easier. After
    // you're placed, the field scales to your tier as usual.
    const rk = rankedRef.current;
    if (rk?.placed) {
      rankedFieldRef.current = rankedFieldForRound(seed, rankedFieldMean(rk.rp), RANKED_FIELD, roundHoles);
    } else {
      const done = rk?.placeEstimates?.length ?? 0;
      const mean = rankedFieldMean(done === 0 ? PLACEMENT_START_RP : (rk?.rp ?? 0)); // round 1 = Silver, then your projection
      const span: [number, number] = [mean - 14, mean + 14];
      rankedPlaceSpanRef.current = span;
      rankedFieldRef.current = rankedPlacementField(seed, RANKED_FIELD, roundHoles, span[0], span[1]);
    }
    ghostsRef.current = null;
    const discIndex = validDiscIndex(discIndexRef.current, bagRef.current);
    discIndexRef.current = discIndex;
    setDiscIndex(discIndex);
    stateRef.current = {
      holeIndex: 0, scores: [], discIndex, roundPaths: [], roundDiscs: [],
      mode: "ranked", skill: IDENTITY_MODS, seed, roundHoles, ...freshHole(roundHoles[0]),
    };
    ghostRef.current = null;
    setSaved(false); setPostStatus(null);
    setSaveErr(null);
    setIsNewBest(false);
    setNewAchievements([]);
    setHoleBestNote(null);
    setOnlineView(null);
    setTournLiveView(null); // clear any prior round's live board until the first hole completes
    setSettingsOpen(false);
    setRankedOpen(false);
    setScreen("playing");
    syncHud();
  }, [muted, musicVolume, syncHud, addCoins]);

  // ── Career handlers ──

  // Play a Career event as a real round, with your skills bending the flight.
  const startCareerEvent = useCallback((c: Career, ev: CareerEvent) => {
    modeRef.current = ev.mode;
    if (!audioRef.current) {
      audioRef.current = new AudioEngine();
      audioRef.current.setMusicVolume(musicVolume);
    }
    audioRef.current.resume();
    audioRef.current.setMuted(muted);
    audioRef.current.startMusic();
    challengePlayRef.current = false;
    tournamentPlayRef.current = false;
    careerPlayRef.current = true;
    rankedPlayRef.current = false;
    ghostsRef.current = null;
    careerEventRef.current = ev;
    // Deterministic seed per (career, event) so a replay plays the same course.
    // Tour events carry their own course seed (it also drives the venue + par).
    let seed = ev.seed;
    if (seed == null) {
      let h = c.seed >>> 0;
      for (let i = 0; i < ev.id.length; i++) h = (Math.imul(h, 31) + ev.id.charCodeAt(i)) >>> 0;
      seed = h | 0;
    }
    // Early-career courses play short so you can compete without a distance driver.
    const roundHoles = buildRound(seed, ev.mode, careerHoleLenScale(c));
    // The field reacts to this course's wind/slope/hazards (card + live board).
    careerFieldRef.current = careerFieldForRound(c, ev, roundHoles);
    // Career carries its OWN bag (its separate disc collection), not your account bag.
    const careerBag = c.bag.length ? c.bag : ["aviar", "buzzz", "teebird"];
    activeBagRef.current = careerBag;
    setActiveBag(careerBag);
    applyCareerLook(c.look ?? DEFAULT_CAREER_LOOK); // wear the career's bought cosmetics
    const discIndex = validDiscIndex(discIndexRef.current, careerBag);
    discIndexRef.current = discIndex;
    setDiscIndex(discIndex);
    stateRef.current = {
      holeIndex: 0, scores: [], discIndex, roundPaths: [], roundDiscs: [],
      mode: ev.mode, skill: skillMods(c.skills),
      career: { eventId: ev.id, eventName: ev.name, venue: ev.venue, character: ev.character, emoji: ev.emoji },
      lenScale: careerHoleLenScale(c),
      seed, roundHoles, ...freshHole(roundHoles[0]),
    };
    ghostRef.current = null;
    setSaved(false); setPostStatus(null);
    setSaveErr(null);
    setIsNewBest(false);
    setNewAchievements([]);
    setHoleBestNote(null);
    setOnlineView(null);
    setCareerOpen(false);
    setScreen("playing");
    syncHud();
  }, [muted, musicVolume, syncHud, applyCareerLook]);

  // Simulate an event instantly from your skills, record it, and stay in the hub.
  const simCareerEvent = useCallback((ev: CareerEvent) => {
    const c = careerRef.current;
    if (!c) return;
    const { score } = simEvent(c, ev);
    const { career: nc, result } = recordResult(c, ev, score, false);
    saveCareer(nc);
    setCareerLastResult(result);
    setCareerCoins(0); // simmed rounds pay no account coins
  }, [saveCareer]);

  const lastAdvanceRef = useRef(0);
  const advanceCareerSeason = useCallback((alloc: Partial<CareerSkills>) => {
    const c = careerRef.current;
    // Most seasons have no wrap-up card, so the button stays under the finger: a
    // double tap would skip the whole next season.
    if (!c || Date.now() - lastAdvanceRef.current < 800) return;
    lastAdvanceRef.current = Date.now();
    const { career: nc, notes } = advanceSeason(c, alloc);
    saveCareer(nc);
    setCareerLastResult(null);
    setCareerNotes(notes);
  }, [saveCareer]);

  const startNewCareer = useCallback((name: string) => {
    saveCareer(newCareer(name, (Math.random() * 1e9) | 0));
    setCareerLastResult(null);
    setCareerNotes([]);
  }, [saveCareer]);

  // Resume an interrupted solo round: rebuild the exact holes from the seed and
  // jump to the next unplayed hole with the completed scores restored.
  const startResume = useCallback((snap: ResumeSnap) => {
    modeRef.current = snap.mode;
    if (!audioRef.current) {
      audioRef.current = new AudioEngine();
      audioRef.current.setMusicVolume(musicVolume);
    }
    audioRef.current.resume();
    audioRef.current.setMuted(muted);
    audioRef.current.startMusic();
    challengePlayRef.current = false;
    tournamentPlayRef.current = false;
    const roundHoles = buildRound(snap.seed, snap.mode);
    const holeIndex = Math.min(snap.scores.length, roundHoles.length - 1);
    const discIndex = validDiscIndex(discIndexRef.current, bagRef.current);
    discIndexRef.current = discIndex;
    setDiscIndex(discIndex);
    stateRef.current = {
      holeIndex, scores: snap.scores.slice(), discIndex, roundPaths: snap.paths?.slice() ?? [], roundDiscs: snap.discs?.slice() ?? [],
      mode: snap.mode, skill: IDENTITY_MODS, seed: snap.seed, roundHoles, ...freshHole(roundHoles[holeIndex]),
    };
    ghostRef.current = readGhost(snap.mode, snap.seed);
    setSaved(false); setPostStatus(null);
    setSaveErr(null);
    setIsNewBest(false);
    setNewAchievements([]);
    setHoleBestNote(null);
    setOnlineView(null);
    setSettingsOpen(false);
    setScreen("playing");
    syncHud();
  }, [muted, musicVolume, syncHud]);

  // Practice a single hole: same engine, but nothing counts (no bests,
  // history, achievements, or leaderboard) — pure reps.
  const startPractice = useCallback((m: Mode, holeIdx: number, seedOverride?: number, windMph: number | null = null, holeOverride?: Hole) => {
    practiceWindRef.current = windMph;
    modeRef.current = m;
    if (!audioRef.current) {
      audioRef.current = new AudioEngine();
      audioRef.current.setMusicVolume(musicVolume);
    }
    audioRef.current.resume();
    audioRef.current.setMuted(muted);
    audioRef.current.startMusic();
    challengePlayRef.current = false;
    // Tour venues are identified by their seed (the layout); Glendoveer/Winthrop
    // get a random seed for jittered pins.
    const seed = seedOverride ?? ((Math.random() * 1e9) | 0);
    const built = holeOverride ?? buildRound(seed, m)[holeIdx];
    const roundHoles = [windMph == null ? built : withWindMph(built, windMph)];
    const discIndex = validDiscIndex(discIndexRef.current, bagRef.current);
    discIndexRef.current = discIndex;
    setDiscIndex(discIndex);
    stateRef.current = {
      holeIndex: 0, scores: [], discIndex, roundPaths: [], roundDiscs: [],
      mode: m, skill: IDENTITY_MODS, seed, roundHoles, practice: true, practiceHole: holeIdx + 1, ...freshHole(roundHoles[0]),
    };
    ghostRef.current = null;
    setSaved(false); setPostStatus(null);
    setSaveErr(null);
    setIsNewBest(false);
    setNewAchievements([]);
    setHoleBestNote(null);
    setOnlineView(null);
    setSettingsOpen(false);
    setScreen("playing");
    syncHud();
  }, [muted, musicVolume, syncHud]);

  // The first-visit lesson: a practice hole (records nothing) with coach cards.
  const startTutorial = useCallback(() => {
    try { localStorage.setItem(TUTORIAL_SEEN_KEY, "1"); } catch { /* ignore */ }
    setTutorialOpen(false);
    startPractice("academy", 0, 0, null, tutorialHole());
    tutStepRef.current = 0;
    setTutStep(0);
  }, [startPractice]);
  // Brand-new signed-out visitors land in it (after loadLocal has read their rounds).
  // The seen flag (set on start) is the run-once guard; the timer lets a dev
  // StrictMode remount cancel the first try instead of closing its audio.
  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        if (shouldAutoStartTutorial({ seen: localStorage.getItem(TUTORIAL_SEEN_KEY) === "1", signedIn: hasAuthSession(localStorage), roundsPlayed: roundsPlayedRef.current, search: location.search, hash: location.hash })) startTutorial();
      } catch { /* no storage: skip the lesson */ }
    }, 0);
    return () => window.clearTimeout(id);
  }, [startTutorial]);

  // Putting / Target practice mini-game.
  const startMini = useCallback((kind: "putt" | "target" | "shot", station = 0) => {
    if (!audioRef.current) {
      audioRef.current = new AudioEngine();
      audioRef.current.setMusicVolume(musicVolume);
    }
    audioRef.current.resume();
    audioRef.current.setMuted(muted);
    audioRef.current.startMusic();
    challengePlayRef.current = false; tournamentPlayRef.current = false; careerPlayRef.current = false; rankedPlayRef.current = false;
    const hole = kind === "putt" ? puttHole(0) : kind === "shot" ? SHOTS[station].hole : targetHole(0);
    stateRef.current = {
      holeIndex: 0, scores: [], discIndex: 0, roundPaths: [], roundDiscs: [],
      mode: "course", skill: IDENTITY_MODS, seed: 0, roundHoles: [hole], practice: true,
      mini: { kind, station, makes: 0, best: 0, points: 0, attempts: 0, total: 10 },
      ...freshHole(hole),
    };
    if (stateRef.current) stateRef.current.phase = "aim"; // skip the fly-over intro
    if (stateRef.current) equipForMini(stateRef.current, hole); // right disc for the opening distance
    ghostRef.current = null;
    careerFieldRef.current = null;
    setMiniResult(null); setShotPlay(kind === "shot" ? { index: station } : null);
    setOnlineView(null); setSettingsOpen(false);
    setScreen("playing");
    syncHud();
  }, [muted, musicVolume, syncHud, equipForMini]);

  // Save the badges in `ids` that aren't earned yet, pay their one-time coins, and return them.
  const unlockBadges = useCallback((ids: string[]): Achievement[] => {
    const fresh = ACHIEVEMENTS.filter((a) => ids.includes(a.id) && !unlockedRef.current.includes(a.id));
    if (!fresh.length) return fresh;
    const all = [...unlockedRef.current, ...fresh.map((a) => a.id)];
    unlockedRef.current = all;
    setUnlocked(all);
    try { localStorage.setItem(ACH_KEY, JSON.stringify(all)); } catch { /* ignore */ }
    addCoins(achievementReward(fresh.map((a) => a.id)));
    return fresh;
  }, [addCoins]);

  // One Shot: keep the best stars; each new star pays once.
  const finishShot = useCallback((index: number, stars: number, ft: number, wet: boolean) => {
    const saved = readShotStars(), { id } = SHOTS[index], gained = Math.max(0, stars - (saved[id] ?? 0));
    const best = { ...saved, [id]: (saved[id] ?? 0) + gained };
    if (gained) {
      try { localStorage.setItem(SHOTSTARS_KEY, JSON.stringify(best)); } catch { /* ignore */ }
      setShotTotal(totalShotStars(best));
      addCoins(gained * COINS_PER_STAR);
    }
    const badges = unlockBadges(shotBadges(best)); // checked on a miss too: stars from before the badges still count
    if (gained || badges.length) saveProgress();
    const vs = dareRef.current?.index === index ? dareResult(dareRef.current, stars, ft) : null;
    if (vs?.done) clearDare();
    const now = dayNumber(Date.now()), today = index === shotOfDay(now) ? dayShotAfter(readDayShot(now), stars, ft) : null;
    if (today) try { localStorage.setItem(DAYSHOT_KEY, JSON.stringify(today)); } catch { /* ignore */ }
    setShotPlay({ index, result: { stars, ft, wet, coins: gained * COINS_PER_STAR, badges, dare: vs?.text, day: today ? dayShotLine(today) : undefined } });
  }, [addCoins, clearDare, saveProgress, unlockBadges]);

  // When a practice mini ends, post the result to its global board (putts made /
  // accuracy points), then load that board for the results card. Guests are
  // asked once for a name (or Skip, which posts nothing); signed-in players post
  // under their account. Re-runs each time a new result appears.
  const runMiniPost = useCallback(async (res: NonNullable<typeof miniResult>, choice: BoardChoice | null, isActive: () => boolean) => {
    const uid = userRef.current?.id; // who played it, even if they sign out while it posts
    let out: PostOutcome, unsent = false;
    try {
      out = await postMiniResult(res, { signedIn: !!uid, accountName: profileRef.current?.name ?? "", choice, getToken: sessionToken }, submitMiniScore);
      unsent = out.status === "error" && !out.reserved && !navigator.onLine;
    } catch { unsent = true; out = { status: "error", error: "Couldn't save the score — please try again.", reserved: false }; }
    // No connection: keep the score like a round's; the timed retry below posts it.
    const kept = unsent && queuePost(localStorage, { course: res.kind, strokes: -miniScore(res), uid, at: Date.now() });
    if (!isActive()) return;
    setMiniPost(kept ? { status: "queued", course: res.kind } : out);
    if (out.status === "ask" || (out.status === "error" && out.reserved)) {
      if (out.status === "error") { writeBoardChoice(localStorage, null); setBoardChoice(null); }
      setNamePrompt({ error: out.status === "error" ? out.error : null, resume: (c) => void runMiniPostRef.current(res, c, isActive) });
    }
    const lb = await getMiniLeaderboard(res.kind).catch(() => "failed" as const);
    if (!isActive()) return;
    setMiniBoard(lb);
  }, [sessionToken]);
  useEffect(() => { runMiniPostRef.current = runMiniPost; }, [runMiniPost]);
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!miniResult) { setMiniBoard(null); setMiniPost(null); return; }
    let active = true;
    setMiniBoard(null);
    setMiniPost(null);
    void runMiniPost(miniResult, readBoardChoice(localStorage), () => active);
    return () => { active = false; };
  }, [miniResult, runMiniPost]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // ── Online Friendly Challenge controller ──
  // Begin an online round (host on Start, everyone else on the "start"
  // broadcast). Same seed ⇒ identical holes; scores sync hole-by-hole.
  const beginOnlineRound = useCallback((start: StartSignal) => {
    const o = onlineRef.current;
    if (!o) return;
    // Ignore a start for a round we've already begun: peers re-broadcast "start"
    // to catch up late joiners, and that resend reaches everyone.
    if (isRepeatStart(onlineStartedRef.current, start)) return;
    onlineStartedRef.current = start;
    const { seed, mode: m } = start;
    setHadHost(true);
    if (lobbyTimerRef.current) { clearTimeout(lobbyTimerRef.current); lobbyTimerRef.current = null; }
    setLobbyError(null);
    modeRef.current = m;
    if (!audioRef.current) {
      audioRef.current = new AudioEngine();
      audioRef.current.setMusicVolume(musicVolume);
    }
    audioRef.current.resume();
    audioRef.current.setMuted(muted);
    audioRef.current.startMusic();
    challengePlayRef.current = false;
    tournamentPlayRef.current = false;
    const roundHoles = buildRound(seed, m);
    const discIndex = validDiscIndex(discIndexRef.current, bagRef.current);
    discIndexRef.current = discIndex;
    setDiscIndex(discIndex);
    const scores = lobbyCard(start); // back after a reload
    saveLobbyCard(start, scores);
    const mine: OnlineScore = { name: o.myName, scores, total: scores.reduce((a, b) => a + b, 0), thru: scores.length };
    if (mine.thru) void o.channel.send({ type: "broadcast", event: "score", payload: { id: o.myId, ...mine } });
    onlineScoresRef.current = { [o.myId]: mine };
    onlineHolesRef.current = roundHoles.length;
    waitingRef.current.clear();
    setLobbyPlayers((ps) => ps.map((p) => ({ ...p, waiting: false })));
    onlineGhostsRef.current = {}; // fresh round → clear any prior ghosts
    onlineGhostHoleRef.current = -1;
    setOnlineScores(onlineScoresRef.current);
    if (mine.thru >= roundHoles.length) return; // your round is in: wait in the lobby
    stateRef.current = {
      holeIndex: mine.thru, scores: [...scores], discIndex, roundPaths: [], roundDiscs: [],
      mode: m, skill: IDENTITY_MODS, seed, roundHoles, online: true,
      ...freshHole(roundHoles[mine.thru]),
    };
    ghostRef.current = null;
    setSaved(false); setPostStatus(null);
    setSaveErr(null);
    setIsNewBest(false);
    setNewAchievements([]);
    setHoleBestNote(null);
    setOnlineView(null);
    setHub("home");
    setScreen("playing");
    syncHud();
  }, [muted, musicVolume, syncHud]);

  // Join a Realtime channel for a lobby code: presence drives the roster,
  // broadcast carries the start signal and live scores.
  const connectLobby = useCallback((code: string, myName: string, isHost: boolean, m: Mode, seed?: number, courseLabel?: string) => {
    if (!supa) return false;
    const myId = makeClientId();
    const channel = supa.channel(`dga-lobby-${code}`, {
      config: { presence: { key: myId }, broadcast: { self: false } },
    });
    const roster = (): LobbyPlayer[] => Object.values(channel.presenceState() as unknown as Record<string, LobbyPlayer[]>).map((arr) => arr[0]).filter(Boolean)
      // Peers are untrusted clients: same name cleanup as the public boards.
      .map((p) => ({ ...p, name: cleanName(typeof p.name === "string" ? p.name : "", "Player"), waiting: waitingRef.current.has(p.id) }));
    channel
      .on("presence", { event: "sync" }, () => {
        const players = roster();
        setLobbyPlayers(players);
        // Prune the abandoned scorecard/ghosts of a player who left and rejoined
        // under a new client id: an entry whose id has left presence while a
        // PRESENT player carries the same name is that player's earlier card, so
        // drop it rather than showing them twice in the live standings. An absent
        // id with no present namesake is kept — a finished player's score stays
        // on the board, and a briefly-disconnected phone isn't wrongly wiped.
        const present = new Set(players.map((p) => p.id));
        const nameHolder = new Map(players.map((p) => [p.name, p.id]));
        const stale = (id: string, name: string) => {
          if (present.has(id)) return false;
          const holder = nameHolder.get(name);
          return holder != null && holder !== id;
        };
        const scores = onlineScoresRef.current;
        const keep = Object.entries(scores).filter(([id, s]) => !stale(id, s.name));
        if (keep.length !== Object.keys(scores).length) {
          onlineScoresRef.current = Object.fromEntries(keep);
          setOnlineScores(onlineScoresRef.current);
        }
        for (const [id, g] of Object.entries(onlineGhostsRef.current)) {
          if (stale(id, g.name)) delete onlineGhostsRef.current[id];
        }
        if (!isHost && players.some((p) => p.host)) {
          sawHostRef.current = true;
          setHadHost(true);
          if (lobbyTimerRef.current) { clearTimeout(lobbyTimerRef.current); lobbyTimerRef.current = null; }
          setLobbyError(null);
        }
      })
      .on("broadcast", { event: "start" }, ({ payload }) => {
        const s = payload as StartSignal; // after a reload it can get here before the Pro Tour holes
        runWithProTour(s.mode, s.seed, () => beginOnlineRound(s), setLobbyError);
      })
      .on("broadcast", { event: "hello" }, ({ payload }) => {
        // Everyone here is done: a new friend waits for the next round instead of going out alone on this one.
        // So does one back from a reload whose card is from an older round (`back` is its start signal).
        const { id, back } = payload as { id: string; back?: StartSignal };
        const started = onlineStartedRef.current;
        if (started && !(back && isRepeatStart(back, started)) && !Object.keys(stillPlaying(roster().filter((p) => p.id !== id), onlineScoresRef.current, onlineHolesRef.current)).length) {
          waitingRef.current.add(id);
          setLobbyPlayers(roster());
          return;
        }
        // A peer just joined. If a round is already underway, ANY in-round peer
        // re-sends the start signal so the joiner catches up — not just the host,
        // because a player who left mid-round (including the host themselves) and
        // rejoins by code re-enters as a plain joiner in a lobby that may have no
        // host anymore. They start fresh on hole 1 while everyone else plays on.
        // Duplicate re-sends are harmless: beginOnlineRound ignores a round it has
        // already begun.
        for (const m of catchUpMessages(onlineStartedRef.current, myId, onlineScoresRef.current[myId])) void channel.send(m);
      })
      .on("broadcast", { event: "score" }, ({ payload }) => {
        const p = payload as OnlineScore & { id: string };
        // Don't trust the peer's self-reported total/thru — recompute them from
        // the per-hole scores so a buggy or tampered client can't inject bogus
        // standings.
        const scores = Array.isArray(p.scores) ? p.scores.filter((n) => Number.isFinite(n)) : [];
        const total = scores.reduce((a, b) => a + b, 0);
        const name = typeof p.name === "string" ? cleanName(p.name, "Player") : "Player";
        onlineScoresRef.current = { ...onlineScoresRef.current, [p.id]: { name, scores, total, thru: scores.length } };
        setOnlineScores(onlineScoresRef.current);
      })
      .on("broadcast", { event: "throw" }, ({ payload }) => {
        // A peer's recorded flight paths for a hole. Store them per player/hole so
        // we can replay their ghost. Sanitize: cap shots/points and coerce to nums.
        const p = payload as { id?: unknown; name?: unknown; hole?: unknown; paths?: unknown };
        if (typeof p.id !== "string" || typeof p.hole !== "number" || !Array.isArray(p.paths)) return;
        if (p.id === onlineRef.current?.myId) return; // never ghost yourself
        const paths: Vec[][] = p.paths.slice(0, 8).map((pa) =>
          (Array.isArray(pa) ? pa : []).slice(0, 30)
            .map((pt) => ({ x: Number((pt as Vec)?.x), y: Number((pt as Vec)?.y) }))
            .filter((pt) => Number.isFinite(pt.x) && Number.isFinite(pt.y)),
        ).filter((pa) => pa.length > 0);
        if (!paths.length) return;
        const name = typeof p.name === "string" ? cleanName(p.name, "Player") : "Player";
        const store = onlineGhostsRef.current;
        const gd = store[p.id] ?? { name, color: ghostColorFor(p.id), holes: {} };
        gd.name = name;
        const cur = gd.holes[p.hole] ?? { shots: [], arrivals: [] };
        for (let i = cur.shots.length; i < paths.length; i++) cur.arrivals[i] = performance.now();
        cur.shots = paths;
        gd.holes[p.hole] = cur;
        store[p.id] = gd;
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          void channel.track({ id: myId, name: myName, host: isHost, mode: m, courseLabel });
          // Ask whoever's already here whether a round is in progress.
          void channel.send({ type: "broadcast", event: "hello", payload: { id: myId, back: readLobbySession()?.card?.start } });
          // Joiner: if no host shows up shortly, the code was wrong or the game is
          // gone — surface that instead of leaving them on "Connecting…" forever.
          if (!isHost) {
            if (lobbyTimerRef.current) clearTimeout(lobbyTimerRef.current);
            lobbyTimerRef.current = setTimeout(() => {
              if (!onlineStartedRef.current && !sawHostRef.current) {
                setLobbyError("No game found with that code. Double-check it and try again.");
              }
            }, 9000);
          }
        }
      });
    onlineRef.current = { channel, code, myId, myName, isHost, mode: m, seed };
    return true;
  }, [supa, beginOnlineRound]);

  const createLobby = useCallback((name: string) => {
    const code = makeLobbyCode();
    const c = CHALLENGE_COURSES[0]; // default to Glendoveer; host re-picks in the lobby
    const who = name.trim() || "Host";
    if (!connectLobby(code, who, true, c.mode, c.seed, c.name)) return;
    setLobbyPlayers([{ id: "self", name: who, host: true, mode: c.mode, courseLabel: c.name }]);
    setLobby({ code, isHost: true, mode: c.mode, seed: c.seed, courseKey: challengeKey(c), courseLabel: c.name });
    writeLobbySession({ code, name: who, isHost: true, mode: c.mode, seed: c.seed, courseKey: challengeKey(c), courseLabel: c.name });
  }, [connectLobby]);

  const joinLobby = useCallback((code: string, name: string) => {
    const c = code.trim().toUpperCase();
    const who = name.trim() || "Player";
    if (!connectLobby(c, who, false, "winthrop")) return;
    setLobby({ code: c, isHost: false, mode: "winthrop", courseKey: "winthrop", courseLabel: "Winthrop Lake" });
    writeLobbySession({ code: c, name: who, isHost: false, mode: "winthrop", seed: undefined, courseKey: "winthrop", courseLabel: "Winthrop Lake" });
  }, [connectLobby]);

  // Host picks a course from the lobby dropdown: update our ref + presence (so
  // joiners see the new course name) and the lobby state (so our dropdown reflects
  // it). The actual seed/mode ride out in the "start" broadcast at round start.
  const pickCourse = useCallback((c: CourseInfo) => {
    const o = onlineRef.current;
    if (!o || !o.isHost) return;
    o.mode = c.mode;
    o.seed = c.seed;
    void o.channel.track({ id: o.myId, name: o.myName, host: true, mode: c.mode, courseLabel: c.name });
    setLobby((lb) => (lb ? { ...lb, mode: c.mode, seed: c.seed, courseKey: challengeKey(c), courseLabel: c.name } : lb));
    // The last round's card stays: friends may still be on it, and a reload must not send the host out again.
    writeLobbySession({ code: o.code, name: o.myName, isHost: true, mode: c.mode, seed: c.seed, courseKey: challengeKey(c), courseLabel: c.name, card: readLobbySession()?.card });
  }, []);

  const startOnlineHost = useCallback(() => {
    const o = onlineRef.current;
    if (!o) return;
    // Tour venues carry a fixed seed (that's what makes them that course); the two
    // fixed venues get a fresh random seed each game for varied pin placements.
    const seed = o.seed ?? ((Math.random() * 1e9) | 0);
    const start: StartSignal = { seed, mode: o.mode, at: Date.now() };
    void o.channel.send({ type: "broadcast", event: "start", payload: start });
    runWithProTour(start.mode, start.seed, () => beginOnlineRound(start), setLobbyError);
  }, [beginOnlineRound]);

  const leaveLobby = useCallback(() => {
    clearLobbySession(); // an explicit leave shouldn't auto-rejoin next launch
    const o = onlineRef.current;
    if (o) void supa?.removeChannel(o.channel);
    onlineRef.current = null;
    onlineScoresRef.current = {};
    onlineGhostsRef.current = {};
    onlineGhostHoleRef.current = -1;
    onlineStartedRef.current = null;
    waitingRef.current.clear();
    sawHostRef.current = false;
    if (lobbyTimerRef.current) { clearTimeout(lobbyTimerRef.current); lobbyTimerRef.current = null; }
    setLobbyError(null);
    setHadHost(false);
    setLobby(null);
    setLobbyPlayers([]);
    setOnlineScores({});
  }, [supa]);

  // Tear down any live lobby channel if the component unmounts mid-session, so
  // the Realtime subscription doesn't leak.
  useEffect(() => () => { const o = onlineRef.current; if (o) void supa?.removeChannel(o.channel); }, [supa]);

  // On first mount, rejoin the lobby you were last in — a reload / relaunch (or
  // the OS killing the PWA in the background) otherwise drops you back on the
  // title screen. The session is cleared on an explicit leave and expires after
  // LOBBY_TTL, so this only fires for a genuinely live one. If the host already
  // started the round, connectLobby's "hello" ping pulls us straight into it.
  const reconnectedRef = useRef(false);
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (reconnectedRef.current || !supa || onlineRef.current) return;
    reconnectedRef.current = true;
    const s = readLobbySession();
    const invited = inviteCode(location.search);
    if (!s || (invited && invited !== s.code)) return; // invited to a new game: its banner, not the old lobby
    if (!connectLobby(s.code, s.name, s.isHost, s.mode, s.seed, s.courseLabel)) return;
    setLobby({ code: s.code, isHost: s.isHost, mode: s.mode, seed: s.seed, courseKey: s.courseKey, courseLabel: s.courseLabel });
    setLobbyPlayers([{ id: "self", name: s.name, host: s.isHost, mode: s.mode, courseLabel: s.courseLabel }]);
    setInvite(null); // already in it: joining the same channel again throws
    setScreen("title"); // the lobby panel only renders on the title screen
  }, [supa, connectLobby]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const selectDisc = useCallback((i: number) => {
    // Only discs carried in the bag are selectable during a round.
    if (!ADV_DISCS[i] || !activeBagRef.current.includes(ADV_DISCS[i].key)) return;
    setDiscIndex(i);
    if (stateRef.current) stateRef.current.discIndex = i;
  }, []);

  // ── Round replays (lib/discgolf/replay.ts) ──
  const [lastReplay, setLastReplay] = useState<Replay | null>(null); // the round just finished
  const [replayView, setReplayView] = useState<{ data: Replay; ended: boolean; speed: number; fromResults: boolean } | null>(null); // watching one now
  const [replayLink, setReplayLink] = useState<string | null>(null);
  const [replayBusy, setReplayBusy] = useState(false);
  const [pendingReplay, setPendingReplay] = useState<Replay | null>(null); // opened from a ?rp= link
  const [replayLoadErr, setReplayLoadErr] = useState<string | null>(null);

  // A video of one replayed hole (components/game/clip.ts).
  const filmRef = useRef<Film | null>(null);
  const [clip, setClip] = useState<{ hole: number; file?: File; note?: string } | null>(null); // neither file nor note = still filming
  const dropClip = useCallback(() => { filmRef.current?.stop(false); filmRef.current = null; setClip(null); }, []);

  const startReplay = useCallback((r: Replay, fromResults = false) => {
    const roundHoles = buildRound(r.seed, r.mode, r.scale ?? 1);
    if (roundHoles.length !== r.paths.length) { setReplayLoadErr("This replay is from a different version of the course."); return; }
    audioRef.current?.resume();
    challengePlayRef.current = false;
    tournamentPlayRef.current = false;
    careerPlayRef.current = false;
    rankedPlayRef.current = false;
    ghostRef.current = null;
    ghostsRef.current = null;
    stateRef.current = {
      holeIndex: 0, scores: [], discIndex: discIndexRef.current, roundPaths: [], roundDiscs: [],
      mode: r.mode, skill: IDENTITY_MODS, seed: r.seed, roundHoles, ...freshHole(roundHoles[0]),
      replay: { data: r, clock: 0, lastT: 0, speed: 1, lastFlying: -1, ended: false },
    };
    setReplayView({ data: r, ended: false, speed: 1, fromResults });
    setPendingReplay(null);
    setPauseMenu(null);
    setScreen("playing");
    syncHud();
  }, [syncHud, setReplayLoadErr, setPendingReplay]); // setters listed so the React Compiler can keep this memo (stable at runtime)

  const setReplaySpeed = useCallback((speed: number) => {
    const g = stateRef.current;
    if (g?.replay) g.replay.speed = speed;
    setReplayView((v) => (v ? { ...v, speed } : v));
  }, []);
  const skipReplayHole = useCallback(() => {
    const g = stateRef.current;
    if (!g?.replay) return;
    if (g.phase === "intro") g.introT = 1e6; // jump past the fly-over
    else g.replay.clock = 1e9;             // finish the hole on the next frame
  }, []);
  const filmHole = useCallback(() => {
    const g = stateRef.current, board = canvasRef.current;
    if (!g?.replay || !board) return;
    dropClip();
    const r = g.replay.data, hole = g.holeIndex + 1, h = replayCard(r).holes[g.holeIndex];
    Object.assign(g, freshHole(g.roundHoles[g.holeIndex]));
    Object.assign(g.replay, { clock: 0, lastT: 0, speed: 1, lastFlying: -1, ended: false });
    setReplayView((v) => (v ? { ...v, speed: 1, ended: false } : v));
    syncHud();
    const color = resultColor(h), failed = "This browser couldn't film the hole.";
    filmRef.current = filmBoard(board, {
      title: h.label, color: color === "#3a4150" ? "#fff" : color,
      hole: `Hole ${hole} · par ${h.par}`, who: `${r.name === "A friend" ? "" : `${r.name} · `}${replayCaption(r).course}`, // "A friend" = no name set
    }, `hole-${hole}`, (file) => setClip(file ? { hole, file } : { hole, note: failed }));
    setClip(filmRef.current ? { hole } : { hole, note: failed });
  }, [dropClip, syncHud]);
  const saveClip = useCallback(async () => {
    const note = clip?.file && await shareClip(clip.file);
    if (note) setClip((c) => (c === clip ? { ...clip, note } : c));
  }, [clip]);
  const endReplay = useCallback(() => {
    const back = replayView?.fromResults;
    dropClip();
    setReplayView(null);
    stateRef.current = null;
    audioRef.current?.stopMusic();
    if (!back) try { window.history.replaceState(null, "", location.pathname); } catch { /* ignore */ }
    setScreen(back ? "gameComplete" : "title");
  }, [replayView, dropClip]);

  const shareReplay = useCallback(async () => {
    if (!lastReplay || replayBusy) return;
    setReplayBusy(true);
    try {
      let link = replayLink;
      if (!link) {
        const res = await saveReplay(lastReplay);
        if ("error" in res) { setShareMsg(res.error); window.setTimeout(() => setShareMsg(null), 4000); return; }
        link = `${location.origin}${location.pathname}?rp=${res.id}`;
        setReplayLink(link);
      }
      const c = replayCard(lastReplay);
      const text = `${c.headline} at ${c.course}, ${c.total} (${c.toPar}). Watch my replay on Disc Golf Arcade`;
      const nav = navigator as Navigator & { share?: (d: { title?: string; text?: string; url?: string }) => Promise<void> };
      if (nav.share) { try { await nav.share({ title: "Disc Golf Arcade replay", text, url: link }); return; } catch { /* cancelled → copy instead */ } }
      let copied = false;
      try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(link); copied = true; } } catch { /* not allowed → show it */ }
      setShareMsg(copied ? "Replay link copied" : link);
      window.setTimeout(() => setShareMsg(null), copied ? 2600 : 15000);
    } finally {
      setReplayBusy(false);
    }
  }, [lastReplay, replayBusy, replayLink]);

  // The recipient's landing card: the same summary + hole map the link preview shows.
  const pendingCard = useMemo(() => (pendingReplay ? replayCard(pendingReplay) : null), [pendingReplay]);
  const pendingMap = useMemo(() => {
    if (!pendingReplay || !pendingCard) return null;
    const i = mapHoleIndex(pendingReplay, pendingCard);
    const svg = i == null ? null : replayHoleSvg(pendingReplay, i);
    return svg && i != null ? { src: svgDataUri(svg), hole: pendingCard.holes[i] } : null;
  }, [pendingReplay, pendingCard]);

  // "Play this course" from a shared replay: drop the replay and tee off on the same layout.
  const playReplayCourse = useCallback((r: Replay) => {
    const p = replayCard(r).play;
    dropClip();
    if (!p) return;
    setPendingReplay(null);
    setReplayView(null);
    try { window.history.replaceState(null, "", location.pathname); } catch { /* ignore */ }
    startGame(p.mode, p.seed);
  }, [startGame, dropClip]);

  // ?rp=<id> opens a shared replay (after a tap, so audio + fullscreen behave).
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("rp");
    if (!id) return;
    let alive = true;
    loadReplay(id).then(async (r) => {
      if (r && needsProTour(r.mode, r.seed)) await loadProTour();
      if (!alive) return;
      if (r) setPendingReplay(r); else setReplayLoadErr("That replay link has expired or is broken.");
    }).catch(() => { if (alive) setReplayLoadErr("Couldn't load that replay."); });
    return () => { alive = false; };
  }, []);

  const throwDisc = useCallback(() => {
    const g = stateRef.current;
    if (!g || g.phase !== "aim") return;
    const disc = ADV_DISCS[g.discIndex];
    // Each disc flies its baked-in shape (e.g. Nuke OS overstable, Destroyer
    // straight).
    g.path = "straight";
    g.release = releaseRef.current;
    // Slower launch + extra glide (disc friction) so it floats across the
    // fairway. Straight throws carry farther; the hole's slope acts on the
    // disc in-flight (see SLOPE_PULL in stepFlight), not on the launch.
    const pathMul = (g.path === "straight" ? STRAIGHT_SPEED_MUL : 1) * releaseSpeedMul(g.release);
    // Career skills bend the shot: low control adds a random release-angle error
    // within the aim cone. (momentum is retired → mo is always 1.)
    const mo = g.momentum ?? 1;
    const speed = disc.power * (1.2 + g.power * 3.35) * pathMul * g.skill.speedMul * mo;
    const spread = (g.skill.aimSpread ?? 0) / mo;
    const angle = g.angle + (Math.random() * 2 - 1) * spread;
    g.disc.vx = Math.cos(angle) * speed;
    g.disc.vy = Math.sin(angle) * speed;
    g.rest = { x: g.disc.x, y: g.disc.y };
    g.trailBuf = [{ x: g.disc.x, y: g.disc.y }]; // start recording the flight path
    // Backhand fades left, forehand fades right — mirrored for a lefty.
    const lh = leftHandedRef.current ? -1 : 1;
    g.fadeSign = (throwStyleRef.current === "BH" ? -1 : 1) * lh;
    g.fadeTurn = 0;
    // Launch upward — height scales with power and the disc's arc, so a putter
    // stays low (lands near the basket to catch) while a driver climbs to clear
    // hazards.
    g.h = 0;
    g.vh = g.power * disc.arc;
    g.throws += 1;
    g.phase = "fly";
    audioRef.current?.sfx("throw");
    vibrate(12);
    syncHud();
  }, [syncHud]);

  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    // Headless play-throughs: search a fan of aims and powers with the real
    // flight step (same disc, stance, release, wind and trees as the next
    // throw) and return the drag that leaves the shortest way home. Dev only.
    const plan = () => {
      const g = stateRef.current;
      if (!g || g.phase !== "aim") return null;
      const hole = g.roundHoles[g.holeIndex];
      const disc = ADV_DISCS[g.discIndex];
      const fadeSign = (throwStyleRef.current === "BH" ? -1 : 1) * (leftHandedRef.current ? -1 : 1);
      const mul = STRAIGHT_SPEED_MUL * releaseSpeedMul(releaseRef.current) * g.skill.speedMul;
      const lie = { x: g.disc.x, y: g.disc.y };
      const toGo = (p: Vec) => {
        let best = Infinity, rem = 0, acc = 0;
        const pts = hole.fairway, segs = pts.slice(1).map((q, i) => Math.hypot(q.x - pts[i].x, q.y - pts[i].y));
        const total = segs.reduce((a2, b2) => a2 + b2, 0);
        for (let i = 0; i < segs.length; i++) {
          const a2 = pts[i], b2 = pts[i + 1], dx = b2.x - a2.x, dy = b2.y - a2.y, l2 = dx * dx + dy * dy || 1;
          const t = Math.max(0, Math.min(1, ((p.x - a2.x) * dx + (p.y - a2.y) * dy) / l2));
          const d = Math.hypot(p.x - (a2.x + t * dx), p.y - (a2.y + t * dy));
          if (d < best) { best = d; rem = total - acc - t * segs[i]; }
          acc += segs[i];
        }
        return Math.min(rem + best * 0.5, distBetween(p, hole.basket) * 1.3);
      };
      const base = Math.atan2(hole.basket.y - lie.y, hole.basket.x - lie.x);
      const aims = [base, ...hole.fairway.map((q) => Math.atan2(q.y - lie.y, q.x - lie.x))];
      let bestScore = Infinity, out = { angle: base, power: 0.5 };
      for (const a0 of aims) for (const da of [-0.2, -0.1, -0.04, 0, 0.04, 0.1, 0.2]) for (const pw of [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]) {
        const speed = disc.power * (1.2 + pw * 3.35) * mul;
        const f: Flight = { x: lie.x, y: lie.y, vx: Math.cos(a0 + da) * speed, vy: Math.sin(a0 + da) * speed, h: 0, vh: pw * disc.arc, fadeTurn: 0 };
        const trail: Vec[] = [{ ...lie }];
        let st = "fly";
        for (let i = 0; i < 1500 && st === "fly"; i++) { st = stepFlight(f, disc, fadeSign, "straight", hole, releaseRef.current, { catchR: catchRFor(hole, lie, g.skill.catchR), windMul: g.skill.windMul, ghostTrees: g.ghostTrees }).status; trail.push({ x: f.x, y: f.y }); }
        const pen = resolvePenalty(st as "stop", hole, { x: f.x, y: f.y }, trail, lie, isTeeLie(hole, lie));
        // A penalty stroke costs about one short throw (100px ≈ 180 ft), so a
        // bag that can't carry an island green takes the drop zone instead of
        // creeping forward on the tee pad forever.
        const score = st === "hole" ? -1e9 : pen.strokes * 100 + toGo(pen.lie ?? { x: f.x, y: f.y });
        if (score < bestScore) { bestScore = score; out = { angle: a0 + da, power: pw }; }
      }
      return out;
    };
    const dga = (window as unknown as { __dga?: Record<string, unknown> }).__dga;
    if (dga) {
      dga.plan = plan;
      dga.screen = () => screenRef.current; // which screen is up (scripts/verify waits on it)
      // Throw a planned shot without simulating a drag (headless play-throughs).
      dga.throw = (angle: number, power: number) => {
        const g = stateRef.current;
        if (!g || g.phase !== "aim") return false;
        g.angle = angle; g.power = power; throwDisc();
        return true;
      };
    }
  }, [throwDisc]);

  const finishGame = useCallback((scores: number[]) => {
    const g = stateRef.current;
    const kept = !!g && keepsRound(g); // read now: the flags it checks are cleared below
    // Every solo round can be watched back (and shared) from the results screen.
    if (g && !g.practice && !g.online && !g.mini && !g.replay && scores.length === g.roundHoles.length) {
      setLastReplay(buildReplay({
        mode: g.mode, seed: g.seed, scale: g.lenScale, name: profileRef.current.name || "A friend",
        label: g.career?.eventName, scores, pars: g.roundHoles.map((h) => h.par),
        paths: padHoles([...g.roundPaths, g.shotPaths], g.roundHoles.length), // holes from before a resume play back as an empty fly-over
      }));
    } else {
      setLastReplay(null);
    }
    // The lesson's hole is done: straight home, no results screen.
    if (tutStepRef.current != null) { audioRef.current?.stopMusic(); setScreen("title"); return; }
    setReplayLink(null);
    setCoinReward(0);
    setMasteryResult(null);
    setRankedResult(null);
    // Off before the results: a resumed, practice or online round started next would show this round's field.
    rankedPlayRef.current = false;
    // A played Career event: record the result against the career and pop back
    // to the hub instead of the normal results / leaderboard flow.
    if (g?.career && careerPlayRef.current) {
      careerPlayRef.current = false;
      setActiveBag(bagRef.current); // career round over — the rack goes back to your account bag
      applyAccountLook(); // and the cosmetics go back to your account look
      const total = scores.reduce((s, n) => s + n, 0);
      const c = careerRef.current;
      const ev = careerEventRef.current;
      if (c && ev && !c.done.includes(ev.id)) {
        // Use the same conditions-aware field the live leaderboard was built from.
        // Against this course's own par: a 9-hole school event is listed at 27, the holes drawn for it average 31.
        const par = g.roundHoles.reduce((s, h) => s + h.par, 0);
        const { career: nc, result } = recordResult(c, { ...ev, par }, total, true, careerFieldRef.current ?? undefined);
        saveCareer(nc);
        setCareerLastResult(result);
        // Career progress stays sandboxed inside the Career object — no bests,
        // history, achievements, disc unlocks, or XP leak to your real account.
        // The one thing that does cross over: playing a career round pays account
        // coins by where you FINISH (win big, mid-pack less), so the mode still
        // feeds your wallet — reward harder play, not just an under-par score.
        const reward = coinsForFinish(ev.importance, result.placed, result.field);
        setCareerCoins(reward);
        addCoins(reward);
      } else {
        setCareerCoins(0);
      }
      careerEventRef.current = null;
      careerFieldRef.current = null;
      audioRef.current?.sfx("win");
      vibrate([20, 40, 20]);
      setCareerOpen(true);
      setScreen("title");
      return;
    }
    const mode = g?.mode ?? modeRef.current;
    const online = g?.online ?? false;
    // Online and practice rounds don't touch personal records / history.
    const practice = (g?.practice ?? false) || online;
    const pars = g ? g.roundHoles.map((h) => h.par) : HOLES.map((h) => h.par);
    const total = scores.reduce((s, n) => s + n, 0);
    setScorecard(scores);
    setFinalTotal(total);
    setFinalPars(pars);
    setFinalMode(mode);
    setFinalRankedField(rankedFieldRef.current);
    setFinalPracticeHole(g?.practice ? g?.practiceHole ?? null : null);
    setFinalOnline(online);
    // Disc golf stats need one player's own throws: not for pass-and-play, online or minis.
    const stats = g && !g.online && !g.mini && !g.replay
      ? roundStats(padHoles([...g.roundPaths, g.shotPaths], g.roundHoles.length), g.roundHoles, scores)
      : null;
    setFinalStats(stats);

    const tourBefore = readTourBests(); // for the Passport's before / after
    // Personal bests are tracked per fixed course — Glendoveer, Winthrop and
    // Olympus each have their own key (the daily course changes every day).
    if (!practice && (mode === "course" || mode === "winthrop" || mode === "olympus")) {
      const key = mode === "course" ? BEST_KEY : mode === "winthrop" ? WBEST_KEY : OBEST_KEY;
      let prior: number | null = null;
      try {
        const raw = localStorage.getItem(key);
        prior = raw ? Number(raw) : null;
        if (prior != null && !Number.isFinite(prior)) prior = null;
      } catch {
        /* ignore */
      }
      const newBest = prior == null || total < prior;
      const best = newBest ? total : prior!;
      try { localStorage.setItem(key, String(best)); } catch { /* ignore */ }
      if (mode === "course") setBestScore(best);
      else if (mode === "winthrop") setWinthropBest(best);
      else setOlympusBest(best);
      setIsNewBest(newBest);
      if (newBest && g) saveGhost(mode, g.seed, padHoles([...g.roundPaths, g.shotPaths], g.roundHoles.length));
    } else if (!practice && mode === "tour" && g) {
      // Standalone pro-tour venues track a personal best per seed.
      const seed = g.seed;
      const map: Record<number, number> = readTourBests();
      const prior = map[seed];
      const newBest = prior == null || total < prior;
      if (newBest) {
        map[seed] = total;
        try { localStorage.setItem(TOURBEST_KEY, JSON.stringify(map)); } catch { /* ignore */ }
        setTourBests(map);
        saveGhost(mode, seed, padHoles([...g.roundPaths, g.shotPaths], g.roundHoles.length));
      }
      setIsNewBest(newBest);
    } else {
      setIsNewBest(false);
    }

    // Round history + achievements only count for full rounds, not practice.
    if (!practice) {
      let hist: HistoryRow[] = [];
      try { hist = JSON.parse(localStorage.getItem(HIST_KEY) || "[]"); } catch { /* ignore */ }
      // What the Goals need beyond the stats: the course, putter birdies and long makes.
      const feats = stats && g ? {
        putterBirdies: countPutterBirdies(padHoles([...g.roundDiscs, g.shotDiscs], g.roundHoles.length), scores, pars),
        longMakes: countLongMakes(padHoles([...g.roundPaths, g.shotPaths], g.roundHoles.length), g.roundHoles),
      } : {};
      hist.push({ mode, total, date: Date.now(), scores, pars, ...(stats ? { stats } : {}), ...(g ? { seed: g.seed } : {}), ...feats });
      const trimmed = hist.slice(-100);
      try { localStorage.setItem(HIST_KEY, JSON.stringify(trimmed)); } catch { /* ignore */ }
      const life = nextLifetime(readLifetime(), hist, scores, Date.now());
      try { localStorage.setItem(LIFETIME_KEY, JSON.stringify(life)); } catch { /* ignore */ }
      const rounds = Math.max(hist.length, life.rounds); // XP counts all-time rounds, not the 100-round history
      roundsPlayedRef.current = rounds;
      setRoundsPlayed(rounds);
      setHistory(trimmed);
      setRoundSerial((n) => n + 1); // a finished round may complete the menu's Next goal
      track("round_finish", { mode });
      if (rounds === 1) track("first_round_finish", { mode });

      // Disc Mastery: each throw's disc earns points (solo rounds).
      if (g && countsForMastery(g)) {
        const n = g.roundHoles.length;
        const res = applyMastery(readMastery(), roundMastery(padHoles([...g.roundPaths, g.shotPaths], n), padHoles([...g.roundDiscs, g.shotDiscs], n), g.roundHoles, scores));
        masteryRef.current = res.next; setMastery(res.next);
        try { localStorage.setItem(MASTERY_KEY, JSON.stringify(res.next)); } catch { /* ignore */ }
        if (res.coins > 0) addCoins(res.coins);
        setMasteryResult(res.gains.length ? { gains: res.gains, coins: res.coins } : null);
      }
      const earned = [...earnedAchievements(scores, pars, mode, hist.length), ...masteryAchievements(masteryRef.current)];
      setNewAchievements(unlockBadges(earned));
    } else {
      setNewAchievements([]);
    }

    // Daily Challenge stars — three to-par goals tuned to how hard today's nine
    // holes play (see dailyStarThresholds). Only today's own daily counts, or
    // yesterday's in the hour after the rollover (a link from a past day earns nothing), and the day keeps
    // its best result. Written before saveProgress below so the cloud sync
    // (readLocalProgress) picks it up.
    if (!practice && mode === "daily" && g && dailyCounts(g.seed, Date.now())) {
      let finishedBefore = new Set<number>();
      try { finishedBefore = streakDays(JSON.parse(localStorage.getItem(DAILYBEST_KEY) || "{}"), JSON.parse(localStorage.getItem(DAILYSTARS_KEY) || "{}"), dailyRef.current, streakRef.current.frozenDays); } catch { /* ignore */ }
      const toPar = total - pars.reduce((s, n) => s + n, 0);
      const thresholds = dailyStarThresholds(g.seed);
      const earned = dailyStarsEarned(g.seed, toPar);
      let map: Record<string, number> = {};
      try { map = JSON.parse(localStorage.getItem(DAILYSTARS_KEY) || "{}") ?? {}; } catch { /* ignore */ }
      const prev = map[g.seed] ?? 0;
      // Newly reached star tiers pay their coin bounty — as the difference from
      // the day's previous best, so each tier pays at most once per day.
      const starBonus = Math.max(0, dailyStarCoins(earned) - dailyStarCoins(prev));
      if (starBonus > 0) addCoins(starBonus);
      if (earned > prev) {
        map = trimDailyStars({ ...map, [g.seed]: earned });
        try { localStorage.setItem(DAILYSTARS_KEY, JSON.stringify(map)); } catch { /* ignore */ }
      }
      setDayStars(map);
      // Today's best to-par (also what the Daily streak counts).
      let bests: Record<string, number> = {};
      try { bests = JSON.parse(localStorage.getItem(DAILYBEST_KEY) || "{}") ?? {}; } catch { /* ignore */ }
      if (bests[g.seed] == null || toPar < bests[g.seed]) {
        bests = trimDailyBests({ ...bests, [g.seed]: toPar });
        try { localStorage.setItem(DAILYBEST_KEY, JSON.stringify(bests)); } catch { /* ignore */ }
      }
      setDayBests(bests);
      // Kind streak: cover any gap with freezes, pay the daily reward once per day.
      const fin = finishDaily(finishedBefore, streakRef.current, g.seed, dailyRef.current);
      saveStreak(fin.state);
      if (fin.reward) {
        addCoins(fin.coins);
        dailyRef.current = fin.reward; setDaily(fin.reward);
        try { localStorage.setItem(DAILY_KEY, JSON.stringify(fin.reward)); } catch { /* ignore */ }
      }
      const ownedBefore = ownedRef.current;
      grantOwned(fin.grants);
      const extra: string[] = [];
      if (fin.earnedFreeze) extra.push(`❄ Freeze earned · holding ${heldFreezes(fin.state)}`);
      if (fin.milestone) extra.push(milestoneLine(fin.milestone, ownedBefore));
      setFinalDailyReward({ coins: fin.coins, streak: fin.streak, note: streakNote(fin.event), strip: weekStrip(new Set(finishedBefore).add(g.seed), fin.state.frozenDays, g.seed), extra });
      track("daily_finish", { streak: fin.streak });
      if (fin.event?.kind === "frozen") track("streak_freeze_used", { days: fin.event.days.length });
      if (fin.event?.kind === "ended") track("streak_ended", { len: fin.event.len });
      if (fin.milestone) track("streak_milestone", { n: fin.milestone });
      setFinalDailyStars({ earned, best: Math.max(earned, prev), thresholds, coins: starBonus });
    } else {
      setFinalDailyStars(null);
      setFinalDailyReward(null);
    }

    // Tournament round: record it, simulate the AI field, run the cut (3-round
    // events), and on the final round bank the best finishing place + champion.
    if (tournamentPlayRef.current) {
      tournamentPlayRef.current = false;
      const t = tournamentRef.current;
      const def = t ? tournDef(t.id) : undefined;
      if (t && def && !t.finished) {
        const nRounds = def.rounds.length;
        const hasCut = def.cut && nRounds >= 3;
        const roundIdx = t.myTotals.length;
        const myTotals = [...t.myTotals, total];
        const fieldTotals = [...t.fieldTotals, tournFieldRound(t.seed, roundIdx, tournRoundPlayHoles(t.seed, roundIdx, def.rounds[roundIdx]))];
        let madeCut = t.madeCut;
        let finished = false;
        if (hasCut && roundIdx === 1) {
          const sums = [myTotals[0] + myTotals[1], ...fieldTotals[0].map((_, i) => fieldTotals[0][i] + fieldTotals[1][i])];
          const sorted = [...sums].sort((a, b) => a - b);
          const line = sorted[Math.floor(sorted.length / 2) - 1];
          madeCut = myTotals[0] + myTotals[1] <= line;
          if (!madeCut) { finished = true; fieldTotals.push(tournFieldRound(t.seed, 2, tournRoundPlayHoles(t.seed, 2, def.rounds[2]))); } // field plays on
        }
        if (myTotals.length >= nRounds) finished = true;
        const next: Tournament = { ...t, myTotals, fieldTotals, madeCut, finished, round: roundIdx + 1 };
        saveTournament(next);
        if (finished) {
          // Bank the best (lowest) finishing place for this tournament.
          const place = tournPlace(next, def);
          let map: Record<string, number> = {};
          try { map = JSON.parse(localStorage.getItem(TOURNBEST_KEY) || "{}"); } catch { /* ignore */ }
          if (map[def.id] == null || place < map[def.id]) {
            map[def.id] = place;
            try { localStorage.setItem(TOURNBEST_KEY, JSON.stringify(map)); } catch { /* ignore */ }
            setTournBests(map);
          }
          // "natty" — win the Winthrop Lake Classic specifically.
          if (place === 1 && def.id === "Winthrop Lake Classic") {
            const won = unlockBadges(["natty"]);
            setNewAchievements((prev) => [...prev, ...won]);
          }
        }
      }
      setFinalTournament(true);
    } else {
      setFinalTournament(false);
    }

    if (kept) clearResume(); // the round is over — nothing left to resume
    audioRef.current?.sfx("win");
    vibrate([20, 40, 20]);
    setScreen("gameComplete");
    setFinalSeed(g?.seed ?? 0);
    setFinalChallenge(challengePlayRef.current ? challengeRef.current : null);
    setLeaderboard(null);
    // A full solo round on this week's Pro Tour course posts to the Weekly Tour Stop board.
    const weekly = !practice && mode === "tour" && isProTourSeed(g?.seed) && scores.length === pars.length ? weeklyStopForRound(g?.seed, Date.now()) : null;
    setFinalWeekly(weekly);
    // Tour Passport: a stamp (or more stars, or gold for an in-week Weekly Tour
    // Stop) and any milestone it unlocks, in one results line.
    if (!practice && mode === "tour" && g && isProTourSeed(g.seed)) {
      const gold = readGoldStamps(), goldNow = weekly && !gold.includes(g.seed) ? [...gold, g.seed] : gold;
      if (goldNow !== gold) {
        setGoldStamps(goldNow);
        try { localStorage.setItem(GOLDSTAMPS_KEY, JSON.stringify(goldNow)); } catch { /* ignore */ }
      }
      const cells = passportCells(readTourBests(), goldNow), t = passportTotals(cells);
      const before = passportCells(tourBefore, gold), was = passportTotals(before);
      if (t.stamps > was.stamps) track("stamp_new", { course: g.seed });
      if (t.gold > was.gold && weekly) track("stamp_gold", { week: weekly.week });
      const lines = [stampLine(g.seed, before, cells), ...grantPassport(t).map((r) => `${r.label} unlocked`)].filter(Boolean);
      setFinalPassport(lines.join(" · ") || null);
    } else setFinalPassport(null);
    // Ranked posts to a single global all-time board (handled in saveScore), not a
    // per-round course board — so skip the per-seed fetch and show the field instead.
    const show = (r: BoardRows) => setLeaderboard((b) => Array.isArray(r) ? r : b ?? r); // the save may already have loaded it
    if (weekly) void getWeeklyLeaderboard(weekly.week).then(show, () => show("failed"));
    else if (!practice && mode !== "ranked" && !(mode === "tour" && isProTourSeed(g?.seed))) void getArcadeLeaderboard(leaderboardCourse(mode, g?.seed ?? 0)).then(show, () => show("failed"));
    // Ranked round: place against the AI field → RP (placement + streak bonus), so
    // you climb or fall the tiers. Your best to-par still posts to the global board.
    if (!practice && mode === "ranked" && rankedFieldRef.current) {
      const toPar = total - pars.reduce((s, n) => s + n, 0);
      const field = rankedFieldRef.current;
      const place = 1 + field.filter((p) => p.total < total).length; // ties favor you
      // Placement rounds calibrate your starting rank; after that it's normal RP.
      const inPlacement = !(rankedRef.current?.placed ?? false);
      const [spanLo, spanHi] = rankedPlaceSpanRef.current;
      const { state, result } = inPlacement
        ? applyPlacementRound(rankedRef.current, place, field.length + 1, toPar, spanLo, spanHi)
        : applyRankedRound(rankedRef.current, place, field.length + 1, toPar);
      rankedRef.current = state; setRanked(state);
      try { localStorage.setItem(RANKED_KEY, JSON.stringify(state)); } catch { /* ignore */ }
      setRankedResult(result);
      // Record this placement round's finish for the dot tracker (round 1 starts
      // a fresh run), and fire the reveal once the third round lands.
      if ("placement" in result) {
        const marks = result.round === 1 ? [null, null, null] : placeMarksRef.current.slice();
        marks[result.round - 1] = place;
        placeMarksRef.current = marks; setPlaceMarks(marks);
        try { localStorage.setItem(PLACEMARKS_KEY, JSON.stringify(marks)); } catch { /* ignore */ }
        if (result.placed) setPlacementReveal(result);
      }
    } else {
      setRankedResult(null);
    }
    if (!practice) saveProgress(); // sync best/achievements/history to the cloud if signed in
    // Coins for a counting round (more for going low). Career events pay cash,
    // not coins, and are handled in their own branch above.
    if (!practice) {
      const reward = coinsForRound(total - pars.reduce((s, n) => s + n, 0), pars.length, modeCoinMult(mode));
      setCoinReward(reward);
      addCoins(reward);
    }
  }, [saveProgress, saveTournament, keepsRound, clearResume, saveCareer, addCoins, unlockBadges, applyAccountLook, grantPassport, saveStreak, grantOwned]);
  // Dev-only (verify): end the round now, every hole scored par + delta.
  useEffect(() => {
    const dga = (window as unknown as { __dga?: Record<string, unknown> }).__dga;
    if (dga) dga.finish = (delta = 0) => {
      const g = stateRef.current, o = onlineRef.current;
      if (!g) return;
      const scores = g.roundHoles.map((h) => h.par + delta);
      if (g.online && o) onlineScoresRef.current = { ...onlineScoresRef.current, [o.myId]: { name: o.myName, scores, total: scores.reduce((a, b) => a + b, 0), thru: scores.length } };
      if (g.online) setOnlineScores(onlineScoresRef.current);
      finishGame(scores);
    };
  }, [finishGame]);

  // Bail out of a played Career round already in progress and let it sim from
  // your skills instead — the same instant result as the hub "⚡ Sim", but
  // reachable mid-round from the pause menu. A simmed round pays no coins.
  const simCurrentCareerRound = useCallback(() => {
    const c = careerRef.current;
    const ev = careerEventRef.current;
    careerPlayRef.current = false;
    careerEventRef.current = null;
    careerFieldRef.current = null;
    setActiveBag(bagRef.current); // back to your account bag in the rack
    applyAccountLook(); // and account cosmetics
    if (c && ev && !c.done.includes(ev.id)) {
      const { score } = simEvent(c, ev);
      const { career: nc, result } = recordResult(c, ev, score, false);
      saveCareer(nc);
      setCareerLastResult(result);
      setCareerCoins(0);
    }
    audioRef.current?.stopMusic();
    setPauseMenu(null);
    setCareerOpen(true);
    setScreen("title");
  }, [saveCareer, applyAccountLook]);

  const nextHole = useCallback(() => {
    const g = stateRef.current;
    if (!g) return;
    if (g.holeIndex + 1 >= g.roundHoles.length) {
      finishGame(g.scores.slice());
      return;
    }
    g.roundPaths.push(g.shotPaths);
    g.roundDiscs.push(g.shotDiscs);
    g.holeIndex += 1;
    Object.assign(g, freshHole(g.roundHoles[g.holeIndex]));
    g.discIndex = discIndexRef.current;
    setScreen("playing");
    syncHud();
  }, [syncHud, finishGame]);

  // In-round pause menu: restart the current round from the first hole using
  // the SAME holes (same seed), or bail out to the title screen.
  const restartRound = useCallback(() => {
    const g = stateRef.current;
    if (!g) return;
    if (g.replay) { startReplay(g.replay.data, replayView?.fromResults ?? false); return; }
    audioRef.current?.resume();
    if (g.holeIndex + g.scores.length > 0) { // a stray tap shouldn't cost the holes played
      const from = screenRef.current;
      setUndo({ text: "Round restarted", on: "playing", run: () => { stateRef.current = g; setPauseMenu(null); setScreen(from); syncHud(); } });
    }
    stateRef.current = {
      ...g,
      holeIndex: 0,
      scores: [],
      roundPaths: [], roundDiscs: [],
      momentum: 1, // fresh round → neutral momentum
      discIndex: validDiscIndex(discIndexRef.current, activeBagRef.current),
      ...freshHole(g.roundHoles[0]),
    };
    ghostRef.current = g.online || g.practice ? null : ghostRef.current;
    setOnlineView(null);
    setPauseMenu(null);
    setScreen("playing");
    syncHud();
  }, [syncHud, startReplay, replayView]);

  const exitToHome = useCallback(() => {
    audioRef.current?.stopMusic();
    setShotPlay(null);
    if (stateRef.current?.replay) { dropClip(); setReplayView(null); stateRef.current = null; setPauseMenu(null); setScreen("title"); return; }
    const g = stateRef.current;
    if (g?.online) leaveLobby();
    // Leaving a round takes one tap, and only some rounds are kept for later: offer the way back.
    if (g && !g.online && !g.practice && !g.mini && !careerPlayRef.current && g.holeIndex + g.scores.length + g.throws > 0) {
      const from = screenRef.current, ranked = rankedPlayRef.current, event = tournamentPlayRef.current ? tournamentRef.current : null;
      setUndo({ text: "Left the round", on: "title", run: () => {
        topClose()?.click(); // a menu opened in the meantime
        rankedPlayRef.current = ranked;
        if (event) { saveTournament(event); tournamentPlayRef.current = true; }
        stateRef.current = g;
        audioRef.current?.resume(); audioRef.current?.startMusic();
        setScreen(from);
        syncHud();
      } });
    }
    tournamentPlayRef.current = false;
    rankedPlayRef.current = false;
    const wasCareer = careerPlayRef.current;
    careerPlayRef.current = false;
    if (wasCareer) { setActiveBag(bagRef.current); applyAccountLook(); } // restore the account bag + cosmetics
    setPauseMenu(null);
    setResumeRound(readResume()); // surface "Resume" if we left a solo round mid-way
    if (wasCareer) setCareerOpen(true); // bail back to the career hub
    setScreen("title");
  }, [leaveLobby, applyAccountLook, saveTournament, syncHud, dropClip]);

  // Lesson steps move on when the player uses the control a step is about, throws
  // (throw step) or holes out (finish step); Next/Skip on the card do the rest.
  const tutNext = useCallback(() => {
    const at = tutStepRef.current;
    if (at == null) return;
    if (at >= TUTORIAL_STEPS.length - 1) { exitToHome(); return; }
    tutStepRef.current = at + 1;
    setTutStep(at + 1);
  }, [exitToHome]);
  const tutUsed = useCallback((t: TutorialTarget) => {
    const st = tutStepRef.current == null ? null : TUTORIAL_STEPS[tutStepRef.current];
    if (st?.target === t && !st.waitFor) tutNext();
  }, [tutNext]);
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (tutStep == null) return;
    if (screen === "title") { setTutStep(null); return; } // skipped, finished or left via the menu
    const st = TUTORIAL_STEPS[tutStep];
    const holed = screen === "holeComplete";
    if (holed && st.id !== "done") setTutStep(TUTORIAL_STEPS.length - 1); // an ace skips "finish" too
    else if (st.waitFor === "throw" && hud.throws > 0) setTutStep(tutStep + 1);
  }, [tutStep, screen, hud]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Submit the finished round to its leaderboard (auto-triggered when the
  // results screen shows). Signed-in players post under their account; guests
  // post under their chosen name, are asked once, or skipped.
  const saveScore = useCallback(async (choiceOverride?: BoardChoice) => {
    if (saving || saved) return;
    setSaving(true);
    setSaveErr(null);
    // No connection: keep the score and post it once there is one (effect below).
    const keep = (post: { course: string; strokes: number; week?: number; scores?: number[] }) => {
      const kept = queuePost(localStorage, { ...post, uid: user?.id, at: Date.now() });
      queuedCourseRef.current = post.course;
      if (kept) setPostStatus("queued"); else setSaveErr("No connection. Try again in a moment.");
    };
    let post: Parameters<typeof keep>[0] | null = null;
    try {
      // Ranked posts to ONE global all-time board, scored by best to-par (encoded
      // into the board's stroke range) so it's comparable across the fresh courses.
      const isRanked = finalMode === "ranked";
      const course = isRanked ? RANKED_BOARD_KEY : leaderboardCourse(finalMode, finalSeed);
      const strokes = isRanked ? encodeToParScore(finalTotal - finalPars.reduce((s, n) => s + n, 0)) : finalTotal;
      const weekly = finalWeekly;
      post = weekly ? { course: weekly.key, strokes, week: weekly.week, scores: scorecard.map((s) => s ?? 0) } : { course, strokes };
      const out = await postRoundResult(
        { strokes, course },
        { signedIn: !!user, accountName: profile.name, choice: choiceOverride ?? readBoardChoice(localStorage), getToken: sessionToken },
        // The weekly board gets the per-hole card, which the server checks.
        weekly ? (name, _s, _c, token) => submitWeeklyScore(name, weekly.week, scorecard, token) : submitArcadeScore,
      );
      if (out.status === "ask" || (out.status === "error" && out.reserved)) {
        if (out.status === "error") { writeBoardChoice(localStorage, null); setBoardChoice(null); }
        setPostStatus("asking");
        setNamePrompt({ error: out.status === "error" ? out.error : null, resume: (c) => { setPostStatus(null); void saveScoreRef.current(c); } });
        return;
      }
      if (out.status === "skipped") { setPostStatus("skipped"); return; }
      if (out.status === "error") { if (navigator.onLine) setSaveErr(out.error); else keep(post); return; }
      if (out.status === "empty") return; // (minigames only; rounds always have a score)
      setPostedAs(out.as);
      setSaved(true);
      if (!isRanked) {
        // The score is in; a failed refresh keeps the board already shown and isn't a save error.
        const lb = await (weekly ? getWeeklyLeaderboard(weekly.week) : getArcadeLeaderboard(course)).catch(() => null);
        if (Array.isArray(lb)) setLeaderboard(lb);
      }
    } catch (e) {
      // The request itself failed; the server never answered.
      if (post) keep(post); else setSaveErr(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }, [saving, saved, user, profile.name, finalTotal, finalMode, finalSeed, finalPars, sessionToken, finalWeekly, scorecard]);
  useEffect(() => { saveScoreRef.current = saveScore; }, [saveScore]);

  // Rounds and minigames that finished offline post when the game opens or the connection returns. Also
  // every 30 s: a dead server or a flaky signal never fires "online".
  useEffect(() => {
    if (postStatus !== "queued") queuedCourseRef.current = null; // another round is on: a late answer isn't about it
    const flush = () => {
      const accountName = profileRef.current?.name ?? "";
      if (user && !accountName && mergedForRef.current !== user.id) return; // just signed in: the name is still on its way
      void flushPending(
        localStorage,
        { uid: user?.id, accountName, choice: readBoardChoice(localStorage), getToken: sessionToken },
        (p, name, token) => (p.week != null && p.scores ? submitWeeklyScore(name, p.week, p.scores, token)
          : p.strokes < 0 ? submitMiniScore(name, -p.strokes, p.course, token) : submitArcadeScore(name, p.strokes, p.course, token)),
      ).then((posted) => {
        setMiniPost((m) => { const as = m?.status === "queued" && posted.get(m.course); return as ? { status: "posted", as } : m; });
        const as = queuedCourseRef.current && posted.get(queuedCourseRef.current);
        if (!as) return;
        setPostedAs(as); setSaved(true); setPostStatus(null);
      });
    };
    const retry = () => { if (navigator.onLine) flush(); };
    retry();
    const timer = setInterval(retry, 30_000);
    window.addEventListener("online", flush);
    return () => { clearInterval(timer); window.removeEventListener("online", flush); };
  }, [user, sessionToken, postStatus]);

  // Auto-save the round to the leaderboard when the results screen appears
  // (skips practice / pass-&-play / online matches, and a pending or skipped ask).
  useEffect(() => {
    if (screen !== "gameComplete") return;
    if (finalPracticeHole != null || finalOnline) return;
    if (finalMode === "tour" && isProTourSeed(finalSeed) && !finalWeekly) return; // the real 2026 courses only have the weekly board
    if (saved || saving || postStatus || saveErr) return; // after an error only "Retry save" tries again, or this would post in a loop
    // eslint-disable-next-line react-hooks/set-state-in-effect -- genuine effect: posts to the leaderboard once the results screen is committed
    void saveScore();
  }, [screen, finalPracticeHole, finalOnline, finalMode, finalSeed, finalWeekly, saved, saving, postStatus, saveErr, saveScore]);

  // The guest answered the name prompt: remember it and carry on posting.
  const answerNamePrompt = useCallback((c: BoardChoice) => {
    writeBoardChoice(localStorage, c);
    setBoardChoice(c);
    const p = namePrompt;
    setNamePrompt(null);
    p?.resume(c);
  }, [namePrompt]);
  // "Post my scores" after an earlier Skip: forget the Skip and ask again.
  const reaskBoardName = useCallback((resume: (c: BoardChoice) => void) => {
    writeBoardChoice(localStorage, null);
    setBoardChoice(null);
    setNamePrompt({ error: null, resume });
  }, []);
  // The name the boards show for this player (highlights "my" row).
  const myBoardName = user ? (profile.name.trim() || "Player") : boardChoice?.kind === "name" ? boardChoice.name : null;

  // Share a challenge link that replays this exact round (mode + seed).
  // Render the finished round to an image and share it (or download as fallback).
  const shareCard = useCallback(async () => {
    track("share_tap");
    const total = finalTotal;
    const isDaily = finalMode === "daily";
    const name = profile.name.trim() || "A friend";
    // Solo rounds already have a replay (with flight paths for the hole map);
    // anything else (Pass & Play, online, practice) gets a card without the map.
    const r = lastReplay ?? buildReplay({
      mode: finalMode, seed: finalSeed, name,
      scores: finalPars.map((p, i) => scorecard[i] ?? p), pars: finalPars, paths: [],
    });
    const card = replayCard(r, finalPracticeHole ?? 1);
    const dailyDate = isDaily ? dailyDateLabel(finalSeed) : null;
    const kicker = finalPracticeHole != null ? "Practice" : finalWeekly ? `Weekly Tour Stop · ${finalWeekly.name}` : dailyDate ? `Daily Challenge · ${dailyDate}` : card.stop ?? (finalMode === "ranked" ? "Ranked" : "Round");
    // A challenge link when the round is replayable as-is (fixed courses, the Daily, tour courses at full length), else just the app.
    const canLink = finalPracticeHole == null
      && (finalMode === "course" || finalMode === "winthrop" || finalMode === "olympus" || finalMode === "daily" || (finalMode === "tour" && isChallengeTourSeed(finalSeed)));
    const link = `${location.origin}${location.pathname}${canLink ? `?ch=${challengeParam(finalMode, finalSeed, total, name)}` : ""}`;
    const text = shareText(card, {
      link,
      daily: dailyDate ? { date: dailyDate, stars: finalDailyStars?.earned ?? 0 } : undefined,
      vs: finalChallenge && finalPracticeHole == null ? { name: finalChallenge.name, score: finalChallenge.score } : undefined,
      streak: isDaily ? dailyStreak(keptDays, finalSeed, streakState.frozenDays) : undefined,
      weekly: finalWeekly ? { rank: saved && postedAs && Array.isArray(leaderboard) ? (leaderboard.findIndex((row) => row.name === postedAs) + 1 || null) : null } : undefined,
    });

    const flash = (msg: string) => { setCardMsg(msg); window.setTimeout(() => setCardMsg(null), 2200); };
    const blob = await renderShareCard(r, card, kicker).catch(() => null);
    // 1) Native share sheet with the card image + text and link (mobile). If the
    //    sheet opens we're done, success OR cancel; never fall back to a download.
    try {
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
      const file = blob ? new File([blob], "disc-golf-arcade.png", { type: "image/png" }) : null;
      if (file && nav.canShare?.({ files: [file] })) {
        await nav.share({ files: [file], text });
        return;
      }
      if (!file && nav.share) { await nav.share({ text }); return; }
    } catch { return; /* cancelled/failed: do nothing */ }
    // 2) No share sheet (desktop): copy the card image and the text together
    //    (the paste target picks one), else the image alone, else the text.
    const CI = (window as unknown as { ClipboardItem?: typeof ClipboardItem }).ClipboardItem;
    if (blob && CI && navigator.clipboard?.write) {
      try {
        await navigator.clipboard.write([new CI({ [blob.type]: blob, "text/plain": new Blob([text], { type: "text/plain" }) })]);
        flash("Scorecard + link copied");
        return;
      } catch { /* mixed items unsupported */ }
      try {
        await navigator.clipboard.write([new CI({ [blob.type]: blob })]);
        flash("Scorecard copied to clipboard");
        return;
      } catch { /* image clipboard unsupported: fall back to text */ }
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        flash("Share text copied to clipboard");
        return;
      }
    } catch { /* ignore */ }
    flash("Sharing isn't available here");
  }, [finalTotal, finalPars, finalMode, finalSeed, finalPracticeHole, finalDailyStars, finalChallenge, keptDays, streakState.frozenDays, scorecard, profile.name, lastReplay, finalWeekly, saved, postedAs, leaderboard]);

  // When a hole finishes, record/show the best-ever strokes for that hole.
  // Only for premade courses (Glendoveer, Winthrop, Olympus, tour venues) — the
  // daily course's holes change every day.
  useEffect(() => {
    if (screen !== "holeComplete") return;
    const g = stateRef.current;
    const courseKey = g ? courseHoleBestKey(g.mode, g.seed) : null;
    if (!g || (g.mode !== "course" && !courseKey) || g.practice || g.career || g.mini) { setHoleBestNote(null); return; }
    const idx = g.holeIndex;
    const s = g.scores[idx];
    if (typeof s !== "number") return;
    const courseBests = courseKey ? readCourseHoleBest() : null;
    const bests = courseBests ? (Array.isArray(courseBests[courseKey!]) ? courseBests[courseKey!] : []) : holeBestRef.current;
    const prev = typeof bests[idx] === "number" ? bests[idx] : null;
    const isNew = prev == null || s < prev;
    const best = isNew ? s : prev;
    if (isNew) {
      const arr = bests.slice();
      arr[idx] = s;
      for (let i = 0; i < idx; i++) arr[i] ??= null; // no holes in the JSON array
      try {
        if (courseBests) localStorage.setItem(COURSEHOLEBEST_KEY, JSON.stringify({ ...courseBests, [courseKey!]: arr }));
        else { holeBestRef.current = arr; localStorage.setItem(HOLEBEST_KEY, JSON.stringify(arr)); }
      } catch { /* ignore */ }
      saveProgress();
    }
    setHoleBestNote({ best: best as number, isNew });
  }, [screen, saveProgress]);

  // Keyboard
  useEffect(() => {
    function onDown(e: KeyboardEvent) {
      // P (pad Start) toggles the in-round menu; Esc also closes it.
      if (pausedRef.current) {
        if (e.key === "p" || e.key === "P" || e.key === "Escape") setPauseMenu(null);
        // Up/down walk the menu buttons; a pad's A (synthetic Space) presses the focused one.
        const items = [...(pauseRef.current?.querySelectorAll("button") ?? [])];
        const at = items.indexOf(document.activeElement as HTMLButtonElement);
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          items[(at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
        }
        if (e.key === " " && !e.isTrusted && at >= 0) items[at].click();
        return;
      }
      // One Shot's result card (the only mini that waits "holed") is a menu too, not play.
      const shotCard = stateRef.current?.mini && stateRef.current.phase === "holed";
      const inRound = (screenRef.current === "playing" && !shotCard) || screenRef.current === "holeComplete";
      // Menus (title hub, panels, results) by pad: the stick / d-pad moves focus between the
      // top layer's buttons, A presses the focused one, B closes the panel. Esc closes it
      // from a keyboard too (below); keyboard arrows stay native so menus still scroll.
      if (!inRound && !e.isTrusted && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(e.key)) {
        const items = [...menuLayer(document).querySelectorAll<HTMLElement>(MENU_FOCUSABLE)].filter((el) => el.getClientRects().length);
        const at = items.indexOf(document.activeElement as HTMLElement);
        if (e.key === " ") { if (at >= 0) items[at].click(); return; }
        const next = at < 0 ? 0 : spatialNext(items.map((el) => el.getBoundingClientRect()), at, e.key);
        document.documentElement.dataset.pad = ""; // ring on (globals.css): a pad press isn't keyboard focus to the browser
        items[next]?.focus();
        items[next]?.scrollIntoView({ block: "nearest" });
        return;
      }
      if (!inRound && e.key === "Tab") { const to = tabWrap(menuLayer(document), document.activeElement, e.shiftKey); if (to) { e.preventDefault(); to.focus(); } return; }
      // Don't hijack keys while the user is typing in a field — otherwise
      // preventDefault on Space/Enter would block spaces in names (e.g. lobby
      // names, the leaderboard save box) and the disc/stance shortcuts would
      // fire on every keystroke.
      const t = e.target as HTMLElement | null;
      // The lesson card auto-focuses Next: Space/Enter press it natively; every other key
      // (discs, B/F, arrows, P pause) still reaches the game below.
      if ((e.key === " " || e.key === "Enter") && t?.closest?.("[data-testid=tutorial]")) return;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      // Only swallow Space/Enter/arrows mid-round. On the menus they stay native,
      // so a focused button activates and the menu scrolls (Space used to start
      // a surprise round from the title hub instead).
      if (!inRound && e.key === "Escape") topClose()?.click();
      if (inRound && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ", "Enter"].includes(e.key)) e.preventDefault();
      // Arrow keys aim like a drag (the first press starts from half power and the
      // auto-aim); Space/Enter throws, Escape cancels.
      const g = stateRef.current;
      const dr = dragRef.current;
      const kbAim = dr.active && !!dr.kb;
      if (screenRef.current === "playing" && g?.phase === "aim" && !g.replay && (!dr.active || kbAim)) {
        const next = keyAim(g.angle, kbAim ? g.power : KEY_AIM_START_POWER, e.key);
        if (next) {
          if (!dr.active) fastRef.current = false;
          g.angle = next.angle; g.power = next.power;
          const pull = pullFor(next.angle, next.power, MAX_DRAG);
          dragRef.current = { active: true, kb: true, ax: 0, ay: 0, cx: pull.x, cy: pull.y };
          return;
        }
        if (kbAim && (e.key === " " || e.key === "Enter" || e.key === "Escape")) {
          dr.active = false;
          if (e.key !== "Escape" && g.power > CANCEL_POWER) throwDisc();
          else g.power = 0;
          return;
        }
      }
      if ((e.key === "p" || e.key === "P") && inRound && !stateRef.current?.replay) { openPauseMenu(); return; }
      if (e.key >= "1" && e.key <= "9") {
        const n = Number(e.key) - 1; // number keys pick bag slots
        if (n < activeBagRef.current.length) selectDisc(discIndexByKey(activeBagRef.current[n]));
      }
      const cycled = cycleBag(activeBagRef.current, ADV_DISCS[discIndexRef.current]?.key, e.key);
      if (cycled) selectDisc(discIndexByKey(cycled));
      if (e.key === "b" || e.key === "B") setThrowStyle("BH");
      if (e.key === "f" || e.key === "F") setThrowStyle("FH");
      if ((e.key === " " || e.key === "Enter") && screenRef.current === "holeComplete") nextHole();
      if ((e.key === " " || e.key === "Enter") && screenRef.current === "playing" && stateRef.current?.phase === "fly" && !stateRef.current.replay) fastRef.current = true;
    }
    window.addEventListener("keydown", onDown);
    return () => window.removeEventListener("keydown", onDown);
  }, [nextHole, selectDisc, throwDisc, openPauseMenu]);

  // Back on Android closes the top panel or the replay, or pauses the round; from the Paused screen it
  // leaves (the round resumes later), so Back never traps anyone here.
  useBackButton(() => {
    if (pauseMenu?.leave) return () => setPauseMenu(null);
    if (screen === "playing" || screen === "holeComplete") return replayView ? endReplay : pauseMenu ? null : openPauseMenu;
    const close = topClose();
    return close ? () => close.click() : null;
  });

  // Gamepad: replay the pad as the keys the keydown handler above reads. Polls only
  // while a pad is connected (Chrome reports one after its first button press).
  useEffect(() => {
    let raf = 0;
    const held = new Map<string, number>();
    function poll(now: number) {
      const pad = Array.from(navigator.getGamepads?.() ?? []).find((p) => p?.connected);
      if (!pad) { raf = 0; held.clear(); return; }
      for (const key of padPresses(padKeys(pad), held, now)) window.dispatchEvent(new KeyboardEvent("keydown", { key, cancelable: true }));
      raf = requestAnimationFrame(poll);
    }
    function start() { if (!raf) raf = requestAnimationFrame(poll); }
    const ringOff = () => { delete document.documentElement.dataset.pad; };
    window.addEventListener("gamepadconnected", start);
    window.addEventListener("pointerdown", ringOff);
    start();
    return () => { window.removeEventListener("gamepadconnected", start); window.removeEventListener("pointerdown", ringOff); cancelAnimationFrame(raf); };
  }, []);

  // Main loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx0 = canvas.getContext("2d");
    if (!ctx0) return;
    const ctx = ctx0;

    function spawnBurst(x: number, y: number, colors: string[], n: number, speed: number, grav = 0.04, life = 26) {
      const ps = particlesRef.current;
      for (let i = 0; i < n; i++) {
        const ang = Math.random() * Math.PI * 2;
        const sp = speed * (0.35 + Math.random() * 0.65);
        ps.push({
          x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - speed * 0.4, g: grav,
          life: life * (0.6 + Math.random() * 0.4), max: life,
          color: colors[(Math.random() * colors.length) | 0], size: 1 + Math.random() * 1.6,
        });
      }
      if (ps.length > 400) ps.splice(0, ps.length - 400);
    }
    // Reduced motion: no screen shake and a lighter confetti shower.
    const reduceMotion = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function shake(mag: number) {
      if (reduceMotion) return;
      shakeRef.current = { until: performance.now() + 160, mag };
    }

    function update() {
      const g = stateRef.current;
      if (!g || screenRef.current !== "playing" || pausedRef.current) return;
      const hole = g.roundHoles[g.holeIndex];
      const maxCam = Math.max(0, hole.worldH - H);
      const basketCamX = camXFor(hole, hole.basket.x);
      const teeCamX = camXFor(hole, hole.tee.x);

      // Rival ghosts: (re)build the field when the hole changes — the tournament
      // field, or your recurring Career rivals on a played event.
      if (tournamentPlayRef.current && tournamentRef.current && !tournamentRef.current.finished && tournDef(tournamentRef.current.id)) {
        if (ghostsRef.current?.holeIndex !== g.holeIndex) {
          ghostsRef.current = buildTournGhosts(tournamentRef.current, tournDef(tournamentRef.current.id)!, g.holeIndex, hole, performance.now());
        }
      } else if (careerPlayRef.current && careerRef.current && careerFieldRef.current) {
        if (ghostsRef.current?.holeIndex !== g.holeIndex) {
          const racers = careerCardRacers(careerFieldRef.current, g.holeIndex);
          ghostsRef.current = buildRacerGhosts(careerRef.current.seed >>> 0, g.holeIndex, hole, racers, performance.now());
        }
      } else if (rankedPlayRef.current && rankedFieldRef.current) {
        if (ghostsRef.current?.holeIndex !== g.holeIndex) {
          const racers = rankedCardRacers(rankedFieldRef.current, g.holeIndex);
          ghostsRef.current = buildRacerGhosts(g.seed >>> 0, g.holeIndex, hole, racers, performance.now());
        }
      } else if (ghostsRef.current) {
        ghostsRef.current = null;
      }

      // Intro fly-over: hold on the basket, then pan down to the tee, then play.
      if (g.phase === "intro") {
        const HOLD = 26;
        const PAN = 60;
        g.introT += 1;
        if (g.introT <= HOLD) {
          g.camY = 0;
          g.camX = basketCamX;
        } else {
          const p = Math.min(1, (g.introT - HOLD) / PAN);
          const sp = p * p * (3 - 2 * p); // smoothstep
          g.camY = sp * maxCam;
          g.camX = basketCamX + sp * (teeCamX - basketCamX);
        }
        if (g.introT >= HOLD + PAN) {
          g.camY = maxCam;
          g.camX = teeCamX;
          g.phase = "aim";
          equipForLie(); // tee shot: clubs up to a straight driver
        }
        camRef.current = { x: g.camX, y: g.camY };
        return;
      }

      // Camera follows the disc, keeping it ~66% down so the fairway ahead shows
      // — and centered horizontally on wide holes, panning as the hole curves.
      const camTarget = Math.min(maxCam, Math.max(0, g.disc.y - H * 0.66));
      g.camY += (camTarget - g.camY) * 0.16;
      g.camX += (camXFor(hole, g.disc.x) - g.camX) * 0.16;
      camRef.current = { x: g.camX, y: g.camY };

      // Replay: fly the disc along the recorded paths instead of the physics.
      if (g.replay) {
        const rp = g.replay;
        const now = performance.now();
        if (!rp.ended) rp.clock += (rp.lastT ? Math.min(100, now - rp.lastT) : 0) * rp.speed;
        rp.lastT = now;
        const shots = rp.data.paths[g.holeIndex] ?? [];
        const fr = replayFrame(shots, rp.clock);
        g.phase = "fly"; // hides the aim line; draws the disc (and live trail) in flight
        g.disc.x = fr.x; g.disc.y = fr.y; g.disc.vx = 0; g.disc.vy = 0;
        g.h = fr.lift;
        g.shotPaths = shots.filter((p) => p.length).slice(0, fr.done);
        g.trailBuf = fr.trail;
        const throws = fr.done + (fr.flying >= 0 ? 1 : 0);
        if (fr.flying >= 0 && fr.flying !== rp.lastFlying) { audioRef.current?.sfx("throw"); }
        if (fr.flying < 0 && rp.lastFlying >= 0 && fr.done === shots.filter((p) => p.length).length) audioRef.current?.sfx("chains");
        rp.lastFlying = fr.flying;
        if (throws !== g.throws) { g.throws = throws; syncHud(); }
        if (fr.finished && !rp.ended) {
          filmRef.current?.stop(true);
          if (g.holeIndex + 1 < g.roundHoles.length) {
            // Like normal play: a hole's score joins the card as you walk off it
            // (the last hole stays live on the HUD via g.throws).
            g.scores[g.holeIndex] = rp.data.scores[g.holeIndex];
            g.holeIndex += 1;
            Object.assign(g, freshHole(g.roundHoles[g.holeIndex]));
            rp.clock = 0; rp.lastT = 0; rp.lastFlying = -1;
          } else {
            rp.ended = true;
            setReplayView((v) => (v ? { ...v, ended: true } : v));
          }
          syncHud();
        }
        return;
      }

      if (g.phase === "aim") {
        // Aim + power are driven by the pointer drag handlers; nothing to do here.
      } else if (g.phase === "fly") {
        const d = g.disc;
        const disc = ADV_DISCS[g.discIndex];
        const f: Flight = { x: d.x, y: d.y, vx: d.vx, vy: d.vy, h: g.h, vh: g.vh, fadeTurn: g.fadeTurn };
        const res = stepFlight(f, disc, g.fadeSign, g.path, hole, g.release, { catchR: catchRFor(hole, g.rest, g.skill.catchR * (g.momentum ?? 1)), windMul: g.skill.windMul, ghostTrees: g.ghostTrees });
        d.x = f.x;
        d.y = f.y;
        d.vx = f.vx;
        d.vy = f.vy;
        g.h = f.h;
        g.vh = f.vh;
        g.fadeTurn = f.fadeTurn;
        g.trailBuf.push({ x: d.x, y: d.y }); // record the real flight curve
        if (res.treeHit) {
          audioRef.current?.sfx("tree");
          spawnBurst(d.x, d.y, ["#2f6b22", "#3f8a2e", "#56a541"], 10, 1.6);
          shake(2);
        }

        if (g.mini?.kind === "shot" && res.status !== "fly") {
          const { stars, ft } = shotStars(res.status, d, hole);
          const wet = hole.water.some((w) => d.x > w.x && d.x < w.x + w.w && d.y > w.y && d.y < w.y + w.h) && res.status === "ob";
          if (res.status === "hole") { d.x = hole.basket.x; d.y = hole.basket.y; rattleRef.current = performance.now(); }
          d.vx = 0; d.vy = 0;
          g.shotPaths.push(g.trailBuf); g.trailBuf = [];
          g.phase = "holed"; // holedAt stays null: the board waits under the result card
          audioRef.current?.sfx(res.status === "hole" ? "basket" : wet ? "water" : stars ? "chains" : "tree");
          if (wet) spawnBurst(d.x, d.y, ["#5b8fc4", "#9cc4e8", "#3a6ea5"], 16, 1.8);
          else if (stars) { spawnBurst(d.x, d.y, ["#36D7B7", "#f5d24a", "#fff"], stars * 14, 2, 0.05, 36); vibrate([15, 30, 15]); }
          finishShot(g.mini.station, stars, ft, wet);
        } else if (g.mini && g.mini.kind !== "shot" && res.status !== "fly") {
          const m = g.mini, kind = g.mini.kind;
          const endMini = (coins: number) => {
            addCoins(coins);
            audioRef.current?.sfx("win");
            setMiniResult({ kind, makes: m.makes, best: m.best, points: m.points, coins });
            stateRef.current = null;
            setScreen("title");
          };
          if (m.kind === "putt") {
            if (res.status === "hole") {
              d.vx = 0; d.vy = 0; d.x = hole.basket.x; d.y = hole.basket.y;
              audioRef.current?.sfx("basket"); vibrate([15, 30, 15]); rattleRef.current = performance.now();
              spawnBurst(hole.basket.x, hole.basket.y, ["#36D7B7", "#f5d24a", "#ffffff"], 50, 2.4, 0.05, 40);
              m.makes += 1; m.best = puttFeet(m.station); m.station += 1;
              const nh = puttHole(m.station); g.roundHoles[0] = nh;
              Object.assign(g, freshHole(nh)); g.mini = m; g.phase = "aim"; equipForMini(g, nh);
              syncHud();
            } else {
              audioRef.current?.sfx("tree"); shake(2);
              endMini(m.makes * 12 + Math.round(m.best * 0.5));
            }
          } else {
            const tr = targetRadiusPx(m.station);
            const distPx = Math.hypot(d.x - hole.basket.x, d.y - hole.basket.y);
            const pts = res.status === "hole" ? 100 : distPx < tr ? Math.round((1 - distPx / tr) * 90) + 10 : 0;
            m.points += pts; m.attempts += 1;
            if (pts >= 80) { spawnBurst(d.x, d.y, ["#36D7B7", "#f5d24a", "#fff"], 40, 2, 0.05, 36); audioRef.current?.sfx("basket"); vibrate([15, 30, 15]); }
            else if (pts > 0) { spawnBurst(d.x, d.y, ["#36D7B7", "#9cc4e8"], 16, 1.4); audioRef.current?.sfx("chains"); }
            else { audioRef.current?.sfx("tree"); shake(2); }
            m.lastPts = pts;
            if (m.attempts >= m.total) endMini(Math.round(m.points / 2));
            else { const nh = targetHole(m.station + 1); m.station += 1; g.roundHoles[0] = nh; Object.assign(g, freshHole(nh)); g.mini = m; g.phase = "aim"; equipForMini(g, nh); syncHud(); }
          }
        } else if (res.status === "hole") {
          g.phase = "holed";
          g.holedAt = performance.now();
          d.vx = 0;
          d.vy = 0;
          d.x = hole.basket.x;
          d.y = hole.basket.y;
          g.trailBuf.push({ x: hole.basket.x, y: hole.basket.y });
          g.shotPaths.push(g.trailBuf);
          g.shotDiscs.push(ADV_DISCS[g.discIndex].key); // the disc that flew it, for Disc Mastery
          g.trailBuf = [];
          if (g.online && onlineRef.current) sendThrows(onlineRef.current, g.holeIndex, g.shotPaths);
          audioRef.current?.sfx("basket");
          vibrate([15, 30, 15]);
          rattleRef.current = performance.now();
          syncHud(); // in the basket: 0 ft to the pin
          const under = g.throws < hole.par;
          // Equipped hole-out celebration: a bigger pop when you're under par.
          const cel = cosmeticByKey(CELEBRATIONS, celebrationRef.current) ?? CELEBRATIONS[0];
          const nBursts = cel.bursts ?? 1;
          for (let b = 0; b < nBursts; b++) {
            const ox = nBursts > 1 ? (Math.random() - 0.5) * 24 : 0;
            const oy = nBursts > 1 ? (Math.random() - 0.5) * 24 : 0;
            spawnBurst(hole.basket.x + ox, hole.basket.y + oy, cel.colors, Math.round(cel.count * (under ? 1.5 : 1)), cel.speed * (under ? 1.1 : 1), cel.grav, cel.life);
          }
          // Aces and eagles-or-better get a moment: a gold callout, a confetti
          // shower over the basket and a longer pause before the hole card.
          if (g.throws === 1 || hole.par - g.throws >= 2) {
            const sl = scoreLabel(g.throws, hole.par);
            g.flash = { text: `${sl.name.replace("!", "").toUpperCase()}!`, sub: g.throws === 1 ? "HOLE IN ONE" : `${g.throws - hole.par} ON A PAR ${hole.par}`, gold: true, at: performance.now() };
            const n = reduceMotion ? 1 : 5;
            for (let b = 0; b < n; b++) {
              spawnBurst(hole.basket.x + (b - (n - 1) / 2) * 36, hole.basket.y - 14 - Math.random() * 18, ["#f5d24a", "#36D7B7", "#ffffff", "#ff7ab6"], 40, 2.6, 0.06, 60);
            }
            vibrate([30, 40, 30, 40, 120]);
          }
        } else if (res.status === "ob" || res.status === "oob") {
          // OUT OF BOUNDS: +1 and play from where it crossed the line.
          // resolvePenalty encapsulates the rule (water/ob kind, +1 stroke, and
          // the new lie: drop zone if any, else the last in-bounds point).
          const pen = resolvePenalty(res.status, hole, { x: f.x, y: f.y }, g.trailBuf, g.rest, isTeeLie(hole, g.rest));
          const inWater = pen.kind === "water";
          audioRef.current?.sfx(inWater ? "water" : "tree");
          vibrate(60);
          spawnBurst(
            f.x, f.y,
            inWater ? ["#5b8fc4", "#9cc4e8", "#3a6ea5"] : ["#cfd8dc", "#9aa4b2"],
            inWater ? 16 : 8, inWater ? 1.8 : 1.2,
          );
          shake(inWater ? 3 : 2);
          const lie = pen.lie ?? g.rest;
          g.throws += pen.strokes;
          g.flash = { text: pen.dz ? "OB — DROP ZONE" : "OUT OF BOUNDS", at: performance.now() };
          offerTip(pen.dz ? ["dz", "ob"] : ["ob"]);
          d.x = lie.x;
          d.y = lie.y;
          d.vx = 0;
          d.vy = 0;
          g.h = 0;
          g.vh = 0;
          g.rest = { x: lie.x, y: lie.y };
          g.shotPaths.push(g.trailBuf); // the curve out to where it crossed OB
          g.shotDiscs.push(ADV_DISCS[g.discIndex].key); // the disc that flew it, for Disc Mastery
          g.trailBuf = [];
          if (g.online && onlineRef.current) sendThrows(onlineRef.current, g.holeIndex, g.shotPaths);
          g.angle = aimAt(g.rest, hole.basket);
          g.phase = "aim";
          equipForLie(); // re-club for the new lie
          syncHud();
        } else if (res.status === "stop") {
          // Came to rest. If it's in a hazard (sand), +1 but play where it lies.
          d.vx = 0;
          d.vy = 0;
          g.rest = { x: d.x, y: d.y };
          // Chains rattle when it stops just short of the basket (a near miss).
          const distPin = Math.hypot(d.x - hole.basket.x, d.y - hole.basket.y);
          if (distPin < CATCH_R * 2.4) {
            audioRef.current?.sfx("chains");
            rattleRef.current = performance.now();
          }
          const pen = resolvePenalty("stop", hole, { x: d.x, y: d.y }, g.trailBuf, g.rest);
          if (pen.kind === "sand") {
            g.throws += pen.strokes;
            g.flash = { text: "HAZARD", at: performance.now() };
            offerTip(["hazard"]);
            spawnBurst(d.x, d.y, ["#d9c089", "#c4a96b"], 12, 1.4);
            audioRef.current?.sfx("tree");
            vibrate(60);
            syncHud();
          }
          g.shotPaths.push(g.trailBuf);
          g.shotDiscs.push(ADV_DISCS[g.discIndex].key); // the disc that flew it, for Disc Mastery
          g.trailBuf = [];
          if (g.online && onlineRef.current) sendThrows(onlineRef.current, g.holeIndex, g.shotPaths);
          g.angle = aimAt(g.rest, hole.basket); // auto-aim at the basket
          g.phase = "aim";
          equipForLie(); // re-club for the new lie
          syncHud(); // the new lie: distance to the pin for the side column
        }
      } else if (g.phase === "holed") {
        if (g.holedAt && performance.now() - g.holedAt > (g.flash?.gold ? 1700 : 850)) {
          g.scores[g.holeIndex] = g.throws;
          // Momentum was retired with the Mental skill, so this is always neutral (1)
          // now — kept wired so the call site is ready if momentum ever returns.
          g.momentum = momentumAfter(g.skill, g.throws, g.roundHoles[g.holeIndex].par);
          persistResume(g); // snapshot a resumable solo round after each hole
          // Online: record my hole, broadcast my full card (self-healing against
          // dropped messages), and show the live leaderboard.
          if (g.online && onlineRef.current) {
            const o = onlineRef.current;
            const scores = g.scores.slice(0, g.holeIndex + 1).map((x) => x ?? 0);
            const total = scores.reduce((a, b) => a + b, 0);
            const thru = g.holeIndex + 1;
            onlineScoresRef.current = { ...onlineScoresRef.current, [o.myId]: { name: o.myName, scores, total, thru } };
            setOnlineScores(onlineScoresRef.current);
            if (onlineStartedRef.current) saveLobbyCard(onlineStartedRef.current, scores);
            void o.channel.send({ type: "broadcast", event: "score", payload: { id: o.myId, name: o.myName, scores, total, thru } });
            setOnlineView({ hole: g.holeIndex, par: g.roundHoles[g.holeIndex].par, myId: o.myId });
            setScreen("holeComplete");
            syncHud();
            return;
          }
          if (tournamentPlayRef.current && tournamentRef.current && !tournamentRef.current.finished && tournDef(tournamentRef.current.id)) {
            const myRoundSoFar = g.scores.reduce((a, b) => a + (b ?? 0), 0);
            setTournLiveView({ rows: tournLiveStandings(tournamentRef.current, tournDef(tournamentRef.current.id)!, myRoundSoFar, g.holeIndex + 1), thru: g.holeIndex + 1 });
          } else if (careerPlayRef.current && careerRef.current && careerFieldRef.current) {
            // Live top-10 after each hole, same as a tournament — you vs the field.
            const myScores = g.scores.slice(0, g.holeIndex + 1).map((x) => x ?? 0);
            const parThru = g.roundHoles.slice(0, g.holeIndex + 1).reduce((s, h) => s + h.par, 0);
            const rows = careerLiveStandings(careerFieldRef.current, `${careerRef.current.name} (you)`, myScores, g.holeIndex + 1, parThru);
            setTournLiveView({ rows, thru: g.holeIndex + 1 });
          } else if (rankedPlayRef.current && rankedFieldRef.current) {
            // Ranked: live board of you vs the AI field after each hole.
            const myScores = g.scores.slice(0, g.holeIndex + 1).map((x) => x ?? 0);
            const parThru = g.roundHoles.slice(0, g.holeIndex + 1).reduce((s, h) => s + h.par, 0);
            const rows = careerLiveStandings(rankedFieldRef.current, "You", myScores, g.holeIndex + 1, parThru);
            setTournLiveView({ rows, thru: g.holeIndex + 1 });
          } else {
            setTournLiveView(null);
          }
          setScreen("holeComplete");
          syncHud();
        }
      }

      // Step the particles (cheap Euler + drag).
      const ps = particlesRef.current;
      for (let i = ps.length - 1; i >= 0; i--) {
        const pt = ps[i];
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.vy += pt.g;
        pt.vx *= 0.95;
        pt.vy *= 0.95;
        pt.life -= 1;
        if (pt.life <= 0) ps.splice(i, 1);
      }
    }

    let windAt = 0; // when the wind was last drawn
    function draw() {
      const g = stateRef.current;
      if (!g) return;
      const hole = g.roundHoles[g.holeIndex];
      const cam = g.camY; // world→screen: screenY = worldY - cam
      const camX = g.camX; // world→screen: screenX = worldX - camX

      // Active ground/course theme (re-tints normal grass; hazard rough keeps
      // its warning colors).
      const ground = cosmeticByKey(GROUND_THEMES, hole.theme ?? DEFAULT_GROUND_THEME) ?? GROUND_THEMES[0];
      const ink = themeInk(ground.fairway); // high-contrast ink for the basket ring + aim line
      const treeStyle = treeStyleFor(hole.theme); // per-course tree palette (winter, autumn, ...)

      // Everything outside the fairway is rough — out of bounds normally, or
      // olive-tinted hazard ground on rope-lined holes (+1, play where it lies).
      // (Shared with the dev hole sheet: components/game/draw.ts drawRough.)
      drawRough(ctx, hole, ground, cam, W, H);
      // Letterbox the spare space around the board in the same colour.
      const area = playAreaRef.current;
      const roughFill = hole.roughIsHazard ? "#535426" : ground.rough;
      if (area && area.dataset.letterbox !== roughFill) { area.dataset.letterbox = roughFill; area.style.backgroundColor = roughFill; }

      // All world-space drawing below is shifted by the horizontal camera (and
      // jolted briefly by impacts); screen-fixed UI restores afterwards.
      const shk = shakeRef.current;
      const shakeLeft = Math.max(0, shk.until - performance.now()) / 160;
      const jx = shakeLeft > 0 ? (Math.random() - 0.5) * shk.mag * 2 * shakeLeft : 0;
      const jy = shakeLeft > 0 ? (Math.random() - 0.5) * shk.mag * 2 * shakeLeft : 0;
      ctx.save();
      ctx.translate(-camX + jx, jy);
      // The hole itself — fairway ribbon, water, OB zones, sand, walls, drop zone
      // and tee pad — drawn by the same code the dev hole sheet uses.
      drawHoleFeatures(ctx, hole, ground, cam);

      // Best-round ghost: your record round's flight lines on this hole.
      if (ghostRef.current && showGhostRef.current && !g.practice) {
        const hp = ghostRef.current[g.holeIndex];
        if (Array.isArray(hp)) {
          ctx.strokeStyle = "rgba(245,210,74,0.7)";
          ctx.setLineDash([2, 4]);
          ctx.lineWidth = 1.25;
          for (const path of hp) {
            if (!Array.isArray(path) || path.length < 2) continue;
            ctx.beginPath();
            ctx.moveTo(path[0].x, path[0].y - cam);
            for (let i = 1; i < path.length; i++) ctx.lineTo(path[i].x, path[i].y - cam);
            ctx.stroke();
            const end = path[path.length - 1];
            ctx.fillStyle = "rgba(245,210,74,0.9)";
            ctx.fillRect(end.x - 1.5, end.y - cam - 1.5, 3, 3);
          }
          ctx.setLineDash([]);
        }
      }

      // Ghost trail: the actual curved flight path of each earlier shot on this
      // hole, with a dot where each came to rest.
      for (const path of g.shotPaths) {
        if (path.length < 2) continue;
        ctx.strokeStyle = "rgba(255,255,255,0.3)";
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1.25;
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(path[0].x, path[0].y - cam);
        for (let i = 1; i < path.length; i++) ctx.lineTo(path[i].x, path[i].y - cam);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineJoin = "miter";
        const end = path[path.length - 1];
        ctx.fillStyle = "rgba(255,255,255,0.5)";
        ctx.beginPath();
        ctx.arc(end.x, end.y - cam, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      const rattleAge = performance.now() - rattleRef.current;
      const rattle = rattleAge < 420 ? Math.sin(rattleAge * 0.09) * (1 - rattleAge / 420) * 1.6 : 0;
      // Target-practice rings (drawn on the ground around the bullseye basket).
      if (g.mini?.kind === "target" || g.mini?.kind === "shot") {
        const tx = hole.basket.x, ty = hole.basket.y - cam, tr = targetRadiusPx(g.mini.station);
        const [r3, r2, r1] = g.mini.kind === "shot" ? STAR_RINGS : [tr * 0.33, tr * 0.66, tr];
        const rings: [number, string][] = [[r1, "rgba(226,59,59,0.18)"], [r2, "rgba(245,210,74,0.20)"], [r3, "rgba(54,215,183,0.28)"]];
        for (const [r, fill] of rings) {
          ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(tx, ty, r, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(tx, ty, r, 0, Math.PI * 2); ctx.stroke();
        }
      }
      drawBasket(ctx, hole.basket.x + rattle, hole.basket.y - cam, catchRFor(hole, g.rest, g.skill.catchR * (g.momentum ?? 1)), cosmeticByKey(BASKET_SKINS, basketSkinRef.current), ink.ring);
      for (const tr of hole.trees) {
        // A tree you're stuck right behind goes translucent — a cue that this
        // throw passes through it (the aim line runs straight on through, too).
        const ghosted = g.ghostTrees?.includes(tr);
        if (ghosted) ctx.globalAlpha = 0.4;
        drawTree(ctx, { x: tr.x, y: tr.y - cam, r: tr.r }, treeStyle);
        if (ghosted) ctx.globalAlpha = 1;
      }

      // Tournament rivals playing the hole alongside you (simulated field).
      if ((tournamentPlayRef.current || careerPlayRef.current || rankedPlayRef.current) && ghostsRef.current?.holeIndex === g.holeIndex) {
        const gst = ghostsRef.current;
        const elapsed = performance.now() - gst.startAt;
        ctx.textAlign = "center";
        for (const gh of gst.ghosts) {
          const pos = ghostPosAt(gh, elapsed - gh.delay);
          if (pos.holed) {
            if (!gh.holedFired) {
              gh.holedFired = true; // a small pop when a rival holes out, then they leave
              spawnBurst(hole.basket.x, hole.basket.y, [gh.color, "#ffffff"], 14, 1.6, 0.05, 28);
            }
            continue;
          }
          const sx = pos.x;
          const sy = pos.y - cam;
          const dy = sy - pos.lift;
          ctx.globalAlpha = 0.45; // shadow
          ctx.fillStyle = "rgba(0,0,0,0.35)";
          ctx.beginPath();
          ctx.ellipse(sx, sy, 2.2, 1.3, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 0.9; // disc
          ctx.fillStyle = gh.color;
          ctx.beginPath();
          ctx.arc(sx, dy, 2.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,0.85)";
          ctx.fillRect(Math.round(sx) - 0.5, Math.round(dy) - 0.5, 1, 1);
          ctx.globalAlpha = 0.8; // name tag
          ctx.font = "5px ui-monospace, monospace";
          ctx.fillStyle = "rgba(0,0,0,0.65)";
          ctx.fillText(gh.name, sx + 0.4, dy - 5.6);
          ctx.fillStyle = gh.color;
          ctx.fillText(gh.name, sx, dy - 6);
        }
        ctx.globalAlpha = 1;
        ctx.textAlign = "left";
      }

      // Friends' ghosts: replay each peer's recorded throws on this hole. The
      // replay clock resets whenever you arrive on a new hole, so a hole a friend
      // has already played re-throws from the start when you get there; throws
      // made live (while you're both here) animate as they land.
      if (g.online) {
        if (onlineGhostHoleRef.current !== g.holeIndex) {
          onlineGhostHoleRef.current = g.holeIndex;
          onlineGhostStartRef.current = performance.now();
        }
        const now = performance.now();
        const myId = onlineRef.current?.myId;
        ctx.textAlign = "center";
        for (const id in onlineGhostsRef.current) {
          if (id === myId) continue;
          const gd = onlineGhostsRef.current[id];
          const gs = gd.holes[g.holeIndex];
          if (!gs) continue;
          const pos = onlineGhostPos(gs, onlineGhostStartRef.current, now);
          if (!pos) continue;
          const sx = pos.x;
          const sy = pos.y - cam;
          const dy = sy - pos.lift;
          ctx.globalAlpha = 0.45; // shadow
          ctx.fillStyle = "rgba(0,0,0,0.35)";
          ctx.beginPath();
          ctx.ellipse(sx, sy, 2.2, 1.3, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 0.9; // disc
          ctx.fillStyle = gd.color;
          ctx.beginPath();
          ctx.arc(sx, dy, 2.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,0.85)";
          ctx.fillRect(Math.round(sx) - 0.5, Math.round(dy) - 0.5, 1, 1);
          ctx.globalAlpha = 0.85; // name tag
          ctx.font = "5px ui-monospace, monospace";
          ctx.fillStyle = "rgba(0,0,0,0.65)";
          ctx.fillText(gd.name, sx + 0.4, dy - 5.6);
          ctx.fillStyle = gd.color;
          ctx.fillText(gd.name, sx, dy - 6);
        }
        ctx.globalAlpha = 1;
        ctx.textAlign = "left";
      }

      // Aim: the exact predicted flight path (simulated with the real physics)
      // plus a visible pull-back slider/knob on the disc.
      if (g.phase === "aim") {
        const dr = dragRef.current;
        const aimDisc = ADV_DISCS[g.discIndex];
        const lh2 = leftHandedRef.current ? -1 : 1;
        const sign = (throwStyleRef.current === "BH" ? -1 : 1) * lh2;
        const path: FlightPath = "straight";
        const dsx = g.disc.x;
        const dsy = g.disc.y - cam; // disc screen position

        let kx: number;
        let ky: number;
        let power: number;
        if (dr.active) {
          // Pull is the anchor→pointer vector; the knob renders off the disc so
          // the slider stays attached even though the gesture started elsewhere.
          let pullX = dr.cx - dr.ax;
          let pullY = dr.cy - dr.ay;
          const dist = Math.hypot(pullX, pullY) || 0.0001;
          const cl = Math.min(dist, MAX_DRAG);
          pullX = (pullX / dist) * cl;
          pullY = (pullY / dist) * cl;
          kx = dsx + pullX;
          ky = dsy + pullY;
          power = cl / MAX_DRAG;
        } else {
          kx = dsx;
          ky = dsy + 26;
          power = 0;
        }

        // Once pulling back, show a "cancel" area around the disc: release the
        // knob inside it to abort the throw.
        const inCancel = power < CANCEL_POWER;
        if (dr.active) {
          ctx.lineWidth = 1.5;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.arc(dsx, dsy, CANCEL_R, 0, Math.PI * 2);
          if (inCancel) {
            ctx.fillStyle = "rgba(226,59,59,0.22)";
            ctx.fill();
            ctx.strokeStyle = "rgba(226,59,59,0.95)";
          } else {
            ctx.strokeStyle = "rgba(255,255,255,0.45)";
          }
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.lineWidth = 1;
          if (inCancel) {
            ctx.fillStyle = "rgba(226,59,59,0.95)";
            ctx.font = "bold 7px ui-monospace, monospace";
            ctx.textAlign = "center";
            ctx.fillText("CANCEL", dsx, dsy - CANCEL_R - 3);
            ctx.textAlign = "left";
          }
        }

        if (dr.active && power > 0.04 && !inCancel) {
          const pathMul = (path === "straight" ? STRAIGHT_SPEED_MUL : 1) * releaseSpeedMul(releaseRef.current);
          const mo = g.momentum ?? 1;
          const speed = aimDisc.power * (1.2 + power * 3.35) * pathMul * g.skill.speedMul * mo;
          const spread = (g.skill.aimSpread ?? 0) / mo;
          const eCatchR = catchRFor(hole, g.disc, g.skill.catchR * mo);
          // Trace a full flight from a given launch angle.
          const trace = (ang: number) => {
            const f: Flight = { x: g.disc.x, y: g.disc.y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, h: 0, vh: power * aimDisc.arc, fadeTurn: 0 };
            const out: { x: number; y: number }[] = [{ x: f.x, y: f.y }];
            for (let i = 0; i < 360; i++) { const r = stepFlight(f, aimDisc, sign, path, hole, releaseRef.current, { catchR: eCatchR, windMul: g.skill.windMul, ghostTrees: g.ghostTrees, preview: true }); out.push({ x: f.x, y: f.y }); if (r.status !== "fly") break; }
            return out;
          };
          // Trace the centre flight first so the cone can match its drawn length.
          const pts = trace(g.angle);
          // Only reveal the first half of the flight, fading from solid to gone.
          const shown = Math.max(2, Math.floor(pts.length * 0.5));
          // Control cone: low control fans the aim into a range your disc might
          // actually go. Draw a filled amber wedge + bold edges so the possible
          // landing area is clear (collapses to nothing at 99 control). The edges
          // run exactly as far as the main aim line and fade out alongside it.
          if (spread > 0.002) {
            const left = trace(g.angle - spread);
            const right = trace(g.angle + spread);
            const n = Math.max(2, Math.min(shown, left.length, right.length));
            // Filled wedge — the area the disc could end up in.
            ctx.beginPath();
            ctx.moveTo(left[0].x, left[0].y - cam);
            for (let i = 1; i < n; i++) ctx.lineTo(left[i].x, left[i].y - cam);
            for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y - cam);
            ctx.closePath();
            ctx.fillStyle = "rgba(240,170,70,0.15)";
            ctx.fill();
            // Bold edges bounding the spread — same reach + fade as the aim line.
            ctx.lineWidth = 2;
            ctx.strokeStyle = "rgb(245,180,80)";
            for (const ep of [left, right]) {
              for (let i = 0; i < n - 1; i++) {
                ctx.globalAlpha = Math.max(0.04, 0.9 * (1 - Math.pow(i / (shown - 1), 1.4)));
                ctx.beginPath();
                ctx.moveTo(ep[i].x, ep[i].y - cam);
                ctx.lineTo(ep[i + 1].x, ep[i + 1].y - cam);
                ctx.stroke();
              }
            }
            ctx.globalAlpha = 1;
          }
          const aimStyle = cosmeticByKey(AIM_STYLES, aimStyleRef.current) ?? AIM_STYLES[0];
          // Keep your chosen aim-line color unless it's too low-contrast on this
          // course's fairway (e.g. white on snow); only then fall back to the dark
          // ink that matches the basket ring. A darker, well-contrasting pick stays.
          const aimColor = ink.onLight && contrastRatio(aimStyle.color, ground.fairway) < 3 ? ink.line : aimStyle.color;
          drawAimLine(ctx, pts, cam, shown, { color: aimColor, dash: aimStyle.dash, glow: aimStyle.glow && aimColor === aimStyle.color });
        }

        // Slider track + knob (the pull-back handle). Neutral white so it never
        // reads as a disc-color change — the only color cue is red in the cancel zone.
        ctx.strokeStyle = "rgba(255,255,255,0.55)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(dsx, dsy);
        ctx.lineTo(kx, ky);
        ctx.stroke();
        ctx.fillStyle = inCancel ? "#e23b3b" : dr.active ? "rgba(255,255,255,0.92)" : "rgba(255,255,255,0.7)";
        ctx.beginPath();
        ctx.arc(kx, ky, dr.active ? 5 : 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = "rgba(0,0,0,0.55)";
        ctx.stroke();
        ctx.lineWidth = 1;
        // Power ring (0–100% of a full pull) just outside the cancel circle.
        if (dr.active && !inCancel) {
          // 3 canvas px on phone-sized boards (2 px reads thin there), 2 px on desktop.
          drawPowerRing(ctx, dsx, dsy, CANCEL_R + 5, g.power, (canvasRef.current?.clientWidth ?? W * 2) < 500 ? 3 : 2);
          if (process.env.NODE_ENV !== "production") powerRingDebugRef.current = { drawn: g.power, at: performance.now() };
        }
      }

      // Cosmetic flight trail, drawn under the disc so the disc rides its head.
      if (g.trailBuf.length >= 2) {
        drawTrail(ctx, g.trailBuf, cam, trailByKey(trailKeyRef.current), performance.now());
      }

      // Shadow on the ground + disc lifted by its height.
      const disc = ADV_DISCS[g.discIndex];
      const dscreenY = g.disc.y - cam;
      const shadowR = Math.max(1.5, DISC_R - g.h * 0.03);
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.beginPath();
      ctx.ellipse(g.disc.x, dscreenY, shadowR, shadowR * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
      const discY = dscreenY - g.h;
      // A disc mastered to Gold wears the gold finish (looks only: flight never reads it).
      const skin = (masteryRef.current[disc.key] ?? 0) >= MASTERY_TIERS[GOLD_TIER].points ? GOLD_FINISH : cosmeticByKey(DISC_SKINS, discSkinRef.current) ?? DISC_SKINS[0];
      ctx.save();
      if (skin.kind === "glow") { ctx.shadowBlur = 7; ctx.shadowColor = skin.body; }
      if (skin.kind === "chrome") {
        const grad = ctx.createRadialGradient(g.disc.x - 1.5, discY - 1.5, 0.4, g.disc.x, discY, DISC_R);
        grad.addColorStop(0, "#ffffff");
        grad.addColorStop(0.55, skin.body);
        grad.addColorStop(1, skin.edge ?? "#878d97");
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = skin.body;
      }
      ctx.beginPath();
      ctx.arc(g.disc.x, discY, DISC_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // Two-tone edge on skin × course pairs where the body alone is under 3:1
      // (Ember on Olympus sand, Shadow on Night, Sky on Snow…): a ring in the
      // shade that contrasts with the body, wrapped in the opposite shade, so
      // one of them always separates the disc from the ground. Drawn after
      // restore() so the glow skins' halo doesn't blur it.
      const outline = discOutline(skin.body, [ground.fairway, ground.stripe, ground.rough]);
      if (outline) {
        ctx.lineWidth = 1;
        ctx.strokeStyle = outline.outer;
        ctx.beginPath();
        ctx.arc(g.disc.x, discY, DISC_R + 1.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = outline.inner;
        ctx.beginPath();
        ctx.arc(g.disc.x, discY, DISC_R + 0.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (skin.kind === "galaxy") {
        ctx.fillStyle = "rgba(255,255,255,0.92)"; // star specks
        ctx.fillRect(Math.round(g.disc.x) + 1, Math.round(discY) - 1, 1, 1);
        ctx.fillRect(Math.round(g.disc.x) - 2, Math.round(discY) + 1, 1, 1);
      }
      ctx.fillStyle = disc.color; // tier pip so you can tell which disc is in hand
      ctx.fillRect(Math.round(g.disc.x) - 1, Math.round(discY) - 1, 2, 2);

      // Particles (leaves, splashes, sand, confetti) fade out as they die.
      for (const pt of particlesRef.current) {
        ctx.globalAlpha = Math.max(0, pt.life / pt.max);
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x - pt.size / 2, pt.y - cam - pt.size / 2, pt.size, pt.size);
      }
      ctx.globalAlpha = 1;

      ctx.restore(); // end of world-space (horizontally panned) drawing

      // Weather (screen space, over the world but under the HUD) gives each course
      // its own atmosphere — light rain or drifting snow per the hole's scene.
      // Reduced motion: the rain, snow and wind stand still.
      const now = performance.now();
      drawWeather(ctx, hole.weather, reduceMotion ? 0 : now);
      // In 60 Hz frames, so aiming on a 120 Hz screen doesn't blow the wind twice as fast.
      const windStep = reduceMotion ? 0 : Math.min(3, (now - windAt) * 0.06);
      windAt = now;

      // ── Ambient wind (screen-fixed) — faint streaks blowing across the whole
      // viewport in the wind's direction. Density and speed scale with strength,
      // so a stiff breeze visibly rips across the screen and a calm one barely
      // drifts. Purely cosmetic; the arrow/mph panel still gives the exact read.
      {
        const wmag = hole.windMag ?? 0;
        if (wmag > 0.0006) {
          const wmph = Math.round((wmag / 0.018) * 15);
          const wang = Math.atan2(hole.wind?.y ?? 0, hole.wind?.x ?? 0);
          const dx = Math.cos(wang);
          const dy = Math.sin(wang);
          const streaks = windStreaksRef.current;
          const margin = 36;
          const target = Math.min(48, 5 + Math.round(wmph * 2.2)); // more wind → more streaks
          const baseSpeed = 0.7 + wmph * 0.24; // px per 60 Hz frame at the slowest layer
          while (streaks.length < target) {
            streaks.push({
              x: Math.random() * (W + margin * 2) - margin,
              y: Math.random() * (H + margin * 2) - margin,
              len: 5 + Math.random() * 11,
              a: 0.05 + Math.random() * 0.13,
              sp: 0.65 + Math.random() * 0.8, // per-streak speed → parallax depth
            });
          }
          if (streaks.length > target) streaks.length = target;
          // Tint matches the arrow: blue (calm) → yellow → orange (strong).
          const tint = wmph >= 10 ? "224,138,59" : wmph >= 5 ? "245,210,74" : "196,222,238";
          ctx.lineCap = "round";
          ctx.lineWidth = 1;
          for (const st of streaks) {
            const v = baseSpeed * st.sp * windStep;
            st.x += dx * v;
            st.y += dy * v;
            if (st.x < -margin) st.x = W + margin;
            else if (st.x > W + margin) st.x = -margin;
            if (st.y < -margin) st.y = H + margin;
            else if (st.y > H + margin) st.y = -margin;
            const l = st.len * st.sp;
            ctx.strokeStyle = `rgba(${tint},${st.a})`;
            ctx.beginPath();
            ctx.moveTo(st.x, st.y);
            ctx.lineTo(st.x - dx * l, st.y - dy * l); // tail points upwind
            ctx.stroke();
          }
        } else {
          windStreaksRef.current.length = 0;
        }
      }

      // ── Mini-map (screen-fixed) — sits on the side AWAY from the hole's
      // upper half, so a dogleg toward one corner is never hidden under it. ──
      let labelX = 6; // the course name starts right of a map on the left side
      {
        const ww = hole.worldW ?? W;
        const s = Math.min(60 / ww, (H - 90) / hole.worldH);
        const mw = ww * s;
        const mh = hole.worldH * s;
        const upper = hole.fairway.filter((p) => p.y < hole.worldH * 0.5);
        const leanX = [...upper, hole.basket].reduce((sum, p) => sum + p.x, 0) / (upper.length + 1);
        const ox = leanX > ww / 2 ? 7 : W - 7 - mw;
        const oy = 25; // below the HUD pill
        if (ox === 7) labelX = ox + mw + 6;
        ctx.fillStyle = "rgba(0,0,0,0.5)";
        ctx.fillRect(ox - 3, oy - 3, mw + 6, mh + 6);
        ctx.fillStyle = ground.rough; // rough (themed)
        ctx.fillRect(ox, oy, mw, mh);
        // curved fairway ribbon(s)
        ctx.strokeStyle = ground.fairway;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.lineWidth = Math.max(3, hole.fwWidth * s);
        for (const fw of [hole.fairway, ...(hole.fairways ?? [])]) {
          ctx.beginPath();
          ctx.moveTo(ox + fw[0].x * s, oy + fw[0].y * s);
          for (let i = 1; i < fw.length; i++) ctx.lineTo(ox + fw[i].x * s, oy + fw[i].y * s);
          ctx.stroke();
        }
        ctx.lineJoin = "miter";
        ctx.lineCap = "butt";
        ctx.lineWidth = 1;
        ctx.fillStyle = "#3a6ea5";
        for (const wt of hole.water) ctx.fillRect(ox + wt.x * s, oy + wt.y * s, wt.w * s, wt.h * s);
        for (const hz of hole.hazard ?? []) {
          ctx.fillStyle = "#d9c089";
          ctx.strokeStyle = "#e0923b";
          if (hz.rings) {
            ctx.beginPath();
            for (const r of hz.rings) {
              ctx.moveTo(ox + r[0].x * s, oy + r[0].y * s);
              for (let i = 1; i < r.length; i++) ctx.lineTo(ox + r[i].x * s, oy + r[i].y * s);
              ctx.closePath();
            }
            ctx.fill("evenodd");
            ctx.stroke();
            continue;
          }
          ctx.fillRect(ox + hz.x * s, oy + hz.y * s, hz.w * s, hz.h * s);
          ctx.strokeRect(ox + hz.x * s + 0.5, oy + hz.y * s + 0.5, Math.max(2, hz.w * s) - 1, Math.max(2, hz.h * s) - 1);
        }
        if (hole.dropZone) {
          ctx.fillStyle = "#e0923b";
          ctx.beginPath();
          ctx.arc(ox + hole.dropZone.x * s, oy + hole.dropZone.y * s, 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = "#8a6a3a";
        for (const wl of hole.walls ?? []) {
          ctx.beginPath();
          ctx.moveTo(ox + wl.x * s, oy + wl.y * s);
          ctx.lineTo(ox + (wl.x + wl.w) * s, oy + wl.y * s);
          ctx.stroke();
        }
        ctx.strokeStyle = "rgba(238,241,230,0.9)";
        for (const ob of hole.obZones ?? []) {
          ctx.strokeRect(ox + ob.x * s + 0.5, oy + ob.y * s + 0.5, Math.max(2, ob.w * s) - 1, Math.max(2, ob.h * s) - 1);
        }
        ctx.fillStyle = treeStyle.base;
        for (const tr of hole.trees) {
          ctx.beginPath();
          ctx.arc(ox + tr.x * s, oy + tr.y * s, Math.max(1.4, tr.r * s), 0, Math.PI * 2);
          ctx.fill();
        }
        // viewport window (tracks both camera axes)
        ctx.strokeStyle = ink.ring;
        ctx.lineWidth = 1;
        ctx.strokeRect(ox + camX * s + 0.5, oy + cam * s + 0.5, Math.min(mw, W * s) - 1, Math.min(mh, H * s) - 1);
        // tournament rivals
        if ((tournamentPlayRef.current || careerPlayRef.current || rankedPlayRef.current) && ghostsRef.current?.holeIndex === g.holeIndex) {
          const gst = ghostsRef.current;
          const elapsed = performance.now() - gst.startAt;
          for (const gh of gst.ghosts) {
            const pos = ghostPosAt(gh, elapsed - gh.delay);
            if (pos.holed) continue;
            ctx.fillStyle = gh.color;
            ctx.beginPath();
            ctx.arc(ox + pos.x * s, oy + pos.y * s, 1.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        // basket + disc
        ctx.fillStyle = ink.line;
        ctx.beginPath();
        ctx.arc(ox + hole.basket.x * s, oy + hole.basket.y * s, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = disc.color;
        ctx.beginPath();
        ctx.arc(ox + g.disc.x * s, oy + g.disc.y * s, 2.4, 0, Math.PI * 2);
        ctx.fill();

        // ── Wind + elevation panel, under the minimap ──
        const mag = hole.windMag ?? 0;
        const mph = Math.round((mag / 0.018) * 15);
        const wa = Math.atan2(hole.wind?.y ?? 0, hole.wind?.x ?? 0);
        const elev = elevAt(hole, g.disc.y); // slope where the disc lies (zoned holes change mid-hole)
        const panY = oy + mh + 5;
        const panH = 48;
        windBoxRef.current = { x: ox - 3, y: panY, w: mw + 6, h: 26 };
        ctx.fillStyle = "rgba(0,0,0,0.55)";
        ctx.fillRect(ox - 3, panY, mw + 6, panH);

        // — Wind (top) —
        const cxw = ox + 12;
        const cyw = panY + 13;
        ctx.strokeStyle = "rgba(255,255,255,0.25)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cxw, cyw, 9, 0, Math.PI * 2);
        ctx.stroke();
        const windCol = mph >= 10 ? "#e08a3b" : mph >= 5 ? "#f5d24a" : "#9fd4e8";
        const al = 9;
        const hx = cxw + Math.cos(wa) * al;
        const hy = cyw + Math.sin(wa) * al;
        ctx.strokeStyle = windCol;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cxw - Math.cos(wa) * al, cyw - Math.sin(wa) * al);
        ctx.lineTo(hx, hy);
        ctx.stroke();
        ctx.fillStyle = windCol; // triangular arrowhead
        ctx.beginPath();
        ctx.moveTo(hx + Math.cos(wa) * 4, hy + Math.sin(wa) * 4);
        ctx.lineTo(hx + Math.cos(wa + 2.4) * 4, hy + Math.sin(wa + 2.4) * 4);
        ctx.lineTo(hx + Math.cos(wa - 2.4) * 4, hy + Math.sin(wa - 2.4) * 4);
        ctx.closePath();
        ctx.fill();
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.font = "bold 9px monospace";
        ctx.fillStyle = windCol;
        ctx.fillText(`${mph}mph`, ox + 25, cyw);

        // divider
        ctx.strokeStyle = "rgba(255,255,255,0.14)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(ox, panY + 25);
        ctx.lineTo(ox + mw, panY + 25);
        ctx.stroke();

        // — Elevation (bottom): word + a carry % so its effect is explicit —
        const eCol = elev > 0 ? "#e89a4a" : elev < 0 ? "#5fc8e8" : "#9ab";
        const eWord = elev > 0 ? "UPHILL" : elev < 0 ? "DOWNHILL" : "FLAT";
        const chev = (elev > 0 ? "▲" : elev < 0 ? "▼" : "—").repeat(Math.max(1, Math.min(3, Math.abs(elev))));
        ctx.fillStyle = eCol;
        ctx.font = "bold 9px monospace";
        ctx.fillText(`${chev} ${eWord}`, ox, panY + 35);
        const pct = Math.round(-elev * 10); // carry change vs. flat
        ctx.font = "8px monospace";
        ctx.fillStyle = elev === 0 ? "#9ab" : pct > 0 ? "#36D7B7" : "#e08a3b";
        ctx.fillText(elev === 0 ? "even carry" : `${pct > 0 ? "+" : ""}${pct}% carry`, ox, panY + 45);
      }

      // HUD (screen-fixed) — a clean labeled status pill across the top.
      const hudH = 17;
      ctx.fillStyle = "rgba(13,15,20,0.82)";
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(4, 4, W - 8, hudH, 5);
      ctx.fill();
      ctx.stroke();
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      const hcy = 4 + hudH / 2 + 0.5;
      // Round "to par": finished holes only (each counted once, against its own
      // par). The hole in progress joins once its score is recorded.
      const over = g.scores.reduce<number>((sum, n, i) => (typeof n === "number" ? sum + n - (g.roundHoles[i]?.par ?? 0) : sum), 0);
      const overStr = over === 0 ? "E" : over > 0 ? `+${over}` : `${over}`;
      let hx = 11;
      const hudItem = (label: string, value: string, valColor: string) => {
        ctx.font = "bold 6px ui-monospace, monospace";
        ctx.fillStyle = "#6b7280";
        ctx.fillText(label, hx, hcy);
        hx += ctx.measureText(label).width + 3;
        ctx.font = "bold 9px ui-monospace, monospace";
        ctx.fillStyle = valColor;
        ctx.fillText(value, hx, hcy);
        hx += ctx.measureText(value).width + 9;
      };
      if (g.mini) {
        if (g.mini.kind === "putt") {
          hudItem("PUTT", `${puttFeet(g.mini.station)} ft`, "#36D7B7");
          hudItem("MADE", `${g.mini.makes}`, "#ffffff");
        } else if (g.mini.kind === "shot") {
          hudItem("SHOT", `${g.mini.station + 1}/${SHOTS.length}`, "#ffffff");
          hudItem("PIN", `${pxToFeet(distBetween(hole.tee, hole.basket))}ft`, "#9cc4e8");
        } else {
          hudItem("THROW", `${g.mini.attempts + 1}/${g.mini.total}`, "#ffffff");
          hudItem("POINTS", `${g.mini.points}`, "#f5d24a");
          if (g.mini.lastPts != null) hudItem("LAST", `+${g.mini.lastPts}`, g.mini.lastPts >= 80 ? "#36D7B7" : g.mini.lastPts > 0 ? "#cbd5e1" : "#e08a3b");
        }
      } else {
        hudItem("HOLE", g.practice ? `P${g.practiceHole}` : `${g.holeIndex + 1}/${g.roundHoles.length}`, "#ffffff");
        hudItem("PAR", `${hole.par}`, "#ffffff");
        hudItem("PIN", `${g.phase === "holed" ? 0 : pxToFeet(distBetween(g.rest, hole.basket))}ft`, "#9cc4e8");
        hudItem("THR", `${g.throws}`, "#ffffff");
        hudItem("TO PAR", overStr, over < 0 ? "#36D7B7" : over > 0 ? "#e08a3b" : "#cbd5e1");
      }
      // Real 2026 Pro Tour course: its name + hole number under the status pill.
      const proC = g.mode === "tour" && !g.mini ? proTourCourseBySeed(g.seed) : undefined;
      if (proC) {
        const label = `${proC.course.name} · ${g.practiceHole ?? g.holeIndex + 1}`;
        ctx.font = "bold 7px ui-monospace, monospace";
        const lw = ctx.measureText(label).width + 8;
        ctx.fillStyle = "rgba(13,15,20,0.72)";
        ctx.beginPath();
        ctx.roundRect(labelX, 4 + hudH + 3, lw, 11, 3);
        ctx.fill();
        ctx.fillStyle = "#f5d24a";
        ctx.fillText(label, labelX + 4, 4 + hudH + 3 + 6);
      }
      if (g.mode === "daily") {
        ctx.font = "bold 7px ui-monospace, monospace";
        const dw = ctx.measureText("DAILY").width + 8;
        const dx = W - 10 - dw;
        ctx.fillStyle = "rgba(245,210,74,0.18)";
        ctx.beginPath();
        ctx.roundRect(dx, hcy - 6, dw, 12, 3);
        ctx.fill();
        ctx.fillStyle = "#f5d24a";
        ctx.textAlign = "center";
        ctx.fillText("DAILY", dx + dw / 2, hcy);
        ctx.textAlign = "left";
      }

      // Intro caption — hole, par, and the slope (so elevation is read up front).
      if (g.phase === "intro") {
        const elev = hole.elev ?? 0;
        // Career venues and the real 2026 courses get a venue line; a real
        // course shows "Maple Hill · 8" with the hole's one-line note under it.
        const proIntro = g.mode === "tour" ? proTourCourseBySeed(g.seed) : undefined;
        const proHole = proIntro?.proHoles[(g.practiceHole ?? g.holeIndex + 1) - 1];
        const venue = proIntro ? `${proIntro.course.name} · ${proHole?.n ?? g.holeIndex + 1}` : g.career?.venue;
        const venueSub = proIntro ? `${hole.bookFt ?? ""} ft · ${proHole?.note ?? ""}` : g.career?.character;
        ctx.fillStyle = "rgba(0,0,0,0.55)";
        ctx.fillRect(0, H / 2 - (venue ? 32 : 20), W, venue ? 52 : 40);
        ctx.textAlign = "center";
        if (venue) {
          // Career venue + its character (wooded, water-laden, links, …).
          ctx.fillStyle = "#f5d24a";
          ctx.font = "bold 9px monospace";
          ctx.fillText(`${proIntro ? "" : g.career?.emoji ?? ""} ${venue}`.trim().toUpperCase(), W / 2, H / 2 - 21);
          if (venueSub) {
            ctx.fillStyle = "#9ab";
            ctx.font = proIntro ? "7px monospace" : "8px monospace";
            ctx.fillText(venueSub.length > 62 ? `${venueSub.slice(0, 61)}…` : venueSub, W / 2, H / 2 - 12);
          }
        }
        ctx.fillStyle = "#fff";
        ctx.font = "10px monospace";
        ctx.fillText(
          `HOLE ${g.practiceHole ?? g.holeIndex + 1}  ·  PAR ${hole.par}${g.practice ? "  ·  PRACTICE" : ""}`,
          W / 2, H / 2 - (venue ? 2 : 6),
        );
        if (hole.elevZones?.length) {
          // Changing slope, e.g. "▼ DOWNHILL EARLY — UPHILL LATE ▲"
          const first = hole.elevZones[0].elev;
          const last = hole.elevZones[hole.elevZones.length - 1].elev;
          ctx.fillStyle = "#e89a4a";
          ctx.font = "bold 11px monospace";
          const word = (e: number) => (e > 0 ? "UPHILL" : e < 0 ? "DOWNHILL" : "FLAT");
          ctx.fillText(`${first < 0 ? "▼" : "▲"} ${word(first)} EARLY — ${word(last)} LATE ${last < 0 ? "▼" : "▲"}`, W / 2, H / 2 + 8);
        } else if (elev !== 0) {
          ctx.fillStyle = elev > 0 ? "#e89a4a" : "#5fc8e8";
          ctx.font = "bold 11px monospace";
          const word = elev > 0 ? "UPHILL" : "DOWNHILL";
          const arr = (elev > 0 ? "▲" : "▼").repeat(Math.min(3, Math.abs(elev)));
          ctx.fillText(`${arr} ${word} — throws play ${elev > 0 ? "shorter" : "longer"}`, W / 2, H / 2 + 8);
        } else {
          ctx.fillStyle = "#9ab";
          ctx.font = "9px monospace";
          ctx.fillText("flat", W / 2, H / 2 + 8);
        }
        ctx.textAlign = "left";
      }

      // Fast-forward cue mid-flight: a quiet "tap" hint at 1x, a ▶▶ badge at 4x.
      if (g.phase === "fly" && !g.replay) {
        ctx.save();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = "bold 9px ui-monospace, monospace";
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(0,0,0,0.7)";
        ctx.fillStyle = fastRef.current ? "#f5d24a" : "rgba(255,255,255,0.6)";
        const label = fastRef.current ? `▶▶ ${FAST_FORWARD}×` : "tap to speed up ▶▶";
        ctx.strokeText(label, W / 2, H - 12);
        ctx.fillText(label, W / 2, H - 12);
        ctx.restore();
      }

      // Centered banner: red "OUT OF BOUNDS / HAZARD" + "+1", or a gold "ACE!" / "EAGLE!".
      if (g.flash) {
        const FLASH_MS = g.flash.gold ? 1900 : 1500;
        const t = (performance.now() - g.flash.at) / FLASH_MS;
        if (t >= 1) {
          g.flash = null;
        } else {
          const alpha = t > 0.7 ? Math.max(0, 1 - (t - 0.7) / 0.3) : 1; // hold, then fade
          const cy = H / 2;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.fillStyle = "rgba(0,0,0,0.5)";
          ctx.fillRect(0, cy - 24, W, 48);
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.lineWidth = 3;
          ctx.strokeStyle = "rgba(0,0,0,0.85)";
          ctx.fillStyle = g.flash.gold ? "#f5d24a" : "#ff2e2e";
          ctx.font = `bold ${g.flash.gold ? 26 : 22}px ui-monospace, monospace`;
          ctx.strokeText(g.flash.text, W / 2, cy - 7);
          ctx.fillText(g.flash.text, W / 2, cy - 7);
          const sub = g.flash.sub ?? "+1";
          if (g.flash.gold) ctx.fillStyle = "#ffffff";
          ctx.font = `bold ${g.flash.gold ? 11 : 18}px ui-monospace, monospace`;
          ctx.strokeText(sub, W / 2, cy + 14);
          ctx.fillText(sub, W / 2, cy + 14);
          ctx.restore();
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
        }
      }
    }

    // Fixed-timestep sim so motion stays at the right wall-clock speed even when
    // the frame rate dips — the disc/camera advance by elapsed real time rather
    // than once-per-frame (which slowed to a crawl on slower devices). Render
    // once per frame after catching the sim up.
    // A tap mid-flight fast-forwards (lib/discgolf/sim): more of the same
    // 60 Hz steps per frame, so the throw lands exactly where it would at 1x.
    let prev = performance.now();
    let acc = 0;
    const flyingFast = () => fastRef.current && stateRef.current?.phase === "fly" && !stateRef.current.replay && screenRef.current === "playing" && !pausedRef.current;
    function frame(now: number) {
      let stepped = false;
      acc = simFrame(acc, now - prev, () => { stepped = true; update(); }, flyingFast);
      prev = now;
      // Repaint only what can have changed: menus, results and the pause screen cover a
      // still picture (their blur is redone on every repaint), and on a 120 Hz screen
      // half the frames have no new 60 Hz step. The aim line still follows the finger at full rate.
      const live = (screenRef.current === "playing" || screenRef.current === "holeComplete") && !pausedRef.current;
      if (live && (stepped || dragRef.current.active)) { draw(); filmRef.current?.paint(); }
      rafRef.current = requestAnimationFrame(frame);
    }
    rafRef.current = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafRef.current);
  }, [syncHud, persistResume, addCoins, finishShot, equipForLie, equipForMini, offerTip]);

  useEffect(() => {
    return () => {
      audioRef.current?.close();
      audioRef.current = null;
    };
  }, []);

  function toggleMute() {
    setMuted((m) => {
      const next = !m;
      audioRef.current?.setMuted(next);
      return next;
    });
  }

  // ── Canvas display size ───────────────────────────────────────────────────
  // Contain-fit the canvas to the play area: without this it sits at its native
  // 320×448 CSS size (max-w/max-h only shrink), which looks tiny on desktop.
  useEffect(() => {
    const area = playAreaRef.current;
    const canvas = canvasRef.current;
    if (!area || !canvas) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      const scale = Math.min(width / W, height / H);
      canvas.style.width = `${W * scale}px`;
      canvas.style.height = `${H * scale}px`;
    });
    ro.observe(area);
    return () => ro.disconnect();
  }, []);

  // ── Drag-to-throw (pointer) ────────────────────────────────────────────────
  const clientToCanvas = useCallback((clientX: number, clientY: number) => {
    const c = canvasRef.current;
    if (!c) return { x: 0, y: 0 };
    const r = c.getBoundingClientRect();
    return { x: (clientX - r.left) * (W / r.width), y: (clientY - r.top) * (H / r.height) };
  }, []);
  // Pull is measured from where the press started (the anchor), so you can grab
  // anywhere on screen — handy when the disc is near an edge and there's no room
  // to pull back from the disc itself. The slider/knob still renders attached to
  // the disc; only the gesture origin moves.
  const applyDrag = useCallback((g: GameState, px: number, py: number) => {
    const dr = dragRef.current;
    const pullX = px - dr.ax; // pull relative to the press point
    const pullY = py - dr.ay;
    const dist = Math.hypot(pullX, pullY);
    g.power = Math.min(1, dist / MAX_DRAG);
    if (dist > 4) g.angle = Math.atan2(-pullY, -pullX); // throw opposite the pull
  }, []);
  function onCanvasDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (screenRef.current !== "playing" || pausedRef.current) return;
    const g = stateRef.current;
    if (g?.phase === "fly" && !g.replay) { fastRef.current = true; return; } // tap mid-flight: fast-forward
    if (!g || g.phase !== "aim" || g.replay) return;
    fastRef.current = false; // every throw starts at 1x (throws only begin with this drag)
    setTip(null); // the pull handle can reach down under it
    const p = clientToCanvas(e.clientX, e.clientY);
    dragRef.current = { active: true, ax: p.x, ay: p.y, cx: p.x, cy: p.y };
    applyDrag(g, p.x, p.y);
  }

  // Move/release are handled on the window so the throw still fires even when
  // you drag far past the canvas edge (the old bug where a big pull-back
  // sometimes did nothing on release).
  useEffect(() => {
    function move(e: PointerEvent) {
      const dr = dragRef.current;
      if (!dr.active || dr.kb) return;
      const g = stateRef.current;
      if (!g || g.phase !== "aim") return;
      const p = clientToCanvas(e.clientX, e.clientY);
      dr.cx = p.x;
      dr.cy = p.y;
      applyDrag(g, p.x, p.y);
    }
    function up() {
      const dr = dragRef.current;
      if (!dr.active || dr.kb) return;
      dr.active = false;
      const g = stateRef.current;
      if (!g) return;
      // Released inside the cancel ring (or barely pulled) → abort the throw.
      if (g.phase === "aim" && g.power > CANCEL_POWER) throwDisc();
      else g.power = 0;
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [clientToCanvas, applyDrag, throwDisc]);

  const finalParTotal = finalPars.reduce((s, n) => s + n, 0);
  const finalOver = finalTotal - finalParTotal;
  const finalIsDaily = finalMode === "daily";
  const finalIsProTour = finalMode === "tour" && isProTourSeed(finalSeed);
  // The personal best for the course just played (null for the daily).
  const finalBest = finalMode === "course" ? bestScore : finalMode === "winthrop" ? winthropBest : finalMode === "olympus" ? olympusBest : finalMode === "tour" ? (tourBests[finalSeed] ?? null) : null;
  const overStr = (n: number) => (n === 0 ? "E" : n > 0 ? `+${n}` : `${n}`);
  // Stars already banked today, for the home menu's Daily card.
  const todayStars = today ? (dayStars[today] ?? 0) : 0;
  // ── Next goal + Daily streak (components/menu/useNextGoal) ──
  const playGoalSound = useCallback(() => { audioRef.current?.sfx("win"); vibrate([15, 30, 15]); }, []);
  // shortcut: the gold name (5 gold stamps) shows on this player's own rows only; other players see it plain until names carry flair server-side.
  const goldName = owned.includes("passport:goldname");
  // Day by day is enough, and the lifetime counters only move with the history.
  const year = useMemo(() => today ? yearRecap(centralDayRange(today).start, { life: readLifetime(), hist: history, passport: passportT, days: keptDays, frozen: liveStreak.frozenDays }) : null, [today, history, passportT, keptDays, liveStreak]);
  const passportGoal = useMemo(() => ({ stamps: passportT.stamps, next: nextPassportReward(passportT) }), [passportT]);
  const { goal, toast: goalToast } = useNextGoal({
    roundsPlayed, unlocked, owned, discsOwned, history, shotStars: shotTotal, todayStars, today, passport: passportGoal, roundSerial,
    onComplete: playGoalSound,
  });

  // In a round (not a replay), on a screen where three columns give a bigger
  // board than one (lib/discgolf/layout), the desktop layout applies.
  const inRoundLayout = (screen === "playing" || screen === "holeComplete") && !replayView;
  const sideLayout = inRoundLayout && viewportLayout?.sides ? viewportLayout : null;
  const onGames = shotPlay?.result ? undefined : askLeave; // a finished One Shot has nothing left to lose
  const controlsBeside = sideLayout ?? (inRoundLayout && viewportLayout?.beside ? viewportLayout : null); // also a phone held sideways

  // Replay HUD text (derived during render; only shown while watching a replay)
  const replayCap = replayView ? replayCaption(replayView.data) : null;
  const replayOnHole = replayView ? replayView.data.scores[hud.hole - 1] : undefined;
  // Desktop home: the Daily moves to the left column (rendered once either way).
  const wideMenu = useWideMenu();
  const dailyCard = (
    <DailyCard
      stars={todayStars}
      best={today ? (dayBests[today] ?? null) : null}
      streak={streak}
      onPlay={() => startGame("daily")}
      freezes={heldFreezes(liveStreak)}
      note={streakEvent?.kind === "frozen" ? streakNote(streakEvent) : null}
      goal={goal}
    />
  );
  if (HoleSheet && holeSheetId) return <HoleSheet courseId={holeSheetId} />;
  return (
    <div className={`app-root w-full bg-[#0f1117] flex select-none overflow-hidden ${controlsBeside ? "flex-row" : "flex-col"}`}>
      {/* Desktop: live scorecard, wind and the round menu in a left column during a round */}
      {sideLayout && (
        <RoundSidebar
          hud={hud} width={sideLayout.left} paused={!!pauseMenu}
          onPause={pauseMenu ? () => setPauseMenu(null) : openPauseMenu}
          onSim={simCurrentCareerRound} onRestart={restartRound} onExit={exitToHome}
          onGames={onGames}
        />
      )}
      {/* Play area — canvas fills the available space, keeping its aspect ratio.
          Phones: the board sits flush on the controls and full width; any spare
          height above it is letterboxed in the course's own rough colour (set
          from the render loop), not the page background. */}
      <div
        ref={playAreaRef}
        className={`relative flex-1 min-h-0 min-w-0 flex justify-center ${controlsBeside ? "items-center p-2" : "items-end"}`}
        // Keep the board (and its top status pill) clear of the notch / Dynamic
        // Island in a home-screen PWA — pad down past the top safe area.
        style={{ paddingTop: "max(env(safe-area-inset-top), 0.5rem)" }}
      >
        {/* The title and boot screens show their own; a round and its results have only h2s. */}
        {entryResolved && screen !== "title" && <h1 className="sr-only">Disc Golf Arcade</h1>}
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={onCanvasDown}
          className={`max-h-full max-w-full bg-[#4a8a3a] ${controlsBeside ? "rounded-lg border border-white/10" : ""}`}
          style={{ imageRendering: "pixelated", touchAction: "none" }}
        />

        {screen === "playing" && shotPlay && !pauseMenu && (shotPlay.result ? (
          <ShotResultCard index={shotPlay.index} result={shotPlay.result}
            onRetry={() => startMini("shot", shotPlay.index)}
            onNext={() => startMini("shot", shotPlay.index + 1)}
            onList={exitToHome}
            onDare={() => {
              const { ft } = shotPlay.result!, link = shotDareLink(location.origin + location.pathname, { index: shotPlay.index, ft, name: profile.name });
              return sharePng(null, `⚔ ${shotPlay.result!.day ? "Shot of the day: " : ""}I landed ${landed(ft)} on "${SHOTS[shotPlay.index].name}" in Disc Golf Arcade. One throw: can you beat it?\n${link}`, "");
            }} />
        ) : (
          <p className="pointer-events-none absolute inset-x-0 top-12 z-10 px-3 text-center text-xs text-gray-100 [text-shadow:0_1px_2px_#000]" role="status">
            <span className="block text-sm font-black text-white">{SHOTS[shotPlay.index].name}</span>{SHOTS[shotPlay.index].hint}
          </p>
        ))}

        {/* Disc golf 101 tip: never blocks a throw (no pointer events), fades on its own. At the bottom: the top has the map, the wind and the basket. */}
        {screen === "playing" && tip && !undo && (
          <div className="pointer-events-none absolute inset-x-0 bottom-2 z-10 flex justify-center px-3" role="status">
            <p className="max-w-xs rounded-lg border border-[#36D7B7]/40 bg-[#0f1117]/90 px-3 py-2 text-[12px] leading-snug text-gray-100 shadow-lg">
              <span className="font-bold text-[#36D7B7]">Tip · </span>{TIPS[tip]}
            </p>
          </div>
        )}

        {/* Boot splash: shown until the entry effect decides landing vs. title, so
            returning players never see the login front door flash by. Matches the
            landing/title gradient + logo, so it reads as the app loading. */}
        {!entryResolved && (
          <div className="absolute inset-0 rounded-lg bg-gradient-to-b from-[#1c2233] via-[#141926] to-[#0f1117]">
            <div
              className="min-h-full flex items-center justify-center px-5"
              style={{ paddingTop: "max(env(safe-area-inset-top), 0.75rem)", paddingBottom: "max(env(safe-area-inset-bottom), 0.75rem)" }}
            >
              <div className="flex flex-col items-center text-center motion-safe:animate-pulse">
                <svg width="56" height="56" viewBox="0 0 32 32" aria-hidden className="drop-shadow">
                  <g stroke="#2a7d70" strokeWidth="2" strokeLinecap="round">
                    <line x1="2" y1="12.5" x2="8" y2="12.5" /><line x1="1" y1="18" x2="7" y2="18" />
                  </g>
                  <ellipse cx="18.5" cy="16.5" rx="11" ry="5" fill="#1f9e8c" />
                  <ellipse cx="18.5" cy="14.8" rx="11" ry="5" fill="#36D7B7" />
                  <ellipse cx="18.5" cy="14" rx="6.5" ry="2.4" fill="#5fe6d2" />
                </svg>
                <h1 className="text-white font-black text-[28px] leading-tight tracking-tight mt-3">
                  Disc Golf <span className="text-[#36D7B7]">Arcade</span>
                </h1>
              </div>
            </div>
          </div>
        )}

        {screen === "title" && (
          <>
          {/* Settings gear — top-right on every title hub (wherever the logo + profile show) */}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Settings"
            // Pin to the top-right of the app's centered mobile-width column (the
            // same 480px frame the in-round HUD caps at), not the window edge — on
            // a wide desktop the window's corner is nowhere near the app. The max()
            // keeps it 12px from the screen edge on phones. >= 1024 px: the corner
            // of the 1120px two-column home instead.
            className="absolute z-10 w-11 h-11 flex items-center justify-center rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 active:bg-white/15 text-gray-300 hover:text-white text-lg transition right-[max(0.75rem,calc(50%_-_240px_+_0.75rem))] lg:right-[max(1.25rem,calc(50%_-_560px_+_1.25rem))]"
            style={{ top: "max(env(safe-area-inset-top), 0.5rem)" }}
          >
            ⚙
          </button>
          <GamesLink />
          <div className="absolute inset-0 overflow-y-auto rounded-lg bg-gradient-to-b from-[#1c2233] via-[#141926] to-[#0f1117]">
            <div
              className="relative min-h-full flex items-start lg:items-center justify-center px-5 lg:px-10"
              style={{ paddingTop: "max(env(safe-area-inset-top), 1.5rem)", paddingBottom: "max(env(safe-area-inset-bottom), 0.75rem)" }}
            >
            {/* Phones: one 300px column. >= 1024 px (Nova's UI audit): a 1120px frame,
                left 520px = title, bigger course art, profile and the Daily; right = the rest. */}
            <div className="w-full max-w-[300px] lg:max-w-[1120px] lg:mt-8 flex flex-col lg:flex-row lg:items-start lg:gap-12 items-center text-center pt-1 pb-1">
            <div className="w-full lg:w-[520px] lg:shrink-0 flex flex-col items-center">
              {/* Title + the hero: the demo hole looping upright (tee at the bottom → basket) */}
              <div className="w-full flex flex-col items-center gap-2">
                <h1 className="text-white font-black text-[30px] lg:text-[40px] lg:font-extrabold lg:tracking-[-0.02em] leading-none tracking-tight">
                  Disc Golf <span className="text-[#36D7B7]">Arcade</span>
                </h1>
                <p className="text-gray-400 text-[11px] lg:text-sm lg:font-medium leading-none tracking-wide">Free · no sign-up · plays offline</p>
                <AttractBackdrop />
              </div>

              {/* Player profile chip — avatar, name, level + xp-to-next bar */}
              {(() => {
                const lvl = levelFromXp(playerXp(roundsPlayed, unlocked.length, discsOwned));
                return (
                  <div className="w-full mt-3 flex items-stretch gap-2">
                  <button
                    type="button"
                    onClick={() => setProfileOpen(true)}
                    className="min-w-0 flex-1 flex items-center gap-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 px-3 py-2 transition text-left"
                  >
                    <span className={`text-2xl leading-none shrink-0 ${owned.includes("passport:frame") ? "rounded-full ring-2 ring-[#36D7B7] ring-offset-2 ring-offset-[#1a1d23] p-0.5" : ""}`}>{profile.avatar || DEFAULT_AVATAR}</span>
                    <div className="min-w-0 flex-1">
                      <span className={`block text-white font-bold leading-tight [overflow-wrap:anywhere] ${profile.name.trim().length > 10 ? "text-xs lg:text-sm" : "text-sm"}`}>{profile.name?.trim() || "Set up profile"}</span>
                      <div className="mt-1 flex items-center gap-1.5">
                        <div className="flex-1 h-1.5 bg-white/10 rounded overflow-hidden">
                          <div className="h-full bg-[#36D7B7] rounded" style={{ width: `${lvl.need ? Math.round((lvl.into / lvl.need) * 100) : 100}%` }} />
                        </div>
                        <span className="text-[#36D7B7] font-bold text-[11px] lg:text-xs leading-none shrink-0">Lv {lvl.level}</span>
                      </div>
                    </div>
                  </button>
                  <div role="img" className="shrink-0 flex items-center gap-1.5 rounded-xl bg-[#f5d24a]/10 border border-[#f5d24a]/30 px-2.5" aria-label={`${fmtCoins(coins)} coins`}>
                    <Coin />
                    <span className="text-[#f5d24a] font-bold text-sm font-mono">{fmtCoins(coins)}</span>
                  </div>
                  {/* Optional account: sign in to sync across devices. Guests play
                      everything; this is the only place the menu asks. */}
                  {supa && !user && (
                    <button
                      type="button"
                      onClick={openSignIn}
                      className="shrink-0 rounded-xl border border-[#36D7B7]/40 bg-[#36D7B7]/10 hover:bg-[#36D7B7]/20 px-2.5 text-[11px] lg:text-xs font-bold leading-tight text-[#36D7B7] transition"
                    >
                      ☁ Sign in<br />to sync
                    </button>
                  )}
                  </div>
                );
              })()}

              {/* A pending challenge from a shared link */}
              {challenge && (
                <div className="relative w-full">
                <button
                  type="button"
                  onClick={() => runWithProTour(challenge.mode, challenge.seed, () => { startGame(challenge.mode, challenge.seed); challengePlayRef.current = true; }, setReplayLoadErr)}
                  className="w-full rounded-xl border border-[#e0923b]/60 bg-[#e0923b]/15 hover:bg-[#e0923b]/25 text-white font-bold py-3 pl-3 pr-11 mt-4 transition text-sm"
                >
                  ⚔ {challenge.name} challenged you: {challenge.score} on {challenge.label} — play it!
                </button>
                <button type="button" aria-label="Dismiss the challenge" className="absolute right-0 top-4 bottom-0 w-11 text-xl text-gray-400 hover:text-white"
                  onClick={() => { setChallenge(null); setUndo({ text: "Challenge dismissed", on: "title", run: () => setChallenge(challenge) }); try { window.history.replaceState(null, "", location.pathname); } catch { /* ignore */ } }}>×</button>
                </div>
              )}

              {/* A friend's One Shot throw to beat */}
              {dare && (
                <div className="relative w-full">
                <button
                  type="button"
                  onClick={() => { setHub("oneShot"); startMini("shot", dare.index); }}
                  className="w-full rounded-xl border border-[#e0923b]/60 bg-[#e0923b]/15 hover:bg-[#e0923b]/25 text-white font-bold py-3 pl-3 pr-11 mt-4 transition text-sm"
                >
                  ⚔ {dare.name} dares you: {landed(dare.ft)} on {SHOTS[dare.index].name}. One throw!
                </button>
                <button type="button" aria-label="Dismiss the dare" className="absolute min-h-11 right-0 top-4 bottom-0 w-11 text-xl text-gray-400 hover:text-white" onClick={clearDare}>×</button>
                </div>
              )}

              {/* A friend's invite link */}
              {invite && supa && (
                <div className="relative w-full">
                <button
                  type="button"
                  onClick={() => { clearInvite(); joinLobby(invite, profile.name); }}
                  className="w-full rounded-xl border border-[#e0923b]/60 bg-[#e0923b]/15 hover:bg-[#e0923b]/25 text-white font-bold py-3 pl-3 pr-11 mt-4 transition text-sm"
                >
                  👋 A friend invited you: join game {invite}
                </button>
                <button type="button" aria-label="Dismiss the invite" className="absolute min-h-11 right-0 top-4 bottom-0 w-11 text-xl text-gray-400 hover:text-white" onClick={clearInvite}>×</button>
                </div>
              )}

              {/* Resume an interrupted solo round (the Daily is excluded — exiting
                  it restarts, so it never offers a resume). */}
              {resumeBanner && (
                <div className="relative w-full">
                <button
                  type="button"
                  onClick={() => runWithProTour(resumeBanner.mode, resumeBanner.seed, () => startResume(resumeBanner), setReplayLoadErr)}
                  className="w-full rounded-xl border border-[#36D7B7]/60 bg-[#36D7B7]/15 hover:bg-[#36D7B7]/25 text-white font-bold py-3 pl-3 pr-11 mt-4 transition text-sm"
                >
                  ↻ Continue round · {resumeBanner.mode === "course" ? "Glendoveer" : resumeBanner.mode === "winthrop" ? "Winthrop Lake" : resumeBanner.mode === "olympus" ? "Olympus" : resumeBanner.mode === "tour" ? tourVenue(resumeBanner.seed) : resumeBanner.mode === "ranked" ? "Ranked" : "round"} · hole {resumeBanner.scores.length + 1}
                </button>
                <button type="button" aria-label="Clear the saved round" className="absolute right-0 top-4 bottom-0 w-11 text-xl text-gray-400 hover:text-white"
                  onClick={() => { const r = resumeBanner; clearResume(); setUndo({ text: "Saved round cleared", on: "title", run: () => { writeResume(r); setResumeRound(r); } }); }}>×</button>
                </div>
              )}

              {/* On the old vercel.app link with progress to move: one click ships it
                  to the canonical domain (localStorage can't cross origins on its own). */}
              {legacyHost && (coins > 0 || owned.length > 0 || history.length > 0 || careers.some(Boolean) || ranked != null) && (
                <div className="w-full rounded-xl border border-[#f5d24a]/50 bg-[#f5d24a]/10 px-3 py-3 mt-4 text-left">
                  <p className="text-[#f5d24a] font-bold text-sm">You&apos;re on the old link</p>
                  <p className="text-gray-300 text-xs mt-0.5">This site moved to {CANONICAL_HOST}. Bring your scores, coins, discs, and rank along.</p>
                  <button
                    type="button"
                    onClick={() => { window.location.href = transferUrl(); }}
                    className="mt-2 w-full rounded-lg bg-[#f5d24a] hover:bg-[#ecc63a] text-[#1a1d23] font-bold py-2 transition text-sm"
                  >
                    Move my progress to {CANONICAL_HOST} →
                  </button>
                </div>
              )}

              {/* Confirmation after a transfer is merged in on the new domain. */}
              {transferred && (
                <div className="w-full rounded-xl border border-[#36D7B7]/50 bg-[#36D7B7]/10 px-3 py-3 mt-4 text-center">
                  <p className="text-[#36D7B7] font-bold text-sm">✓ Progress moved over</p>
                  <p className="text-gray-300 text-xs mt-0.5">Your scores, coins, discs, and rank came with you.</p>
                </div>
              )}

              {wideMenu && hub === "home" && <div className="w-full mt-4 flex flex-col gap-2.5">{dailyCard}<DailyBoardPreview key={today} n={3} onOpen={() => setBoardsOpen("daily")} /></div>}
            </div>

            {/* Right column on desktop; on phones it simply continues the column. */}
            <div className="w-full lg:flex-1 lg:min-w-0 flex flex-col items-center lg:[&>*:first-child]:mt-0">

              {/* Hub: three category cards keep the menu uncluttered */}
              {hub === "home" && (
                <>
                  <div className={`w-full flex flex-col gap-2.5 ${menuTopMargin}`}>
                    {!wideMenu && dailyCard}
                    <div className="flex gap-2.5">
                      <WeeklyStopCard className={`${hubCard} px-2`} onPlay={(seed) => runWithProTour("tour", seed, () => startGame("tour", seed), setReplayLoadErr)} />
                      <button type="button" onClick={() => { setProTourInitial(null); setProTourOpen(true); }} className={`${hubCard} !flex-col gap-0.5 min-w-0 flex-1 px-2`} data-testid="hub-protour">
                        <span className="font-black text-lg lg:text-xl leading-tight whitespace-nowrap">2026 Pro Tour</span>
                        <span className="text-gray-400 text-[11px] lg:text-sm lg:font-medium">{passportT.stamps ? `${passportT.stamps} of ${passportT.stops} stamps` : "Real courses"}</span>
                      </button>
                    </div>
                    <div className="flex gap-2.5">
                      <button type="button" onClick={() => setHub("solo")} className={hubCard}>
                        <span className="font-black text-lg lg:text-xl">Single Player</span>
                      </button>
                      <button type="button" onClick={() => { loadProTour().then(() => startGame("tour", surpriseCourse(tourBests).seed), () => setReplayLoadErr(PRO_TOUR_LOAD_ERR)); }} aria-label="Surprise me: play a Pro Tour course you haven't finished" className={hubCard}>
                        <span className="font-black text-lg lg:text-xl whitespace-nowrap"><span aria-hidden>🎲</span> Surprise me</span>
                      </button>
                    </div>
                    <div className="flex gap-2.5">
                      <button type="button" onClick={() => setHub("online")} className={hubCard}>
                        <span className="font-black text-lg lg:text-xl">Online</span>
                      </button>
                      <button type="button" onClick={() => setHub("practice")} className={`${hubCard} !flex-col !py-1.5`}>
                        <span className="font-black text-lg lg:text-xl leading-tight">Practice</span>
                        {today > 0 && !readDayShot(today).tries && <span className="text-gray-400 text-[11px] lg:text-sm lg:font-medium">New shot of the day</span>}
                      </button>
                    </div>
                    {newPlayer && roundsPlayed === 0 && (
                      <button type="button" onClick={() => setTutorialOpen(true)} className="min-h-11 self-center px-3 text-sm text-[#36D7B7] hover:text-white underline underline-offset-4">
                        New here? Watch How to Play
                      </button>
                    )}
                  </div>

                  {wideMenu && <div className="w-full mt-4"><WeeklyBoardPreview key={today} onOpenBoards={() => setBoardsOpen("weekly")} /></div>}

                  {/* Utilities: Bag, Shop, Goals, Leaderboards as one icon row (Settings = top-right gear) */}
                  <UtilityRow
                    goalsReady={claimableEvents}
                    onBag={() => setBagOpen(true)}
                    onShop={() => setShopOpen(true)}
                    onGoals={() => setChallengesOpen(true)}
                    onBoards={() => setBoardsOpen(true)}
                  />
                  {/* Phones: today's Daily board under the utilities (just below the fold on short phones). */}
                  {!wideMenu && <div className="w-full mt-3"><DailyBoardPreview key={today} n={3} onOpen={() => setBoardsOpen("daily")} /></div>}
                  <SupportLink />
                </>
              )}

              {/* Single Player page */}
              {hub === "solo" && (
                <div className={`w-full flex flex-col gap-3 ${menuTopMargin}`}>
                  <button type="button" onClick={() => setHub("home")} className={`${titleCardSm} !flex-none self-start px-3`}>‹ Back</button>
                  <button type="button" onClick={() => setCoursesOpen(true)} className={hubCard}>
                    <span className="font-black text-lg">Courses</span>
                  </button>
                  <button type="button" onClick={() => { setCareerLastResult(null); setCareerNotes([]); leaveCareer(); setCareerOpen(true); }} className={hubCard}>
                    <span className="font-black text-lg">Career</span>
                  </button>
                  <button type="button" onClick={() => setTournamentOpen(true)} className={hubCard}>
                    <span className="font-black text-lg">Tournaments{tournament && !tournament.finished ? ` · ${tournDef(tournament.id)?.name ?? ""} R${tournament.myTotals.length + 1}` : ""}</span>
                  </button>
                </div>
              )}

              {/* Online & Compete page */}
              {hub === "online" && (
                <div className={`w-full flex flex-col gap-3 ${menuTopMargin}`}>
                  <button type="button" onClick={() => setHub("home")} className={`${titleCardSm} !flex-none self-start px-3`}>‹ Back</button>
                  <button type="button" onClick={() => setHub("challenge")} className={hubCard}>
                    <span className="font-black text-lg">Challenge Friends</span>
                  </button>
                  <button type="button" onClick={() => setRankedOpen(true)} className={hubCard}>
                    <span className="font-black text-lg">Ranked</span>
                  </button>
                </div>
              )}

              {/* Challenge Friends — an inline page so the logo/profile stay above */}
              {hub === "challenge" && (
                <div className={`w-full ${menuTopMargin}`}>
                  <ChallengePanel
                    online={!!supa}
                    onBack={() => setHub("online")}
                    onCreate={() => createLobby(profile.name)}
                    onJoin={(code) => joinLobby(code, profile.name)}
                  />
                </div>
              )}

              {/* Practice page — skills + grind any hole, logo/profile stay above */}
              {hub === "practice" && (
                <div className={`w-full flex flex-col gap-3 ${menuTopMargin}`}>
                  <button type="button" onClick={() => setHub("home")} className={`${titleCardSm} !flex-none self-start px-3`}>‹ Back</button>
                  <DayShotCard today={today} onPick={(i) => { setHub("oneShot"); startMini("shot", i); }} />
                  <button type="button" onClick={() => setTutorialOpen(true)} className={hubCard}>
                    <span className="font-black text-lg">How to Play</span>
                  </button>
                  <button type="button" onClick={() => startMini("putt")} className={hubCard}>
                    <span className="font-black text-lg">Putting</span>
                  </button>
                  <button type="button" onClick={() => startMini("target")} className={hubCard}>
                    <span className="font-black text-lg">Accuracy</span>
                  </button>
                  <button type="button" onClick={() => setHub("oneShot")} className={hubCard}>
                    <span className="font-black text-lg">One Shot <span className="text-[#f5d24a] font-mono text-sm">{shotTotal}/{SHOTS.length * 3} ★</span></span>
                  </button>
                  <button type="button" onClick={() => setHub("holePractice")} className={hubCard}>
                    <span className="font-black text-lg">Hole Practice</span>
                  </button>
                </div>
              )}

              {hub === "oneShot" && (
                <div className={`w-full ${menuTopMargin}`}>
                  <OneShotPicker today={today} onBack={() => setHub("practice")} onPick={(i) => startMini("shot", i)} />
                </div>
              )}

              {/* Hole Practice — pick any hole on any course (inline, logo/profile stay above) */}
              {hub === "holePractice" && (
                <div className={`w-full ${menuTopMargin}`}>
                  <HolePracticePicker
                    onBack={() => setHub("practice")}
                    onPick={(m, i, seed, wind) => startPractice(m, i, seed, wind)}
                  />
                </div>
              )}
            </div>
            </div>
            </div>
          </div>
          </>
        )}

        {screen === "holeComplete" && onlineView && (() => {
          const sl = scoreLabel(hud.throws, onlineView.par);
          const rows = Object.entries(onlineScores)
            .map(([id, s]) => ({ id, ...s }))
            // Furthest-along first, then lowest score — so someone who quit a few
            // holes in (low `thru`) can't sit on top with an artificially small total.
            .sort((a, b) => (b.thru - a.thru) || (a.total - b.total));
          const maxThru = rows.reduce((m, r) => Math.max(m, r.thru), 0);
          const lead = rows.filter((r) => r.thru === maxThru).reduce((m, r) => Math.min(m, r.total), Infinity);
          return (
            <Overlay onTap={nextHole}>
              <p className="text-gray-400 text-[11px] font-semibold uppercase tracking-[0.15em]">Hole {onlineView.hole + 1}</p>
              <p className="text-[#36D7B7] font-black text-2xl leading-none">{sl.emoji && `${sl.emoji} `}{sl.name}</p>
              <div className="w-full max-w-[260px] space-y-1 pt-1">
                {rows.map((r) => (
                  <div key={r.id} className="flex items-center justify-between bg-white/5 rounded-lg px-3 py-1.5 text-sm">
                    <span className="text-white font-semibold truncate">{r.thru === maxThru && r.total === lead ? "👑 " : ""}{r.id === onlineView.myId ? `${r.name} (you)` : r.name}</span>
                    <span className="text-gray-300 font-mono text-xs">thru {r.thru} · {r.total}</span>
                  </div>
                ))}
              </div>
              <p className="text-white/70 text-xs pt-1">tap anywhere to continue</p>
            </Overlay>
          );
        })()}
        {screen === "holeComplete" && !onlineView && (() => {
          const sl = scoreLabel(hud.throws, hud.par);
          const tone =
            sl.tone === "great" ? "text-[#f5d24a]" :
            sl.tone === "good" ? "text-[#36D7B7]" :
            sl.tone === "even" ? "text-white" : "text-[#e08a3b]";
          return (
            <Overlay onTap={nextHole}>
              <p className="text-gray-400 text-[11px] font-semibold uppercase tracking-[0.15em]">Hole {hud.practiceHole ?? hud.hole}{hud.practiceHole ? " · practice" : ""}</p>
              <p className={`${tone} font-black text-4xl leading-none`} style={sl.tone === "great" ? { textShadow: "0 0 18px rgba(245,210,74,0.55)" } : undefined}>
                {sl.emoji && `${sl.emoji} `}{sl.name}
              </p>
              <p className="text-gray-300 text-sm">{hud.throws} throws · par {hud.par}</p>
              {holeBestNote && (
                <p className="text-xs font-semibold">
                  {holeBestNote.isNew
                    ? <span className="text-[#f5d24a]">★ New best for this hole!</span>
                    : <span className="text-gray-500">Your best here: {holeBestNote.best}</span>}
                </p>
              )}
              {/* Round scorecard so far — a row per nine; non-pars boxed + color-coded
                  (birdie-or-better green, bogey-or-worse red). */}
              {hud.pars.length > 0 && (
                <div className="w-full max-w-[280px] bg-black/25 border border-white/15 rounded-xl px-2.5 py-2.5 space-y-1.5">
                  {(hud.pars.length > 9 ? [[0, 9], [9, hud.pars.length]] : [[0, hud.pars.length]]).map(([from, to]) => {
                    const cells = hud.pars.slice(from, to);
                    return (
                      <div key={from} className="grid gap-x-1 gap-y-0.5 justify-center items-center" style={{ gridTemplateColumns: `repeat(${cells.length}, 22px)` }}>
                        {/* Hole numbers */}
                        {cells.map((_, i) => (
                          <span key={`n${from + i}`} className="text-center text-[10px] font-semibold leading-none text-gray-300">{hud.practiceHole ?? from + i + 1}</span>
                        ))}
                        {/* Divider under the numbers, above the pars */}
                        <div className="col-span-full border-t border-white/15" />
                        {/* Par per hole */}
                        {cells.map((p, i) => (
                          <span key={`p${from + i}`} className="text-center text-[9px] leading-none text-gray-500">{p}</span>
                        ))}
                        {/* Score cells — non-pars boxed + color-coded */}
                        {cells.map((p, i) => {
                          const idx = from + i;
                          const s = hud.scores[idx];
                          const diff = s == null ? null : s - p;
                          const boxed = diff != null && diff !== 0;
                          const color = scoreColor(diff);
                          return (
                            <span
                              key={`s${idx}`}
                              className={`w-[22px] h-[22px] flex items-center justify-center text-[11px] font-mono font-bold leading-none border ${boxed ? "rounded-md" : ""}`}
                              style={{ color, borderColor: boxed ? color : "transparent" }}
                            >
                              {s ?? "·"}
                            </span>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              )}
              {tournLiveView && (() => {
                const top = tournLiveView.rows.slice(0, 10);
                const me = tournLiveView.rows.find((r) => r.you)!;
                const par = (n: number) => (n === 0 ? "E" : n > 0 ? `+${n}` : `${n}`);
                const row = (r: TournLiveRow, key: string) => (
                  <div key={key} className={`flex items-center gap-2 px-2.5 py-1 text-xs ${r.you ? "bg-[#36D7B7]/15 text-[#36D7B7] font-bold rounded" : "text-gray-300"}`}>
                    <span className="font-mono w-6 text-right">{livePlace(tournLiveView.rows, r)}</span>
                    <span className="flex-1 truncate text-left">{r.name}</span>
                    <span className="font-mono">{par(r.toPar)}</span>
                    <span className="font-mono font-bold w-7 text-right text-white">{r.total}</span>
                  </div>
                );
                return (
                  <div className="w-full max-w-[260px]">
                    <p className="text-[#f5d24a] text-[10px] font-bold uppercase tracking-wide mb-1 text-center">🏟 Leaderboard · thru {hud.hole}</p>
                    <div className="bg-black/30 rounded-lg p-1 space-y-0.5">
                      {top.map((r) => row(r, `t${r.rank}`))}
                      {me.rank > 10 && (
                        <>
                          <div className="text-center text-gray-600 text-xs leading-none">···</div>
                          {row(me, "me")}
                        </>
                      )}
                    </div>
                  </div>
                );
              })()}
              <p className="text-white/70 text-xs pt-1">tap anywhere to continue</p>
            </Overlay>
          );
        })()}

        {tutorialOpen && <TutorialPanel onClose={() => setTutorialOpen(false)} onTry={startTutorial} />}

        {goalToast ? <GoalToast emoji={goalToast.emoji} text={`Goal complete: ${goalToast.title}`} />
          : missedCoins > 0 && <GoalToast emoji="🎯" text={`Goals you finished: +${fmtCoins(missedCoins)} coins`} />}

        {undo && undo.on === screen && <UndoToast undo={undo} onUndo={() => { setUndo(null); undo.run(); }} />}

        {/* Mounted only once the level-up disc pick is closed, so the two never
            stack (and the name field's autofocus doesn't land behind the picker). */}
        {namePrompt && !levelUp && (
          <BoardNamePrompt
            initialName={profile.name.trim()}
            error={namePrompt.error}
            canSignIn={!!supa && !user}
            onPost={(name) => answerNamePrompt({ kind: "name", name })}
            onSkip={() => answerNamePrompt({ kind: "skip" })}
            onSignIn={() => { setNamePrompt(null); setPostStatus(null); openSignIn(); }}
          />
        )}

        {statsOpen && <StatsPanel year={year} name={profile.name.trim()} onClose={() => setStatsOpen(false)} />}

        {boardsOpen && <LeaderboardPanel initial={boardsOpen === true ? undefined : boardsOpen} onClose={() => setBoardsOpen(false)} />}


        {/* Lobby (shown on the title screen until the host starts) */}
        {screen === "title" && lobby && (
          <LobbyPanel
            lobby={lobby}
            players={lobbyPlayers}
            onHole={stillPlaying(lobbyPlayers, onlineScores, finalPars.length)}
            hostLeft={hadHost && !lobbyPlayers.some((p) => p.host)}
            error={lobbyError}
            courses={CHALLENGE_COURSES}
            onPickCourse={pickCourse}
            onStart={startOnlineHost}
            onLeave={leaveLobby}
          />
        )}

        {tournamentOpen && (
          <TournamentPanel
            tournaments={TOURNAMENTS}
            active={tournament}
            bests={tournBests}
            onStart={(def) => {
              // Starting a tournament drops you straight into round 1 — you play the
              // whole event through in one sitting (no save-and-continue).
              const t: Tournament = { id: def.id, seed: def.seed, round: 0, myTotals: [], fieldTotals: [], madeCut: true, finished: false };
              saveTournament(t);
              playTournamentRound(t);
            }}
            onAbandon={() => saveTournament(null)}
            onPlayRound={playTournamentRound}
            onClose={() => setTournamentOpen(false)}
          />
        )}


        {seasonReward && (() => {
          const tier = TIERS.find((t) => t.key === seasonReward.tierKey) ?? TIERS[0];
          return (
            <div role="dialog" aria-modal="true" aria-label="Season reward" className="absolute inset-0 z-40 flex items-center justify-center bg-[#0f1117]/85 backdrop-blur-sm rounded-lg px-6" onClick={() => setSeasonReward(null)}>
              <div className="text-center">
                <p className="text-gray-400 text-[11px] font-semibold uppercase tracking-wider">{centralMonthLabel(seasonReward.season)} · season complete</p>
                <p className="text-7xl my-2 leading-none">{tier.emoji}</p>
                <p className="font-black text-2xl" style={{ color: tier.color }}>Finished {tier.name}</p>
                <p className="text-[#f5d24a] font-black text-3xl mt-3">+{seasonReward.coins} <Coin className="!w-6 !h-6 align-[-2px]" /></p>
                <p className="text-gray-300 text-sm mt-2">Season reward · earned the {tier.name} badge 🏅</p>
                <button type="button" autoFocus onClick={() => setSeasonReward(null)} className={`${btn} mt-4`}>Claim</button>
              </div>
            </div>
          );
        })()}

        {careerOpen && careerSlot == null && (
          <CareerSlots
            careers={careers}
            onPick={openCareerSlot}
            onDelete={deleteCareerSlot}
            onBack={() => setCareerOpen(false)}
          />
        )}

        {careerOpen && careerSlot != null && (
          <CareerPanel
            key={careerSlot}
            career={career}
            lastResult={careerLastResult}
            lastCoins={careerCoins}
            notes={careerNotes}
            onClose={leaveCareer}
            onStart={startNewCareer}
            onPlay={(ev) => { const c = careerRef.current; if (c) startCareerEvent(c, ev); }}
            onSim={simCareerEvent}
            onAllocateSkill={(k, d) => { const c = careerRef.current; if (c) saveCareer(spendSkillPoint(c, k, d)); }}
            onAdvance={() => advanceCareerSeason({})}
            onRetire={() => { const c = careerRef.current; if (c) saveCareer(retire(c)); }}
            onAbandon={() => { deleteCareerSlot(careerSlot); leaveCareer(); }}
            onSign={(id) => { const c = careerRef.current; if (c) saveCareer(signSponsor(c, id)); }}
            onUnsign={(id) => { const c = careerRef.current; if (c) saveCareer(unsignSponsor(c, id)); }}
            onBuyTrain={() => { const c = careerRef.current; if (c) saveCareer(buyTrainingPoint(c)); }}
            onBuyDisc={(key) => { const c = careerRef.current; if (c) saveCareer(buyCareerDisc(c, key)); }}
            onToggleBag={(key) => { const c = careerRef.current; if (c) saveCareer(toggleCareerBag(c, key)); }}
            onBuyCosmetic={(ownKey, cost) => { const c = careerRef.current; if (c) saveCareer(buyCareerCosmetic(c, ownKey, cost)); }}
            onEquipLook={(slot, key) => { const c = careerRef.current; if (c) saveCareer(equipCareerLook(c, slot, key)); }}
            dismissNotes={() => setCareerNotes([])}
          />
        )}

        {coursesOpen && (
          <CoursesPanel
            courses={FIXED_COURSES}
            tourCourses={TOUR_COURSE_INFOS}
            bests={{ course: bestScore, winthrop: winthropBest, olympus: olympusBest }}
            tourBests={tourBests}
            onClose={() => setCoursesOpen(false)}
            onPlay={(m, seed) => { setCoursesOpen(false); startGame(m, seed); }}
          />
        )}

        {proTourOpen && (
          <ProTourPanel
            bests={tourBests}
            initial={proTourInitial}
            onPassport={() => { setProTourOpen(false); setPassportOpen(true); }}
            onClose={() => setProTourOpen(false)}
            onPlay={(seed) => { setProTourOpen(false); startGame("tour", seed); }}
          />
        )}

        {passportOpen && (
          <PassportPanel
            bests={tourBests} goldStamps={goldStamps} owned={owned}
            onOpenCourse={(stop, courseId) => { setPassportOpen(false); setProTourInitial({ stop, courseId }); setProTourOpen(true); }}
            onShared={() => track("passport_share")}
            onClose={() => setPassportOpen(false)}
          />
        )}

        {shopOpen && (
          <ShopPanel coins={coins} unlocked={unlocked} owned={owned} level={playerLevel} profile={profile} onBuy={buyItem} onEquip={(field, key) => saveProfile({ ...profile, [field]: key })} onClose={() => setShopOpen(false)} />
        )}

        {bagOpen && (
          <BagPanel
            bag={bag} unlocked={unlocked} owned={owned} level={playerLevel} mastery={mastery}
            onAdd={addToBag} onRemove={removeFromBag} onMove={moveInBag}
            onShop={() => { setBagOpen(false); setShopOpen(true); }}
            onClose={() => setBagOpen(false)}
          />
        )}

        {profileOpen && (
          <ProfilePanel
            profile={profile}
            coins={coins}
            owned={owned}
            unlocked={unlocked}
            roundsPlayed={roundsPlayed}
            shotStars={shotTotal}
            bestScore={bestScore}
            winthropBest={winthropBest}
            olympusBest={olympusBest}
            bagCount={bag.length}
            mastery={mastery}
            passport={{ stamps: passportT.stamps, stops: passportT.stops, bagTag: owned.includes("passport:bagtag"), onOpen: () => { setProfileOpen(false); setPassportOpen(true); } }}
            streak={streak}
            longestStreak={Math.max(streakState.longest, longestRun(keptDays, liveStreak.frozenDays))}
            onSave={saveProfile}
            onBuyAvatar={buyAvatar}
            onBag={() => { setProfileOpen(false); setBagOpen(true); }}
            onShop={() => { setProfileOpen(false); setShopOpen(true); }}
            year={!!year}
            onStats={() => { setProfileOpen(false); setStatsOpen(true); }}
            hasAuth={!!supa}
            user={user}
            onAccount={() => { setProfileOpen(false); setAuthErr(null); setAuthMsg(null); setAuthOpen(true); }}
            onSignOut={signOut}
            onClose={() => setProfileOpen(false)}
          />
        )}

        {rankedOpen && (
          <RankedPanel
            ranked={ranked}
            onPlay={startRankedRound}
            onClose={() => setRankedOpen(false)}
          />
        )}

        {placementReveal && (
          <PlacementReveal result={placementReveal} marks={placeMarks} onClose={() => setPlacementReveal(null)} />
        )}

        {challengesOpen && (
          <ChallengesPanel
            history={history}
            owned={owned}
            coins={coins}
            today={today}
            onClaim={claimChallenge}
            onClose={() => setChallengesOpen(false)}
          />
        )}

        {settingsOpen && (
          <SettingsPanel
            onClose={() => setSettingsOpen(false)}
            throwStyle={defaultThrowStyle} setThrowStyle={setDefaultThrowStyle}
            release={defaultRelease} setRelease={setDefaultRelease}
            musicVolume={musicVolume} setMusicVolume={setMusicVolume}
            leftHanded={leftHanded} setLeftHanded={setLeftHanded}
            showGhost={showGhost} setShowGhost={setShowGhost}
            muted={muted} onToggleSound={toggleMute}
          />
        )}

        {authOpen && (
          <AuthPanel
            onClose={() => { setRecovering(false); setAuthOpen(false); }}
            user={user}
            recovering={recovering}
            email={authEmail} setEmail={setAuthEmail}
            password={authPassword} setPassword={setAuthPassword}
            busy={authBusy} error={authErr} message={authMsg}
            clearFeedback={() => { setAuthErr(null); setAuthMsg(null); }}
            onSignIn={signIn} onSignUp={signUp} onSignOut={signOut}
            onResetPassword={resetPassword} onUpdatePassword={updatePassword}
          />
        )}

        {/* In-round pause menu */}
        {pauseMenu?.leave && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0f1117]/80 backdrop-blur-sm px-6">
            <div ref={pauseRef} role="dialog" aria-modal="true" aria-labelledby="leave-title" className="w-full max-w-[240px] flex flex-col gap-2.5">
              <h2 id="leave-title" className="text-white font-black text-2xl text-center mb-1">Leave this game?</h2>
              <button type="button" autoFocus onClick={() => setPauseMenu(null)} className={`${btn} w-full !mt-0`}>Keep playing</button>
              <button type="button" onClick={() => { window.location.href = GAMES_URL; }}
                className="w-full bg-[#1a1d23] border border-white/15 hover:border-white/35 text-white font-bold py-3 rounded-lg transition">
                Leave
              </button>
            </div>
          </div>
        )}
        {pauseMenu && !pauseMenu.leave && (screen === "playing" || screen === "holeComplete") && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#0f1117]/80 backdrop-blur-sm rounded-lg px-6">
            <div ref={pauseRef} role="dialog" aria-modal="true" aria-labelledby="pause-title" className="w-full max-w-[240px] flex flex-col gap-2.5">
              <h2 id="pause-title" className="text-white font-black text-2xl text-center mb-1">Paused</h2>
              <button type="button" autoFocus onClick={() => setPauseMenu(null)} className={`${btn} w-full !mt-0`}>Continue</button>
              {pauseMenu.isCareer && (
                <button type="button" onClick={simCurrentCareerRound}
                  className="w-full bg-[#1a1d23] border border-white/15 hover:border-white/35 text-white font-bold py-3 rounded-lg transition">
                  ⚡ Sim rest of round
                </button>
              )}
              {pauseMenu.canRestart && (
                <button type="button" onClick={restartRound}
                  className="w-full bg-[#1a1d23] border border-white/15 hover:border-white/35 text-white font-bold py-3 rounded-lg transition">
                  Restart round
                </button>
              )}
              <button type="button" onClick={exitToHome}
                className="w-full bg-[#1a1d23] border border-white/15 hover:border-white/35 text-white font-bold py-3 rounded-lg transition">
                Exit to home
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Replay controls replace the disc rack while watching a recorded round */}
      {screen === "playing" && replayView && (
        <div className="shrink-0 w-full border-t border-white/10 bg-[#13161b]">
          <div className="mx-auto w-full max-w-[480px] px-3 pt-2.5 pb-[max(calc(env(safe-area-inset-bottom)+0.4rem),1.25rem)] flex flex-col gap-2">
            <div className="flex items-center gap-3">
              <GamesLink className="w-11 h-11" />
              <div className="min-w-0 flex-1 flex flex-col gap-2">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#36D7B7]">▶ Replay</span>
                  <span className="text-[11px] text-gray-400 text-right min-w-0">{replayView.data.name} · {replayCap?.course} · {replayCap?.score}</span>
                </div>
                <div className="text-white text-sm font-bold">
                  {replayView.ended ? "Round complete" : `Hole ${hud.hole} of ${hud.holes} · par ${hud.par}${replayOnHole ? ` · scored ${replayOnHole}` : ""}`}
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              {clip && !clip.file && !clip.note ? (<>
                <span role="status" className="flex-1 flex items-center justify-center min-h-11 text-white font-bold text-sm"><span aria-hidden className="mr-2 text-[#ff6b6b]">●</span>Filming hole {clip.hole}…</span>
                <button type="button" onClick={dropClip} className="flex-1 bg-[#1a1d23] border border-white/15 hover:border-white/35 text-white font-bold min-h-11 rounded-lg transition text-sm">Cancel</button>
              </>) : replayView.ended ? (<>
                <button type="button" onClick={() => startReplay(replayView.data, replayView.fromResults)} className="flex-1 bg-[#1a1d23] border border-white/15 hover:border-white/35 text-white font-bold min-h-11 rounded-lg transition text-sm">↻ Watch again</button>
                {!replayView.fromResults && replayCard(replayView.data).play ? (
                  <button type="button" onClick={() => playReplayCourse(replayView.data)} className={`${btn} flex-1 !mt-0 !py-2.5 min-h-11 text-sm`}>⛳ Play it</button>
                ) : null}
                <button type="button" onClick={endReplay} className={`${btn} flex-1 !mt-0 !py-2.5 min-h-11 text-sm`}>Done</button>
              </>) : (<>
                <button type="button" onClick={() => setReplaySpeed(replayView.speed === 1 ? 2 : 1)} className="flex-1 bg-[#1a1d23] border border-white/15 hover:border-white/35 text-white font-bold min-h-11 rounded-lg transition text-sm">{replayView.speed === 1 ? "2× speed" : "1× speed"}</button>
                <button type="button" onClick={skipReplayHole} className="flex-1 bg-[#1a1d23] border border-white/15 hover:border-white/35 text-white font-bold min-h-11 rounded-lg transition text-sm">Skip hole ›</button>
                <button type="button" onClick={endReplay} className="flex-1 bg-[#1a1d23] border border-white/15 hover:border-white/35 text-white font-bold min-h-11 rounded-lg transition text-sm">Exit</button>
              </>)}
            </div>
            {canFilm() && (!clip || clip.file || clip.note) && (
              <div className="flex gap-2">
                {clip?.file && <button type="button" onClick={saveClip} className={`${btn} flex-1 !mt-0 !py-2.5 min-h-11 text-sm`}>⬇ Save hole {clip.hole} video</button>}
                {!!replayView.data.paths[hud.hole - 1]?.length && <button type="button" onClick={filmHole} className="flex-1 bg-[#1a1d23] border border-white/15 hover:border-white/35 text-white font-bold min-h-11 rounded-lg transition text-sm">🎬 Film this hole</button>}
              </div>
            )}
            {clip?.note && <p role="status" className="text-[#36D7B7] text-xs text-center">{clip.note}</p>}
          </div>
        </div>
      )}

      {/* A shared replay link (?rp=) waits for a tap so audio can start. */}
      {(pendingReplay || replayLoadErr) && screen !== "playing" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f1117]/85 backdrop-blur-sm px-6">
          <div role="dialog" aria-modal="true" aria-label={pendingReplay ? "Shared replay" : "Replay link"} className="w-full max-w-[340px] max-h-[calc(100dvh-2rem)] overflow-y-auto bg-[#1a1d23] border border-white/15 rounded-xl p-5 flex flex-col gap-3 text-center">
            {pendingReplay ? (<>
              <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#36D7B7]">Shared replay{pendingCard?.stop ? ` · ${pendingCard.stop}` : ""}</div>
              <div className={`font-black text-2xl leading-tight ${pendingCard?.highlight ? (pendingCard.highlight.diff <= -2 || pendingCard.highlight.score === 1 ? "text-[#f5d24a]" : "text-[#36D7B7]") : "text-white"}`}>{pendingCard?.headline}</div>
              <div className="text-gray-300 text-sm"><span className="text-white font-bold">{pendingReplay.name}</span> at {pendingCard?.course}</div>
              <div className="flex items-end justify-center gap-2">
                <span className="text-white font-black text-4xl leading-none">{pendingCard?.total}</span>
                <span className={`font-black text-xl ${pendingCard && pendingCard.total < pendingCard.par ? "text-[#36D7B7]" : pendingCard && pendingCard.total > pendingCard.par ? "text-[#e08a3b]" : "text-white"}`}>{pendingCard?.toPar}</span>
                <span className="text-gray-400 text-xs pb-0.5">par {pendingCard?.par}</span>
              </div>
              {pendingMap && (
                <figure className="relative mx-auto w-full max-w-[220px] aspect-[2/3] rounded-lg overflow-hidden border border-white/15">
                  {/* eslint-disable-next-line @next/next/no-img-element -- inline SVG data URI, nothing to optimize */}
                  <img src={pendingMap.src} alt={`Hole ${pendingMap.hole.hole} flight paths`} className="w-full h-full object-cover" />
                  <figcaption className="absolute inset-x-0 bottom-0 flex justify-between bg-[#13161b]/90 px-2 py-1 text-[11px] font-bold text-white">
                    <span>Hole {pendingMap.hole.hole} · par {pendingMap.hole.par}</span><span style={{ color: resultColor(pendingMap.hole) === "#3a4150" ? "#9aa4b2" : resultColor(pendingMap.hole) }}>{pendingMap.hole.label}</span>
                  </figcaption>
                </figure>
              )}
              <div role="group" className="flex flex-wrap justify-center gap-[3px]" aria-label="Scorecard">
                {pendingCard?.holes.map((h) => (
                  <span key={h.hole} title={`Hole ${h.hole}: ${h.label}`} className="w-[22px] h-[22px] rounded text-[11px] font-black flex items-center justify-center" style={{ background: resultColor(h), color: h.diff === 0 ? "#cfd6e0" : "#0f1117" }}>{h.score}</span>
                ))}
              </div>
              <button type="button" onClick={() => startReplay(pendingReplay)} className={`${btn} w-full !mt-1`}>▶ Watch the replay</button>
              {pendingCard?.play && (
                <button type="button" onClick={() => playReplayCourse(pendingReplay)} className="w-full bg-[#1a1d23] border border-white/15 hover:border-white/35 text-white font-bold min-h-11 rounded-lg transition text-sm">⛳ Play this course</button>
              )}
              <button type="button" onClick={() => { setPendingReplay(null); try { window.history.replaceState(null, "", location.pathname); } catch { /* ignore */ } }} className="min-h-11 -my-1 text-gray-400 text-xs hover:text-white">Not now</button>
            </>) : (<>
              <div className="text-white font-bold">{replayLoadErr}</div>
              <button type="button" onClick={() => { setReplayLoadErr(null); try { window.history.replaceState(null, "", location.pathname); } catch { /* ignore */ } }} className={`${btn} w-full !mt-1`}>OK</button>
            </>)}
          </div>
        </div>
      )}

      {/* Control panel: disc rack + flight/stance/mute — only while in a round */}
      {(screen === "playing" || screen === "holeComplete") && !replayView && (
        <ControlPanel
          side={controlsBeside?.right}
          desktop={!!sideLayout}
          activeBag={activeBag}
          discIndex={discIndex}
          onSelectDisc={(i) => { selectDisc(i); tutUsed("disc"); }}
          release={release}
          onRelease={(r) => { setRelease(r); tutUsed("angle"); }}
          throwStyle={throwStyle}
          onThrowStyle={(st) => { setThrowStyle(st); tutUsed("stance"); }}
          onMenu={openPauseMenu}
          onGames={onGames}
        />
      )}

      {tutStep != null && (screen === "playing" || screen === "holeComplete") && !pauseMenu && (
        <TutorialCoach
          step={tutStep}
          onNext={tutNext}
          onSkip={exitToHome}
          locate={(t) => {
            if (t === "board" || t === "wind") {
              const cv = canvasRef.current;
              if (!cv) return null;
              const r = cv.getBoundingClientRect();
              if (t === "board") return { x: r.left, y: r.top, w: r.width, h: r.height };
              const b = windBoxRef.current;
              const kx = r.width / W, ky = r.height / H;
              return b && { x: r.left + b.x * kx, y: r.top + b.y * ky, w: b.w * kx, h: b.h * ky };
            }
            const r = document.querySelector(`[data-tut="${t}"]`)?.getBoundingClientRect();
            return r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
          }}
        />
      )}

      {/* Results: scorecard + save + leaderboard */}
      {/* Practice mini-game results */}
      {levelUp && (
        <LevelUpPanel level={levelUp.level} choices={levelUp.choices} bagHasRoom={bag.length < BAG_MAX} onPick={claimLevelUp} />
      )}

      {miniResult && (
        <div className="fixed inset-0 z-50 overflow-y-auto flex items-start sm:items-center justify-center bg-[#0f1117]/95 backdrop-blur-sm px-6 pt-[max(env(safe-area-inset-top),1.5rem)] pb-[max(env(safe-area-inset-bottom),1.5rem)]">
          <div role="dialog" aria-modal="true" aria-label={miniResult.kind === "putt" ? "Putting Practice" : "Accuracy Practice"} className="w-full max-w-xs text-center space-y-3 my-auto">
            <p className="text-5xl">{miniResult.kind === "putt" ? "⛳" : "🎯"}</p>
            <h2 className="text-white font-black text-2xl">{miniResult.kind === "putt" ? "Putting Practice" : "Accuracy Practice"}</h2>
            {miniResult.kind === "putt" ? (
              <p className="text-gray-300">You sank <span className="text-[#36D7B7] font-bold">{miniResult.makes}</span> putt{miniResult.makes === 1 ? "" : "s"} — longest <span className="text-white font-bold">{miniResult.best} ft</span>.</p>
            ) : (
              <p className="text-gray-300">You scored <span className="text-[#f5d24a] font-bold">{miniResult.points}</span> points over 10 throws.</p>
            )}
            <p className="text-[#f5d24a] font-bold text-lg">+{miniResult.coins} <Coin className="!w-4 !h-4" /></p>
            {/* Global leaderboard for this mini (most putts made / most accuracy points) */}
            <div className="bg-[#1a1d23] border border-white/5 rounded-2xl overflow-hidden text-left">
              <p className="text-white font-bold text-sm px-4 py-2.5 border-b border-white/5">
                🏆 {miniResult.kind === "putt" ? "Putting leaderboard" : "Accuracy leaderboard"}
              </p>
              {!Array.isArray(miniBoard) || miniBoard.length === 0 ? (
                <p className="text-gray-400 text-sm text-center py-6">{boardNote(miniBoard)}</p>
              ) : (
                <ol>
                  {miniBoard.slice(0, 8).map((row, i) => {
                    const mine = myBoardName != null && row.name === myBoardName;
                    return (
                      <li
                        key={`${row.name}-${row.created_at}`}
                        className={`flex items-center gap-3 px-4 py-2 text-sm ${i !== 0 ? "border-t border-white/5" : ""} ${mine ? "bg-[#36D7B7]/10" : ""}`}
                      >
                        <span className="text-gray-400 font-mono w-6 text-right">{i + 1}</span>
                        <span className={`flex-1 truncate ${mine ? (goldName ? "text-[#f5d24a] font-bold" : "text-[#36D7B7] font-bold") : "text-white"}`}>{row.name}</span>
                        <span className="text-white font-mono font-bold w-16 text-right">{row.strokes}{miniResult.kind === "putt" ? " made" : " pts"}</span>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
            {miniPost?.status === "posted" && <p className="text-center text-[#36D7B7] text-xs font-semibold">Posted as {miniPost.as} ✓</p>}
            {miniPost?.status === "skipped" && (
              <p className="text-center text-gray-400 text-xs">
                Not posted (you chose Skip).{" "}
                <button type="button" onClick={() => reaskBoardName((c) => void runMiniPost(miniResult, c, () => true))} className="min-h-11 px-1 text-[#36D7B7] font-semibold hover:underline">Post my scores</button>
              </p>
            )}
            {miniPost?.status === "queued" && <p role="status" className="text-center text-gray-400 text-xs">No connection. This score posts by itself once you&apos;re back online.</p>}
            {miniPost?.status === "error" && !miniPost.reserved && <p className="text-center text-red-400 text-xs">{miniPost.error}</p>}
            <div className="flex flex-col gap-2 pt-1">
              <button type="button" onClick={() => startMini(miniResult.kind)} className={`${btn} w-full`}>↻ Play again</button>
              <button type="button" onClick={() => { audioRef.current?.stopMusic(); setMiniResult(null); }} className="w-full bg-[#1a1d23] border border-white/15 hover:border-white/35 text-white font-bold py-3 rounded-lg transition">🏠 Done</button>
            </div>
          </div>
          <GamesLink />
        </div>
      )}

      {screen === "gameComplete" && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[#0f1117]/95 backdrop-blur-sm px-4 pt-[max(env(safe-area-inset-top),1rem)] pb-[max(env(safe-area-inset-bottom),1rem)] flex items-start sm:items-center justify-center">
          {/* >= 1024 px: two columns (score + card | achievements, board, actions); phones keep one. */}
          <div className="w-full max-w-lg lg:max-w-[1120px] space-y-3 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-8 lg:items-start my-auto">
            <div className="space-y-3">
            <div className="text-center">
              <p className="px-12 text-gray-400 text-[11px] lg:text-xs font-semibold uppercase tracking-wide">
                {finalPracticeHole != null
                  ? `${finalMode === "winthrop" ? "Winthrop Lake" : finalMode === "olympus" ? "Olympus" : finalMode === "tour" ? tourVenue(finalSeed) : "Glendoveer East"} · hole ${finalPracticeHole} · par ${finalParTotal}`
                  : finalIsDaily
                    ? `Today's course · ${finalPars.length} holes · par ${finalParTotal}`
                    : finalMode === "ranked"
                      ? `Ranked · ${finalPars.length} holes · par ${finalParTotal}`
                      : finalMode === "tour"
                        ? `${tourVenue(finalSeed)} · ${finalPars.length} holes · par ${finalParTotal}`
                        : `${finalMode === "winthrop" ? "Winthrop Lake" : finalMode === "olympus" ? "Olympus" : "Glendoveer East"} · 18 holes · par ${finalParTotal}`}
              </p>
              <h2 className="px-12 text-white font-black text-2xl mt-0.5">
                {finalOnline ? "Match complete!" : finalPracticeHole != null ? "Practice complete!" : finalIsDaily ? "Daily Challenge complete!" : "Round complete!"}
              </h2>
              {/* Personal headline only for solo rounds — in Pass & Play / online
                  the standings tables below are the real result (finalTotal is
                  just one player's card). */}
              {!finalOnline && (<>
                <p className="text-[#36D7B7] font-bold text-lg mt-1">
                  {finalTotal} throws · {finalIsProTour && finalPracticeHole == null ? `${overStr(finalOver)} vs real par ${finalParTotal}` : finalOver === 0 ? "Even par" : overStr(finalOver)}
                  {isNewBest && <span className="ml-2 text-[#f5d24a]">★ New best!</span>}
                </p>
                {finalBest != null && !isNewBest && (
                  <p className="text-gray-400 text-xs mt-0.5">Your best: {finalBest} ({overStr(finalBest - finalParTotal)})</p>
                )}
                {coinReward > 0 && (
                  <p className="text-[#f5d24a] text-sm font-bold mt-1">+{coinReward} <Coin /></p>
                )}
                {masteryResult && <MasteryLine gains={masteryResult.gains} />}
              </>)}
              {/* Share right under the score, above the fold on phones: the moment
                  a player is most likely to share. A challenge round shares as
                  "Send it back" (same card, the text names the challenger). */}
              {finalChallenge && (
                <p className={`text-sm font-bold mt-1.5 ${finalTotal < finalChallenge.score ? "text-[#36D7B7]" : finalTotal === finalChallenge.score ? "text-gray-300" : "text-[#e08a3b]"}`}>
                  ⚔ vs {finalChallenge.name} ({finalChallenge.score}):{" "}
                  {finalTotal < finalChallenge.score ? "You win!" : finalTotal === finalChallenge.score ? "Tied!" : "They got you."}
                </p>
              )}
              {finalChallenge ? (
                <button type="button" onClick={() => void shareCard()}
                  className="mt-2 min-h-11 rounded-lg border border-[#e0923b]/60 bg-[#e0923b]/15 hover:bg-[#e0923b]/25 text-white font-bold px-4 py-2 text-sm transition">
                  ⚔ Send it back to {finalChallenge.name}
                </button>
              ) : (
                <button type="button" onClick={() => void shareCard()}
                  className="mt-2 min-h-11 inline-flex items-center justify-center gap-2 rounded-lg border border-[#36D7B7]/60 bg-[#36D7B7]/15 hover:bg-[#36D7B7]/25 text-white font-bold px-5 py-2 text-sm transition">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 -mt-px" aria-hidden="true">
                    <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                    <path d="m16 6-4-4-4 4" />
                    <path d="M12 2v13" />
                  </svg>
                  Share
                </button>
              )}
              {cardMsg && <p role="status" className="text-[#36D7B7] text-[11px] lg:text-xs mt-1">{cardMsg}</p>}
              {!finalOnline && (<>
                {/* Tip-jar nudge: finished Daily or 18-hole rounds only (lib/support.ts nudgeEligible). */}
                {nudgeEligible({ practice: finalPracticeHole != null, proTour: finalIsProTour, multiplayer: finalOnline, daily: finalIsDaily, holes: finalPars.length }) && (
                  <div className="mt-2.5"><SupportNudge /></div>
                )}
                {/* Daily stars — the day's three to-par goals, lit as earned. */}
                {finalDailyStars && (
                  <div className="mt-2.5 inline-block bg-[#1a1d23] border border-white/10 rounded-xl px-5 py-2.5">
                    <div className="flex items-center justify-center gap-1.5">
                      {finalDailyStars.thresholds.map((t, i) => (
                        <GoalStar key={i} lit={finalDailyStars.earned > i} label={overStr(t)} size={44} />
                      ))}
                    </div>
                    {finalDailyStars.coins > 0 && (
                      <p className="text-[#f5d24a] text-sm font-bold mt-1">+{finalDailyStars.coins} <Coin /> star bonus</p>
                    )}
                    {finalDailyReward ? (
                      <div className="mt-1.5">
                        <p className="text-sm font-bold">
                          {finalDailyReward.coins > 0 && <span className="text-[#f5d24a]">Daily reward +{finalDailyReward.coins} <Coin /> · </span>}
                          <span className="text-[#36D7B7]">🔥 {finalDailyReward.streak}</span>
                        </p>
                        <p role="img" className="mt-1 flex justify-center gap-1.5 text-xs" aria-label={`Last 7 days: ${finalDailyReward.strip.join(", ")}`}>
                          {finalDailyReward.strip.map((m, i) => (
                            <span key={i} aria-hidden className={m === "played" ? "text-[#36D7B7]" : m === "frozen" ? "text-[#7FD3FF]" : "text-gray-500"}>{m === "played" ? "●" : m === "frozen" ? "❄" : "○"}</span>
                          ))}
                        </p>
                        {finalDailyReward.note && <p className="text-gray-300 text-xs mt-1">{finalDailyReward.note}</p>}
                        {finalDailyReward.extra.map((t) => <p key={t} className="text-[#7FD3FF] text-xs font-bold mt-1">{t}</p>)}
                      </div>
                    ) : streak >= 2 && <p className="text-[#e0923b] text-xs font-bold mt-1.5">🔥 {streak}-day Daily streak</p>}
                    <p className="text-gray-400 text-[10px] lg:text-xs mt-1.5">
                      {finalDailyStars.earned === 3
                        ? "All 3 stars — today's course, conquered!"
                        : finalDailyStars.best > finalDailyStars.earned
                          ? `Best today: ${finalDailyStars.best}★ · goals tuned to today's course`
                          : "Goals are tuned to today's course difficulty"}
                    </p>
                  </div>
                )}
                {finalPassport && (
                  <button type="button" onClick={() => setPassportOpen(true)}
                    className="mt-2.5 min-h-11 w-full rounded-xl border border-[#36D7B7]/40 bg-[#1a1d23] px-3 text-sm font-bold text-[#36D7B7] motion-safe:animate-[pulse_1.2s_ease-in-out_1]">
                    {finalPassport}
                  </button>
                )}
                {finalStats && <GameStatsGrid stats={finalStats} className="mt-2.5" />}
              </>)}
              {finalMode === "ranked" && rankedResult && (() => {
                const r = rankedResult;
                // Placement round: show the projected (or final) rank, not an RP delta.
                if ("placement" in r) {
                  return (
                    <div className="mt-3 bg-[#1a1d23] border border-white/10 rounded-xl px-4 py-3 text-left">
                      <div className="flex items-center justify-between">
                        <span className="text-white font-black text-lg">{r.placed ? "🏅 Placement complete!" : `Placement ${r.round}/${r.rounds}`}</span>
                        <span className="font-mono font-bold text-sm text-gray-300">{ordinal(r.place)} of {r.field}</span>
                      </div>
                      <div className="my-3"><PlacementDots marks={placeMarks} done={r.round} total={r.rounds} /></div>
                      <div className="flex items-center gap-2 mt-1.5">
                        <span className="text-xl leading-none">{r.tier.emoji}</span>
                        <span className="font-bold text-sm" style={{ color: r.tier.color }}>{r.placed ? "" : "Projected: "}{r.tier.name}</span>
                      </div>
                      <p className="text-gray-400 text-[11px] lg:text-xs mt-1.5">
                        {r.placed
                          ? `You've been placed in ${r.tier.name}. Ranked rounds from here move your RP up or down.`
                          : `${r.remaining} placement round${r.remaining === 1 ? "" : "s"} to go — your projected rank adjusts as you play.`}
                      </p>
                    </div>
                  );
                }
                const tr = tierFromRP(ranked?.rp ?? 0);
                return (
                  <div className="mt-3 bg-[#1a1d23] border border-white/10 rounded-xl px-4 py-3 text-left">
                    <div className="flex items-center justify-between">
                      <span className="text-white font-black text-lg">{r.win ? "🏆 1st place!" : r.podium ? `${ordinal(r.place)} place!` : `Finished ${ordinal(r.place)} of ${r.field}`}</span>
                      <span className="font-mono font-bold text-sm" style={{ color: r.rpDelta > 0 ? "#36D7B7" : r.rpDelta < 0 ? "#e08a3b" : "#9aa0aa" }}>{r.rpDelta > 0 ? "+" : ""}{r.rpDelta} RP</span>
                    </div>
                    <div className="flex items-center gap-2 mt-1.5">
                      <span className="text-xl leading-none">{tr.tier.emoji}</span>
                      <span className="font-bold text-sm" style={{ color: tr.tier.color }}>{tr.tier.name}</span>
                      <span className="text-gray-400 font-mono text-[11px] lg:text-xs">{ranked?.rp ?? 0} RP</span>
                      {r.tierUp && <span className="text-[#36D7B7] text-[11px] lg:text-xs font-bold">▲ Promoted!</span>}
                      {r.tierDown && <span className="text-[#e08a3b] text-[11px] lg:text-xs font-bold">▼ Demoted</span>}
                    </div>
                    {r.streak >= 2 && <p className="text-[#f5d24a] text-[11px] lg:text-xs font-bold mt-1.5">🔥 {r.streak}-podium streak{r.bonus > 0 ? ` · +${r.bonus} bonus RP` : ""}</p>}
                    {r.weight > 1.05 && <p className="text-[#6cb6ff] text-[11px] lg:text-xs font-bold mt-1.5">⚡ Settling in · ×{r.weight.toFixed(1)} RP (early rounds count more)</p>}
                  </div>
                );
              })()}
            </div>

            {/* Online Friendly Challenge standings (live — updates as friends finish) */}
            {finalOnline && (() => {
              const holeCount = finalPars.length;
              // Players who completed every hole rank above anyone who left early,
              // and only a finisher can take the 🏆 — leaving mid-round with a
              // partial (low) total no longer "wins", and nobody has while a friend is still out there.
              const onHole = stillPlaying(lobbyPlayers, onlineScores, holeCount);
              const rows = Object.entries(onlineScores)
                .map(([id, s]) => ({ id, ...s, done: s.thru >= holeCount }))
                .sort((a, b) => (a.done === b.done ? a.total - b.total : a.done ? -1 : 1));
              const winnerId = Object.keys(onHole).length ? undefined : rows.find((r) => r.done)?.id;
              return (
                <div className="bg-[#1a1d23] border border-white/5 rounded-2xl overflow-hidden">
                  {rows.map((row, i) => (
                    <div key={row.id} className={`flex items-center gap-3 px-4 py-2.5 text-sm ${i ? "border-t border-white/5" : ""}`}>
                      <span className="text-gray-400 font-mono w-5">{i + 1}</span>
                      <span className="text-white font-semibold flex-1 truncate">{row.id === winnerId ? "🏆 " : ""}{row.name}{row.done ? "" : onHole[row.id] ? " · still playing" : " · left"}</span>
                      <span className="text-gray-500 font-mono text-xs">thru {row.thru}</span>
                      <span className="text-gray-400 font-mono">{overStr(row.total - finalPars.slice(0, row.thru).reduce((a, b) => a + b, 0))}</span>
                      <span className="text-white font-mono font-bold w-8 text-right">{row.total}</span>
                    </div>
                  ))}
                </div>
              );
            })()}

            {/* Scorecard — one row per nine. */}
            <div className="bg-[#1a1d23] border border-white/5 rounded-2xl p-3 space-y-3">
              {/* One continuous 1–18 card (front nine / back nine rows so it fits on a
                  phone) — no Out/In split totals, just the holes and one grand total. */}
              {(finalPars.length > 9
                ? [{ from: 0, to: 9 }, { from: 9, to: 18 }]
                : [{ from: 0, to: finalPars.length }]
              ).map(({ from, to }) => {
                const cells = finalPars.slice(from, to);
                return (
                  <div key={from}>
                    {/* Same look as the in-round card: hole # / line / par / boxed, color-coded score. */}
                    <div className="grid gap-x-1 gap-y-0.5 justify-center items-center" style={{ gridTemplateColumns: `repeat(${cells.length}, 24px)` }}>
                      {cells.map((_, i) => (
                        <span key={`n${from + i}`} className="text-center text-[10px] lg:text-xs font-semibold leading-none text-gray-300">{finalPracticeHole ?? from + i + 1}</span>
                      ))}
                      <div className="col-span-full border-t border-white/15" />
                      {cells.map((p, i) => (
                        <span key={`p${from + i}`} className="text-center text-[9px] leading-none text-gray-500">{p}</span>
                      ))}
                      {cells.map((p, i) => {
                        const s = scorecard[from + i];
                        const diff = s == null ? null : s - p;
                        const boxed = diff != null && diff !== 0;
                        const color = scoreColor(diff);
                        return (
                          <span key={`s${from + i}`} className={`w-6 h-6 flex items-center justify-center text-[11px] lg:text-xs font-mono font-bold leading-none border ${boxed ? "rounded-md" : ""}`} style={{ color, borderColor: boxed ? color : "transparent" }}>{s ?? "–"}</span>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              <div className="flex justify-between border-t border-white/5 pt-2 text-white font-bold text-sm">
                <span>Total</span>
                <span className="font-mono">{finalTotal} · par {finalParTotal}</span>
              </div>
            </div>

            </div>
            <div className="space-y-3">
            {/* Newly-unlocked achievements: one summary line that expands on tap,
                so a big first round doesn't push the scorecard off the screen. */}
            {newAchievements.length > 0 && (
              <details className="group bg-[#f5d24a]/10 border border-[#f5d24a]/30 rounded-2xl px-3">
                <summary className="min-h-11 flex items-center gap-2 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-[#f5d24a] font-bold text-sm">
                  <span className="flex-1">
                    🏅 {newAchievements.length} achievement{newAchievements.length > 1 ? "s" : ""} unlocked
                    <span className="text-[#f5d24a]/80 font-mono"> · +{newAchievements.reduce((s, a) => s + a.coins, 0)} <Coin /></span>
                  </span>
                  <span aria-hidden className="text-xs transition-transform group-open:rotate-180">▾</span>
                </summary>
                <div className="flex flex-col gap-1.5 pb-3">
                  {newAchievements.map((a) => (
                    <div key={a.id} className="flex items-center gap-2 text-sm">
                      <span className="text-lg">{a.emoji}</span>
                      <span className="flex-1 min-w-0"><span className="block text-white font-semibold">{a.name}</span><span className="block text-gray-400 text-xs">{a.desc}</span></span>
                      <span className="text-[#f5d24a] font-mono text-xs shrink-0 inline-flex items-center gap-1">+{a.coins} <Coin /></span>
                    </div>
                  ))}
                </div>
              </details>
            )}

            {/* Save + per-course leaderboard (the daily board resets each day);
                practice rounds skip all of it. */}
            {/* Real 2026 Pro Tour courses have no leaderboards in v1 (Henry's call). */}
            {finalPracticeHole == null && !finalOnline && finalIsProTour && !finalWeekly && (
              <p className="text-center text-gray-500 text-xs">This course has a leaderboard in the weeks it&apos;s the Weekly Tour Stop. Your best is saved on this device.</p>
            )}
            {finalPracticeHole == null && !finalOnline && (!finalIsProTour || finalWeekly) && (<>
            {saved ? (
              <p className="text-center text-[#36D7B7] text-sm font-semibold">Saved to the leaderboard as {postedAs ?? myBoardName} ✓</p>
            ) : postStatus === "skipped" ? (
              <p className="text-center text-gray-400 text-sm">
                Not posted (you chose Skip).{" "}
                <button type="button" onClick={() => reaskBoardName((c) => { setPostStatus(null); void saveScore(c); })} className="min-h-11 px-1 text-[#36D7B7] font-semibold hover:underline">Post my scores</button>
              </p>
            ) : postStatus === "asking" ? (
              <p className="text-center text-gray-400 text-sm">Choose a leaderboard name to post this round.</p>
            ) : postStatus === "queued" ? (
              <p role="status" className="text-center text-gray-400 text-sm">No connection. This score posts by itself once you&apos;re back online.</p>
            ) : saveErr ? (
              <button type="button" onClick={() => void saveScore()} disabled={saving}
                className="w-full bg-[#1a1d23] border border-white/15 hover:border-white/35 text-white text-sm font-semibold min-h-11 rounded-lg transition disabled:opacity-50">
                {saving ? "Saving…" : "Retry save"}
              </button>
            ) : (
              <p className="text-center text-gray-400 text-sm">{saving ? "Saving to the leaderboard…" : "Saving…"}</p>
            )}
            {saveErr && !saved && <p className="text-red-400 text-xs text-center">{saveErr}</p>}

            {finalMode === "ranked" ? (
              <div className="bg-[#1a1d23] border border-white/5 rounded-2xl overflow-hidden">
                <p className="text-white font-bold text-sm px-4 py-2.5 border-b border-white/5">🏁 Final standings · you vs the field</p>
                <ol>
                  {careerLiveStandings(finalRankedField ?? [], "You", scorecard, finalPars.length, finalParTotal).map((row, i, rows) => (
                    <li
                      key={`${row.name}-${row.rank}`}
                      className={`flex items-center gap-3 px-4 py-2 text-sm ${i !== 0 ? "border-t border-white/5" : ""} ${row.you ? "bg-[#36D7B7]/10" : ""}`}
                    >
                      <span className={`font-mono w-6 text-right ${row.total === rows[0].total ? "text-[#f5d24a]" : "text-gray-400"}`}>{livePlace(rows, row)}</span>
                      <span className={`flex-1 truncate ${row.you ? "text-[#36D7B7] font-bold" : "text-white"}`}>{row.total === rows[0].total ? "👑 " : ""}{row.name}</span>
                      <span className="text-gray-400 font-mono">{overStr(row.toPar)}</span>
                      <span className="text-white font-mono font-bold w-8 text-right">{row.total}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ) : (
            <div className="bg-[#1a1d23] border border-white/5 rounded-2xl overflow-hidden">
              <p className="text-white font-bold text-sm px-4 py-2.5 border-b border-white/5">
                🏆 {finalWeekly ? `Weekly Tour Stop · ${finalWeekly.name}` : finalIsDaily ? "Today's leaderboard" : finalMode === "tour" ? `${tourVenue(finalSeed)} leaderboard` : `${finalMode === "winthrop" ? "Winthrop Lake" : finalMode === "olympus" ? "Olympus" : "Glendoveer East"} leaderboard`}
                {finalWeekly && <span className="block text-gray-500 text-[11px] lg:text-xs font-normal mt-0.5">Top 10 · {clock == null ? "" : timeLeftLabel(finalWeekly.end, clock)}</span>}
              </p>
              {!Array.isArray(leaderboard) || leaderboard.length === 0 ? (
                <p className="text-gray-400 text-sm text-center py-6">{boardNote(leaderboard)}</p>
              ) : (
                <ol>
                  {leaderboard.slice(0, 10).map((row, i) => {
                    const mine = myBoardName != null && row.name === myBoardName;
                    return (
                      <li
                        key={`${row.name}-${row.created_at}`}
                        className={`flex items-center gap-3 px-4 py-2 text-sm ${i !== 0 ? "border-t border-white/5" : ""} ${mine ? "bg-[#36D7B7]/10" : ""}`}
                      >
                        <span className="text-gray-400 font-mono w-6 text-right">{i + 1}</span>
                        <span className={`flex-1 truncate ${mine ? (goldName ? "text-[#f5d24a] font-bold" : "text-[#36D7B7] font-bold") : "text-white"}`}>{row.name}</span>
                        <span className="text-gray-400 font-mono">{overStr(row.strokes - finalParTotal)}</span>
                        <span className="text-white font-mono font-bold w-8 text-right">{row.strokes}</span>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
            )}
            </>)}

            <div className="flex flex-wrap justify-center gap-2">
              {finalPracticeHole != null ? (
                <>
                  <button type="button" onClick={() => startPractice(finalMode, finalPracticeHole - 1, finalSeed, practiceWindRef.current)} className={btn}>↻ Retry hole</button>
                  <button type="button" onClick={() => startPractice(finalMode, finalPracticeHole % 18, finalSeed, practiceWindRef.current)} className={btn}>Hole {(finalPracticeHole % 18) + 1} ›</button>
                </>
              ) : finalTournament ? (
                tournament && !tournament.finished ? (
                  // More rounds to go — continue straight into the next one (the only
                  // way forward; leaving now would forfeit the event).
                  <button type="button" onClick={() => { const t = tournamentRef.current; if (t) playTournamentRound(t); }} className={btn}>
                    ▶ Play round {tournament.myTotals.length + 1} of {tournDef(tournament.id)?.rounds.length ?? tournament.myTotals.length + 1}
                  </button>
                ) : (
                  <button type="button" onClick={() => { audioRef.current?.stopMusic(); setScreen("title"); setTournamentOpen(true); }} className={btn}>
                    🏟 Standings
                  </button>
                )
              ) : finalOnline ? (
                <button type="button" onClick={() => { audioRef.current?.stopMusic(); setScreen("title"); }} className={btn}>
                  🎉 Back to lobby
                </button>
              ) : finalMode === "ranked" ? (
                // Ranked's only way onward is back to the ladder — no replay/home here.
                <button type="button" onClick={() => { audioRef.current?.stopMusic(); setScreen("title"); setRankedOpen(true); }} className={btn}>🏅 Back to Ranked</button>
              ) : (
                // The Daily replays freely from the menu (best of the day counts), so
                // Retry is the same one-tap restart of today's course.
                <button type="button" onClick={() => (finalMode === "tour" ? startGame("tour", finalSeed) : finalIsDaily ? startGame("daily") : startGame())} className={btn}>{finalIsDaily ? "↻ Retry Daily" : "↻ Play again"}</button>
              )}
              {lastReplay && (
                <div className="w-full flex justify-center gap-2">
                  <button type="button" onClick={() => startReplay(lastReplay, true)}
                    className="mt-1 bg-[#1a1d23] border border-white/15 hover:border-white/35 text-white font-bold px-4 min-h-11 rounded-lg transition text-sm">
                    ▶ Watch replay
                  </button>
                  <button type="button" onClick={() => void shareReplay()} disabled={replayBusy}
                    className="mt-1 bg-[#1a1d23] border border-white/15 hover:border-white/35 text-white font-bold px-4 min-h-11 rounded-lg transition text-sm disabled:opacity-50">
                    {replayBusy ? "Saving…" : "🔗 Share replay"}
                  </button>
                </div>
              )}
              {shareMsg && <p className="text-[#36D7B7] text-[11px] lg:text-xs text-center -mt-0.5 break-all select-all">{shareMsg}</p>}
              {finalMode !== "ranked" && (
                <button
                  type="button"
                  onClick={() => {
                    audioRef.current?.stopMusic(); if (finalOnline) leaveLobby();
                    const t = finalTournament && tournament && !tournament.finished ? tournament : null;
                    if (t) setUndo({ text: `Left ${tournDef(t.id)?.name ?? "the tournament"}`, on: "title", run: () => { saveTournament(t); setScreen("gameComplete"); } });
                    setScreen("title");
                  }}
                  className="mt-1 bg-[#1a1d23] border border-white/15 hover:border-white/35 text-white font-bold px-6 py-3 rounded-lg transition"
                >
                  {finalTournament && tournament && !tournament.finished ? "🏠 Quit tournament" : "🏠 Home"}
                </button>
              )}
              {finalTournament && tournament && !tournament.finished && (
                <p className="w-full text-center text-gray-400 text-[11px] lg:text-xs">Tournaments are played in one sitting: leaving now gives up your rounds so far.</p>
              )}
            </div>
            </div>
          </div>
          {/* Between tournament rounds, leaving gives up the event. */}
          <GamesLink onClick={finalTournament && tournament && !tournament.finished ? askLeave : undefined} />
        </div>
      )}
    </div>
  );
}
