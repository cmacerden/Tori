import "server-only";

import { publicQuestionSchema, type PublicQuestion } from "@tori/contracts";
import { z } from "zod";
import { gradePublishedQuestion, parseQuestionKey, type QuestionKey } from "../grading/grade";

const idSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const itemSchema = z.object({ question: z.unknown(), key: z.unknown() }).strict();
const sectionSchema = z.object({
  id: idSchema,
  heading: z.string().trim().min(1).max(200),
  items: z.array(itemSchema).min(1).max(500),
}).strict();
const draftSchema = z.object({
  title: z.string().trim().min(1).max(200),
  theme: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  targetItemCount: z.number().int().min(1).max(500),
  durationMinutes: z.number().int().min(1).max(1440).nullable(),
  attemptLimit: z.number().int().min(1).max(100),
  sections: z.array(sectionSchema).min(1).max(50),
}).strict();

type PublishedItem = { question: PublicQuestion; points: number };

export function buildPublicationSnapshots(rawDraft: unknown) {
  const draft = draftSchema.parse(rawDraft);
  if (draft.sections.reduce((total, section) => total + section.items.length, 0) > 500) {
    throw new Error("A publication cannot exceed 500 questions");
  }
  const sectionIds = draft.sections.map(section => section.id);
  if (new Set(sectionIds).size !== sectionIds.length) throw new Error("Duplicate section IDs");

  const questionIds = new Set<string>();
  const answerKeys: Array<{ questionId: string; key: QuestionKey }> = [];
  const sections = draft.sections.map(section => ({
    id: section.id,
    heading: section.heading,
    items: section.items.map(({ question: rawQuestion, key: rawKey }): PublishedItem => {
      const question = publicQuestionSchema.parse(rawQuestion);
      if (questionIds.has(question.id)) throw new Error("Duplicate question IDs");
      questionIds.add(question.id);
      const key = parseQuestionKey(rawKey);
      gradePublishedQuestion(question, key, null);
      answerKeys.push({ questionId: question.id, key });
      return { question, points: key.ungraded ? 0 : key.points };
    }),
  }));

  return {
    publicSnapshot: {
      title: draft.title,
      theme: draft.theme,
      targetItemCount: draft.targetItemCount,
      actualItemCount: questionIds.size,
      durationMinutes: draft.durationMinutes,
      attemptLimit: draft.attemptLimit,
      sections,
    },
    privateSnapshot: { answerKeys },
  };
}
