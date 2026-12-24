// Cosmetics beyond flight trails: disc skins, basket skins, aim-line styles and
// ground/course themes. Each is a free default plus coin-bought extras, stored
// in the shared `owned` set under a per-category prefix, with the chosen one
// saved on the player profile. The styling fields are read by the game canvas.

export type DiscKind = "solid" | "glow" | "chrome" | "galaxy";
export type DiscSkin = { key: string; name: string; desc: string; price: number; body: string; kind: DiscKind; edge?: string; earned?: string }; // earned: never sold, how to get it

export type BasketSkin = { key: string; name: string; desc: string; price: number; pole: string; base: string; band: string; chains: string };

export type AimStyle = { key: string; name: string; desc: string; price: number; color: string; dash?: [number, number]; glow?: boolean };

export type GroundTheme = { key: string; name: string; desc: string; price: number; rough: string; roughBand: string; fairway: string; stripe: string };

// ── Disc skins (the flying disc's body). The disc's tier color still shows as a
// center pip so you can tell which disc is in hand. ──
export const DISC_SKINS: DiscSkin[] = [
  { key: "white", name: "Classic", desc: "Clean white disc", price: 0, body: "#ffffff", kind: "solid" },
  { key: "gold", name: "Gold", desc: "Warm gold body", price: 1400, body: "#f5d24a", kind: "solid" },
  { key: "sky", name: "Sky", desc: "Bright blue body", price: 1400, body: "#7cc5f0", kind: "solid" },
  { key: "coral", name: "Coral", desc: "Sunset orange body", price: 1400, body: "#f08a6b", kind: "solid" },
  { key: "mint", name: "Mint", desc: "Cool mint body", price: 1750, body: "#7fe6c8", kind: "solid" },
  { key: "shadow", name: "Shadow", desc: "Stealthy dark body", price: 3500, body: "#3a3f4a", kind: "solid" },
  { key: "neon", name: "Neon", desc: "Glowing electric disc", price: 5000, body: "#36ffe0", kind: "glow" },
  { key: "ember", name: "Ember", desc: "Glowing molten disc", price: 5000, body: "#ff7a3b", kind: "glow" },
  { key: "chrome", name: "Chrome", desc: "Shiny metallic finish", price: 5500, body: "#d7dde6", kind: "chrome" },
  { key: "galaxy", name: "Galaxy", desc: "Deep-space swirl", price: 7000, body: "#6a4bd6", kind: "galaxy" },
  { key: "season26", name: "Season '26", desc: "Tour Passport: 14 stamps", price: 0, body: "#36D7B7", kind: "chrome", earned: "14 Passport stamps" },
];

// Disc Mastery's Gold reward: a metallic gold plastic, worn only by that disc and
// never sold (not in DISC_SKINS).
export const GOLD_FINISH: DiscSkin = { key: "mastery-gold", name: "Gold finish", desc: "Earned at Gold mastery", price: 0, body: "#f5c534", kind: "chrome", edge: "#9a6f12" };

// ── Basket skins (the target's metalwork). ──
export const BASKET_SKINS: BasketSkin[] = [
  { key: "steel", name: "Steel", desc: "Classic chrome basket", price: 0, pole: "#9aa0a8", base: "#7a808a", band: "#c2c8d0", chains: "#aeb4bd" },
  { key: "gold", name: "Gold", desc: "Gleaming gold basket", price: 2000, pole: "#caa53a", base: "#a9871f", band: "#f0d873", chains: "#dcc05a" },
  { key: "crimson", name: "Crimson", desc: "Bold red basket", price: 2000, pole: "#c14b4b", base: "#9a3434", band: "#f08a8a", chains: "#d76a6a" },
  { key: "emerald", name: "Emerald", desc: "Lush green basket", price: 2500, pole: "#3ca06a", base: "#2a7d50", band: "#74d6a0", chains: "#5ac088" },
  { key: "onyx", name: "Onyx", desc: "Matte black basket", price: 2800, pole: "#3a3f48", base: "#272b32", band: "#5a616c", chains: "#474d56" },
  { key: "neon", name: "Neon", desc: "Glowing cyber basket", price: 5000, pole: "#2bd6c4", base: "#1f9e90", band: "#7cffff", chains: "#36ffe0" },
];

// ── Aim-line styles (the predicted-flight line shown while you pull back). ──
export const AIM_STYLES: AimStyle[] = [
  { key: "white", name: "Classic", desc: "Clean white line", price: 0, color: "#ffffff" },
  { key: "teal", name: "Teal", desc: "Mint aim line", price: 1000, color: "#36D7B7" },
  { key: "gold", name: "Gold", desc: "Gold aim line", price: 1000, color: "#f5d24a" },
  { key: "crimson", name: "Crimson", desc: "Red aim line", price: 1000, color: "#e23b3b" },
  { key: "violet", name: "Violet", desc: "Purple aim line", price: 1400, color: "#c07ce0" },
  { key: "dashed", name: "Dashed", desc: "Dotted white line", price: 2000, color: "#ffffff", dash: [4, 4] },
  { key: "neon", name: "Neon", desc: "Glowing aim line", price: 3500, color: "#36ffe0", glow: true },
];

// ── Ground / course themes (grass + fairway tint). Hazard-rough holes keep
// their warning colors; only the normal grass is re-tinted. ──
export const GROUND_THEMES: GroundTheme[] = [
  { key: "classic", name: "Classic", desc: "Lush green course", price: 0, rough: "#2f5a26", roughBand: "#2b5323", fairway: "#4d9a39", stripe: "#56a541" },
  { key: "desert", name: "Desert", desc: "Sun-baked sand course", price: 2500, rough: "#645a45", roughBand: "#58503c", fairway: "#988963", stripe: "#a79770" },
  { key: "autumn", name: "Autumn", desc: "Golden fall foliage", price: 2800, rough: "#534931", roughBand: "#4a402a", fairway: "#95814f", stripe: "#a58f59" },
  { key: "sakura", name: "Sakura", desc: "Soft cherry-blossom tint", price: 3500, rough: "#53444d", roughBand: "#493c44", fairway: "#926e82", stripe: "#a37e92" },
  { key: "snow", name: "Snow", desc: "Frosted winter course", price: 3500, rough: "#788187", roughBand: "#6c757c", fairway: "#a7adb2", stripe: "#b4babd" },
  { key: "night", name: "Night", desc: "Moonlit night round", price: 4200, rough: "#2c3443", roughBand: "#27303c", fairway: "#465868", stripe: "#516276" },
];

// ── Hole-out celebrations (the particle burst when you sink it). Each is a set
// of spawnBurst parameters; `bursts` > 1 fires several pops around the basket. ──
export type Celebration = {
  key: string; name: string; desc: string; price: number;
  colors: string[]; count: number; speed: number; grav: number; life: number; bursts?: number;
};
export const CELEBRATIONS: Celebration[] = [
  { key: "classic", name: "Classic", desc: "The standard confetti pop", price: 0, colors: ["#36D7B7", "#f5d24a", "#ffffff", "#4B3DFF"], count: 42, speed: 2.3, grav: 0.05, life: 40 },
  { key: "bubbles", name: "Bubbles", desc: "Floaty blue bubbles", price: 2500, colors: ["#bdecff", "#5fb0e8", "#ffffff"], count: 40, speed: 1.6, grav: -0.01, life: 60 },
  { key: "confetti", name: "Party", desc: "A big rainbow confetti shower", price: 3000, colors: ["#e23b3b", "#f5a623", "#f5d24a", "#36D7B7", "#5fb0e8", "#b85cd6"], count: 64, speed: 2.1, grav: 0.03, life: 66 },
  { key: "snowfall", name: "Snowfall", desc: "Flakes drifting down over the basket", price: 3000, colors: ["#ffffff", "#e3f2ff", "#b8dcf5"], count: 44, speed: 1.4, grav: 0.012, life: 80 },
  { key: "stars", name: "Stars", desc: "A golden starburst", price: 3500, colors: ["#fff7cf", "#f5d24a", "#ffe9a0"], count: 40, speed: 2.3, grav: 0.02, life: 52 },
  { key: "inferno", name: "Inferno", desc: "Erupting flames", price: 4200, colors: ["#e23b3b", "#e0923b", "#f5d24a"], count: 52, speed: 2.6, grav: -0.005, life: 46, bursts: 2 },
  { key: "fireworks", name: "Fireworks", desc: "Multiple booming pops", price: 5500, colors: ["#ff4d4d", "#f5d24a", "#36D7B7", "#5fb0e8", "#ffffff"], count: 24, speed: 2.9, grav: 0.04, life: 40, bursts: 4 },
  { key: "rainbow", name: "Rainbow", desc: "A full-spectrum explosion", price: 7000, colors: ["#ff4d4d", "#f5a623", "#f5d24a", "#36D7B7", "#5fb0e8", "#b85cd6", "#ffffff"], count: 60, speed: 2.7, grav: 0.03, life: 56, bursts: 2 },
];

export const DEFAULT_DISC_SKIN = "white";
export const DEFAULT_BASKET_SKIN = "steel";
export const DEFAULT_AIM_STYLE = "white";
export const DEFAULT_GROUND_THEME = "classic";
export const DEFAULT_CELEBRATION = "classic";

// Per-category owned-set prefixes.
export const COSMETIC_PREFIX = {
  discSkin: "discskin",
  basket: "basket",
  aim: "aim",
  ground: "ground",
  celebration: "celebration",
} as const;

export function cosmeticOwnKey(prefix: string, key: string): string {
  return `${prefix}:${key}`;
}
export function cosmeticUnlocked(prefix: string, item: { key: string; price: number; earned?: string }, owned: string[]): boolean {
  return (item.price === 0 && !item.earned) || owned.includes(cosmeticOwnKey(prefix, item.key));
}
export function cosmeticByKey<T extends { key: string }>(list: T[], key: string | undefined | null): T | undefined {
  return list.find((i) => i.key === key);
}
