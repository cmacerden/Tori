import { z } from "zod";
import { publicQuestionSchema } from "./questions";

const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const time = z.iso.datetime({ offset: true });
export const answersSchema = z.record(id, z.union([
  z.string().max(100000), z.boolean(), z.record(id, z.string().max(100000)), z.null(),
])).refine(value => Object.keys(value).length <= 500, "Too many answers")
  .refine(value => new TextEncoder().encode(JSON.stringify(value)).byteLength <= 512 * 1024, "Answer set exceeds the 512 KiB transport budget");
export const publishedQuizSchema = z.object({
  title: z.string().min(1).max(200),
  theme: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  targetItemCount: z.number().int().min(1).max(500),
  actualItemCount: z.number().int().min(1).max(500),
  durationMinutes: z.number().int().min(1).max(1440).nullable(),
  attemptLimit: z.number().int().min(1).max(100),
  sections: z.array(z.object({
    id: z.string(), heading: z.string(),
    items: z.array(z.object({
      question: publicQuestionSchema, points: z.number().int().nonnegative(),
    }).strict()),
  }).strict()),
}).strict();
export const attemptStateSchema = z.enum(["in_progress", "submitted", "timed_out", "student_stopped", "teacher_ended"]);
export const playerAttemptSchema = z.object({
  attemptId: z.uuid(), classId: z.uuid(), activityId: z.uuid(), studentId: z.uuid(),
  monitoringSessionId: z.uuid(), attemptNumber: z.number().int().positive(),
  state: attemptStateSchema, startedAt: time, deadlineAt: time.nullable(),
  endedAt: time.nullable(), serverNow: time, lastContactAt: time.nullable(),
  revision: z.number().int().nonnegative(), answers: answersSchema, snapshot: publishedQuizSchema,
}).strict();
export const saveAnswersInputSchema = z.object({
  attemptId: z.uuid(), expectedRevision: z.number().int().nonnegative(), answers: answersSchema,
}).strict();
export const saveAnswersResultSchema = z.object({
  revision: z.number().int().nonnegative(), savedAt: time, late: z.boolean(),
}).strict();
export const playerActivitySchema = z.object({
  classId: z.uuid(), activityId: z.uuid(), title: z.string(),
  state: z.enum(["published", "closed"]),
  durationMinutes: z.number().int().positive().nullable(),
  actualItemCount: z.number().int().positive(), attemptLimit: z.number().int().positive(),
  attemptsUsed: z.number().int().nonnegative(),
  activeAttemptId: z.uuid().nullable(), latestAttemptId: z.uuid().nullable(),
}).strict();
export type PlayerAttempt = z.infer<typeof playerAttemptSchema>;
export type PlayerActivity = z.infer<typeof playerActivitySchema>;
export type Answers = z.infer<typeof answersSchema>;
