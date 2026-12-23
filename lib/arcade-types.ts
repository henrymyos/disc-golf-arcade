export type ArcadeScore = { name: string; strokes: number; created_at: string };

// What a board read returns. "failed", not [], when the database can't be read: [] shows as "No scores yet".
export type BoardResult = ArcadeScore[] | "failed";
