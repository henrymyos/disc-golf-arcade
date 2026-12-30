import type { Metadata } from "next";
import { parseChallenge } from "@/lib/discgolf/challenge";
import { DiscGolfGame } from "@/components/disc-golf-game";
import { loadReplay } from "@/actions/replays";
import { isReplayId } from "@/lib/discgolf/replay";
import { SHOTS, landed, parseShotDare } from "@/lib/discgolf/shots";
import { replayCard } from "@/lib/discgolf/replayCard";

// When opened via a challenge link (?ch=…), give it a rich preview so the
// shared link unfurls as "<friend> challenged you" with a generated OG image.
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ ch?: string | string[]; rp?: string | string[]; shot?: string | string[] }> }): Promise<Metadata> {
  const sp = await searchParams;
  // A shared replay (?rp=<id>) unfurls with its own headline, score and hole map.
  const rp = typeof sp.rp === "string" ? sp.rp : undefined;
  if (isReplayId(rp)) {
    const r = await loadReplay(rp).catch(() => null);
    if (r) {
      const { title, description } = replayCard(r);
      const image = `/og?rp=${rp}`;
      return {
        title,
        description,
        openGraph: { title, description, type: "website", siteName: "Disc Golf Arcade", images: [{ url: image, width: 1200, height: 630, alt: title }] },
        twitter: { card: "summary_large_image", title, description, images: [image] },
      };
    }
  }
  // A One Shot dare (?shot=…) unfurls with the shot and the distance to beat.
  const dare = typeof sp.shot === "string" ? parseShotDare(sp.shot) : null;
  if (dare) {
    const title = `${dare.name} dares you: ${landed(dare.ft)}`;
    const description = `One throw on ${SHOTS[dare.index].name}. ${dare.ft ? "Can you get closer?" : "Can you match it?"}`;
    const image = `/og?shot=${encodeURIComponent(sp.shot as string)}`;
    return {
      title,
      description,
      openGraph: { title, description, type: "website", siteName: "Disc Golf Arcade", images: [{ url: image, width: 1200, height: 630, alt: title }] },
      twitter: { card: "summary_large_image", title, description, images: [image] },
    };
  }
  const raw = typeof sp.ch === "string" ? sp.ch : Array.isArray(sp.ch) ? sp.ch[0] : undefined;
  const c = parseChallenge(raw);
  if (!c) return {};
  const title = `${c.name} challenged you on Disc Golf Arcade`;
  const description = `${c.name} shot ${c.score} (${c.overStr}) on ${c.courseLabel}${c.stop ? ` (2026 Pro Tour ${c.stop})` : ""}. Tee off and beat it!`;
  const image = `/og?ch=${encodeURIComponent(raw!)}`;
  return {
    title,
    description,
    openGraph: { title, description, type: "website", images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default function Home() {
  // contents: a landmark for screen readers without changing the body's flex layout.
  return <main className="contents"><DiscGolfGame /></main>;
}
