import type { PlayerAttempt } from "@tori/contracts";

export const playerFixture: PlayerAttempt = {
  attemptId: "a0450000-0000-4000-8000-000000000051",
  classId: "a0450000-0000-4000-8000-000000000011",
  activityId: "a0450000-0000-4000-8000-000000000021",
  studentId: "a0450000-0000-4000-8000-000000000002",
  monitoringSessionId: "a0450000-0000-4000-8000-000000000052",
  attemptNumber: 1, state: "in_progress", revision: 0, answers: {},
  startedAt: "2026-11-29T00:00:00Z", deadlineAt: "2026-11-29T00:20:00Z",
  endedAt: null, serverNow: "2026-11-29T00:00:00Z", lastContactAt: "2026-11-29T00:00:00Z",
  snapshot: {
    title: "Six question types", theme: "#985f5c", targetItemCount: 6, actualItemCount: 6,
    durationMinutes: 20, attemptLimit: 2, sections: [{ id: "s1", heading: "Basics", items: [
      { question: { id: "q1", type: "boolean", prompt: "True or false?" }, points: 100 },
      { question: { id: "q2", type: "choice", prompt: "Choose one", options: [{ id: "o1", label: "One" }, { id: "o2", label: "Two" }] }, points: 100 },
      { question: { id: "q3", type: "short", prompt: "Short response" }, points: 100 },
      { question: { id: "q4", type: "long", prompt: "Long response" }, points: 100 },
      { question: { id: "q5", type: "blanks", prompt: "Complete the blanks", blanks: ["b1", "b2"] }, points: 100 },
      { question: { id: "q6", type: "matching", prompt: "Match both rows", left: [{ id: "l1", label: "Left A" }, { id: "l2", label: "Left B" }], right: [{ id: "r1", label: "Right A" }, { id: "r2", label: "Right B" }] }, points: 100 },
    ] }],
  },
};
