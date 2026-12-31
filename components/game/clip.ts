// Films one replayed hole as a silent 720×1280 video (the Reels / Stories shape): the
// board at exactly 2x, so its pixels stay square, under a caption. All on the device.

import { MUTED, TEAL, BG, FONT, download, ellipsize, fit } from "./shareCard";

const VW = 720, VH = 1280, TOP = 200;
// H.264 first: Instagram and iPhones don't take WebM, and a bare "video/mp4" is VP9 in Chrome.
const TYPES = ["video/mp4;codecs=avc1.4D401F", "video/mp4;codecs=avc1.42E01F", "video/mp4", "video/webm"];
const clipType = () => TYPES.find((t) => MediaRecorder.isTypeSupported(t));

export const canFilm = () => typeof MediaRecorder !== "undefined" && "captureStream" in HTMLCanvasElement.prototype && !!clipType();

export type Caption = { title: string; color: string; hole: string; who: string };
/** `paint` copies the board once per frame; `stop(false)` throws the clip away, also just after a `stop(true)`. */
export type Film = { paint: () => void; stop: (keep: boolean) => void };

/** Null when this browser can't record; `onDone` gets null when nothing usable came out. */
export function filmBoard(board: HTMLCanvasElement, cap: Caption, name: string, onDone: (clip: File | null) => void): Film | null {
  const cv = document.createElement("canvas");
  cv.width = VW;
  cv.height = VH;
  const c = cv.getContext("2d");
  if (!c) return null;
  c.fillStyle = BG;
  c.fillRect(0, 0, VW, VH);
  c.textAlign = "center";
  c.fillStyle = cap.color;
  fit(c, cap.title, "800", 64, 36, VW - 80);
  c.fillText(cap.title, VW / 2, 92);
  c.font = `bold 28px ${FONT}`;
  c.fillStyle = "#fff";
  c.fillText(cap.hole, VW / 2, 136);
  c.font = `24px ${FONT}`;
  c.fillStyle = MUTED;
  c.fillText(ellipsize(c, cap.who, VW - 80), VW / 2, 174);
  const bw = board.width * 2, bh = board.height * 2, x = (VW - bw) / 2;
  c.font = `800 34px ${FONT}`;
  c.fillStyle = TEAL;
  c.fillText("Disc Golf Arcade", VW / 2, TOP + bh + 74);
  c.font = `24px ${FONT}`;
  c.fillStyle = MUTED;
  c.fillText("Play free: discgolfarcade.com", VW / 2, TOP + bh + 114);
  c.imageSmoothingEnabled = false;
  const paint = () => c.drawImage(board, x, TOP, bw, bh);
  paint();

  let rec: MediaRecorder;
  try {
    rec = new MediaRecorder(cv.captureStream(30), { mimeType: clipType(), videoBitsPerSecond: 5_000_000 });
    rec.start();
  } catch { return null; }
  const chunks: Blob[] = [];
  let discarded = false;
  // A hidden tab stops the replay, so the film waits with it.
  const onHide = () => { if (rec.state !== "inactive") { if (document.hidden) rec.pause(); else rec.resume(); } };
  document.addEventListener("visibilitychange", onHide);
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  rec.onstop = () => { // also after a recorder error, which ends it by itself
    document.removeEventListener("visibilitychange", onHide);
    rec.stream.getTracks().forEach((t) => t.stop());
    if (discarded) return;
    const type = rec.mimeType.split(";")[0];
    onDone(chunks.length ? new File(chunks, `${name}.${type === "video/mp4" ? "mp4" : "webm"}`, { type }) : null);
  };
  return {
    paint: () => { if (rec.state === "recording") paint(); },
    stop: (keep) => { discarded ||= !keep; if (rec.state !== "inactive") rec.stop(); },
  };
}

/** The share sheet (Save Video, Instagram…), else a download. Returns a status, or null when the sheet handled it. */
export async function shareClip(clip: File): Promise<string | null> {
  if (navigator.canShare?.({ files: [clip] })) {
    try { await navigator.share({ files: [clip] }); return null; }
    catch (e) { if ((e as Error).name === "AbortError") return null; }
  }
  download(clip, clip.name);
  return "Video downloaded";
}
