// Cloud copy of a signed-in player's progress (the `arcade_progress` table, one
// row per user). Kept out of the component so the "never overwrite a row we
// haven't read" rule is unit-tested.
import type { SupabaseClient } from "@supabase/supabase-js";
import { applyProgress, mergeProgress, readLocalProgress, type Progress } from "./progress";

// Push this device's progress to the signed-in user's row. The first push for a
// user (`merged` doesn't hold their id yet) reads and merges the row first: a new
// phone starts nearly empty, so pushing before a good read would replace the
// player's saved progress with a blank one. Resolves true only once the row is saved.
export async function syncProgress(supa: SupabaseClient, merged: { current: string | null }, onMerged: () => void): Promise<boolean> {
  try {
    const { data: { user } } = await supa.auth.getUser();
    if (!user) return false;
    if (merged.current !== user.id) {
      // supabase-js reports a failed read in `error` (it doesn't throw).
      const { data, error } = await supa.from("arcade_progress").select("data").eq("user_id", user.id).maybeSingle();
      if (error) return false;
      const cloud = data?.data as Progress | null | undefined;
      if (cloud) { applyProgress(mergeProgress(readLocalProgress(), cloud)); onMerged(); }
      merged.current = user.id;
    }
    const { error } = await supa.from("arcade_progress").upsert(
      { user_id: user.id, data: readLocalProgress(), updated_at: new Date().toISOString() },
      { onConflict: "user_id" },
    );
    return !error;
  } catch {
    return false; // offline
  }
}

// Log out, but only once this device's progress is safely in the cloud row; true if
// signed out (the caller then wipes the device). Merges the row again first: another
// device may have saved since this one last read it, and this copy is about to go.
// A failed save keeps the player signed in: signing out anyway would leave this
// account's progress here for the next account to merge into its own.
export async function saveAndSignOut(supa: SupabaseClient, merged: { current: string | null }, onMerged: () => void): Promise<boolean> {
  merged.current = null;
  if (!(await syncProgress(supa, merged, onMerged))) return false;
  const { error } = await supa.auth.signOut();
  return !error;
}
