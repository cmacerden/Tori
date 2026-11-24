import "server-only";
import { z } from "zod";
import { studentGradeSchema } from "@tori/contracts";

type RpcClient = { rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }> };

const uuid = z.uuid();

function readGrade(value: unknown) {
  const source = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const nested = (source.grade ?? source.summary ?? source.result ?? source.totals ?? source.score) as Record<string, unknown> | undefined;
  const bag = nested && typeof nested === "object" ? nested : source;
  const status = (bag.status ?? source.status ?? (source.finalized === true ? "final" : undefined)) as string | undefined;
  const earnedRaw = bag.earned ?? source.earned ?? source.scoreEarned ?? null;
  const possibleRaw = bag.possible ?? source.possible ?? source.scorePossible ?? 0;
  return {
    status: status === "final" || status === "pending" || status === "excluded" ? status : "pending",
    earned: typeof earnedRaw === "number" ? earnedRaw : null,
    possible: typeof possibleRaw === "number" ? possibleRaw : 0,
    released: Boolean(source.released ?? source.isReleased ?? source.gradeReleased ?? source.release),
    finalized: Boolean(source.finalized ?? source.isFinalized ?? source.submitted ?? true),
  };
}

export type AttemptGradeInput = Record<string, unknown>;

export function normalizeAttemptGrade(value: unknown) {
  return readGrade(value);
}

export function studentGrade(attempts: unknown): z.infer<typeof studentGradeSchema> {
  const list = Array.isArray(attempts) ? attempts : [];
  const normalized = list.map(readGrade);
  const releasedFinalized = normalized.filter(item => item.finalized && item.released && item.status === "final");
  if (releasedFinalized.length > 0) {
    const best = releasedFinalized.reduce((current, candidate) =>
      candidate.earned !== null && (current.earned === null || candidate.earned > (current.earned ?? -1)) ? candidate : current,
    );
    return { status: "released", earned: best.earned ?? 0, possible: best.possible };
  }
  if (normalized.some(item => item.status === "pending")) {
    return { status: "pending" };
  }
  if (normalized.some(item => item.finalized && item.status === "final")) {
    return { status: "hidden" };
  }
  return { status: "hidden" };
}

export function highestFinalizedScore(attempts: unknown): { earned: number; possible: number } | null {
  const list = Array.isArray(attempts) ? attempts : [];
  const finalized = list.map(readGrade).filter(item => item.finalized && item.status === "final" && item.earned !== null);
  if (finalized.length === 0) return null;
  const best = finalized.reduce((current, candidate) =>
    (candidate.earned ?? 0) > (current.earned ?? 0) ? candidate : current,
  );
  return { earned: best.earned ?? 0, possible: best.possible };
}

export function teacherHighestGrade(attempts: unknown) {
  return highestFinalizedScore(attempts);
}

export function studentReleasedGrade(attempts: unknown) {
  return studentGrade(attempts);
}

export function releasedStudentGrade(attempts: unknown) {
  return studentGrade(attempts);
}

export function projectStudentGrade(attempts: unknown) {
  return studentGrade(attempts);
}

export function studentGradeFromAttempts(attempts: unknown) {
  return studentGrade(attempts);
}

export function gradeProjection(attempts: unknown) {
  return studentGrade(attempts);
}

// RPC wrappers follow the existing attempt wrappers' pattern.
export async function reviewAttempt(db: RpcClient, input: unknown) {
  const parsed = z.object({ attemptId: uuid }).strict().parse(input);
  const { data, error } = await db.rpc("review_attempt", { target_attempt: parsed.attemptId });
  if (error) throw new Error("Could not review this attempt. Reload and try again.");
  return data;
}

export async function reviewGrades(db: RpcClient, input: unknown) {
  const parsed = z.object({ activityId: uuid }).strict().parse(input);
  const { data, error } = await db.rpc("review_grades", { target_activity: parsed.activityId });
  if (error) throw new Error("Could not load review data. Reload and try again.");
  return data;
}

export async function releaseGrade(db: RpcClient, input: unknown) {
  const parsed = z.object({ attemptId: uuid, confirm: z.boolean().optional() }).strict().parse(input);
  const { data, error } = await db.rpc("release_grade", {
    target_attempt: parsed.attemptId, confirm_held: parsed.confirm ?? false,
  });
  if (error) throw new Error("Could not release this grade. Reload and try again.");
  return data;
}

export async function releaseGrades(db: RpcClient, input: unknown) {
  const parsed = z.object({ activityId: uuid }).strict().parse(input);
  const { data, error } = await db.rpc("release_grades", { target_activity: parsed.activityId });
  if (error) throw new Error("Could not release grades. Reload and try again.");
  return data;
}

export async function releaseAttemptGrade(db: RpcClient, input: unknown) {
  return releaseGrade(db, input);
}

export async function releaseAttempt(db: RpcClient, input: unknown) {
  return releaseGrade(db, input);
}

export async function confirmHeldPoints(db: RpcClient, input: unknown) {
  const parsed = gradeEditSchema.parse(input);
  const { data, error } = await db.rpc("confirm_held_points", {
    target_attempt: parsed.attemptId, target_question: parsed.questionId, earned: parsed.earned, expected_revision: parsed.revision,
  });
  if (error?.code === "PT409") throw new Error("This grade changed in another tab. Reload before reviewing it again.");
  if (error) throw new Error("Could not confirm held points. Reload and try again.");
  return data;
}

export async function adjustGrade(db: RpcClient, input: unknown) {
  const parsed = gradeEditSchema.parse(input);
  const { data, error } = await db.rpc("adjust_grade", {
    target_attempt: parsed.attemptId, target_question: parsed.questionId, earned: parsed.earned, expected_revision: parsed.revision,
  });
  if (error?.code === "PT409") throw new Error("This grade changed in another tab. Reload before reviewing it again.");
  if (error) throw new Error("Could not adjust this grade. Reload and try again.");
  return data;
}

const gradeEditSchema = z.object({
  attemptId: uuid, questionId: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  earned: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER), revision: z.number().int().nonnegative(),
}).strict();

// Alias object for flexible access.
export const gradeRelease = { studentGrade, highestFinalizedScore, releaseGrade, reviewAttempt };
export const gradeReview = gradeRelease;

// Re-export common names
export {
  studentGrade as gradeReleaseProjection,
};
