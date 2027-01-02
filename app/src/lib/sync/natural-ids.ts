import { v5 as uuidv5 } from "uuid";
import { getQueueAccountId } from "@/lib/supabase";
import { getOrCreateDeviceId } from "./device-id";

/** Stable namespace so every device computes the same journal/daily-entry IDs. */
export const UPWARDS_SYNC_NAMESPACE = "7e1b4c3a-9f20-4d8e-8c11-a1b2c3d4e5f6";

export function syncUserKey(
  userId?: string | null,
  deviceId?: string | null
): string {
  if (userId && userId.length > 0) return userId;
  const device =
    deviceId && deviceId.length > 0 ? deviceId : getOrCreateDeviceId();
  return `guest:${device}`;
}

export function currentSyncUserKey(): string {
  // Use the same persisted account identity as the operation queue during
  // session restoration, instead of minting a guest ID for a signed-in account.
  return syncUserKey(getQueueAccountId());
}

export function naturalJournalId(userKey: string, date: string): string {
  return uuidv5(`journal:${userKey}:${date}`, UPWARDS_SYNC_NAMESPACE);
}

export function naturalDailyEntryId(userKey: string, date: string): string {
  return uuidv5(`daily:${userKey}:${date}`, UPWARDS_SYNC_NAMESPACE);
}

/** One answer row per account and day, so the same day on two devices collides. */
export function naturalQuestionAnswerId(userKey: string, date: string): string {
  return uuidv5(`question:${userKey}:${date}`, UPWARDS_SYNC_NAMESPACE);
}

export function naturalGoalMetadataId(
  userKey: string,
  kind: "focus" | "welcome",
  period: string
): string {
  return uuidv5(`goal:${userKey}:${kind}:${period}`, UPWARDS_SYNC_NAMESPACE);
}

export function naturalQuestionAnswerIdForDate(date: string): string {
  return naturalQuestionAnswerId(currentSyncUserKey(), date);
}

export function naturalJournalIdForDate(date: string): string {
  return naturalJournalId(currentSyncUserKey(), date);
}

export function naturalDailyEntryIdForDate(date: string): string {
  return naturalDailyEntryId(currentSyncUserKey(), date);
}
