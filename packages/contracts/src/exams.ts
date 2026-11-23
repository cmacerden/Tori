import { z } from "zod";
import { publicQuestionSchema } from "./questions";
const points = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
export const quizSnapshotSchema = z.object({
  title: z.string().trim().min(1).max(200),
  questions: z.array(publicQuestionSchema).min(1).max(500).refine(questions => new Set(questions.map(question => question.id)).size === questions.length, "Duplicate question IDs"),
}).strict();
// These are safe transport shapes, not permission or release decisions.
// The server must authorize the caller and choose the appropriate projection.
export const studentGradeSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("hidden") }).strict(),
  z.object({ status: z.literal("pending") }).strict(),
  z.object({ status: z.literal("released"), earned: points, possible: points }).strict().refine(value => value.earned <= value.possible),
]);
export const studentAttemptSchema = z.object({
  id: z.uuid(),
  completion: z.enum(["in_progress", "submitted", "timed_out", "student_stopped_incomplete", "teacher_ended_incomplete"]),
  monitoring: z.enum(["active", "ended"]),
  startedAt: z.iso.datetime(),
  deadlineAt: z.iso.datetime().nullable(),
}).strict();
export type QuizSnapshot = z.infer<typeof quizSnapshotSchema>;
export type StudentGrade = z.infer<typeof studentGradeSchema>;
export type StudentAttempt = z.infer<typeof studentAttemptSchema>;
