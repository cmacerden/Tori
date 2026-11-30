"use server";
import { z } from "zod";
import { requireActor } from "../auth/actor";
import { studentPlayerEnabled } from "./player-gate";
import { startAttempt } from "./start";
import { saveAnswers } from "./save";
import { finalizeAttempt } from "./finalize";
import { readPlayerAttempt } from "./read";
import type { PlayerAttempt } from "@tori/contracts";

type Reply<T> = { data: T; error?: never; conflict?: never } | { data?: never; error: string; conflict?: boolean };
const disabled = "Student exam entry is not enabled yet.";
// Keep auth failures in action replies: Login navigation clears local drafts.

export async function beginPlayerAttempt(input: {
  classId: string; activityId: string; readinessId: string;
}): Promise<Reply<PlayerAttempt>> {
  if (!studentPlayerEnabled) return { error: disabled };
  try {
    const { db } = await requireActor("student");
    const started = await startAttempt(db, input);
    return { data: await readPlayerAttempt(db, started.attemptId) };
  } catch {
    return { error: "Could not start or resume. Check extension readiness and try again; an existing attempt will be resumed." };
  }
}

export async function refreshPlayerAttempt(attemptId: string): Promise<Reply<PlayerAttempt>> {
  if (!studentPlayerEnabled) return { error: disabled };
  try {
    const { db } = await requireActor("student");
    return { data: await readPlayerAttempt(db, attemptId) };
  }
  catch { return { error: "Could not refresh the attempt. Your local draft is unchanged." }; }
}

export async function savePlayerAnswers(input: unknown): Promise<Reply<Awaited<ReturnType<typeof saveAnswers>>>> {
  if (!studentPlayerEnabled) return { error: disabled };
  try {
    const { db } = await requireActor("student");
    return { data: await saveAnswers(db, input) };
  }
  catch (error) {
    const conflict = error instanceof Error && z.object({ code: z.literal("PT409") }).safeParse(error.cause).success;
    return { error: conflict ? "Answers changed in another tab. Your local draft is kept; review the server copy before replacing it." :
      "Save not confirmed. Your draft is kept on this device; retry when connected.", conflict };
  }
}

export async function endPlayerAttempt(input: {
  attemptId: string; intent: "submit" | "student_stop";
}): Promise<Reply<PlayerAttempt>> {
  if (!studentPlayerEnabled) return { error: disabled };
  try {
    const { db } = await requireActor("student");
    const ended = await finalizeAttempt(db, input);
    return { data: await readPlayerAttempt(db, ended.attemptId) };
  } catch {
    return { error: "Submission not confirmed. Keep this page open and retry; submitting again is safe." };
  }
}
