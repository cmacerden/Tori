import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireActor, revalidatePath } = vi.hoisted(() => ({ requireActor: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("../../apps/web/src/server/auth/actor", () => ({ requireActor }));
vi.mock("next/cache", () => ({ revalidatePath }));
import { reviewGrade } from "../../apps/web/src/server/grading/actions";

const classId = "a0500000-0000-4000-8000-000000000011";
const quizId = "a0500000-0000-4000-8000-000000000021";
const attemptId = "a0500000-0000-4000-8000-000000000041";
let rpc: ReturnType<typeof vi.fn>;
let query: Record<string, ReturnType<typeof vi.fn>>;
beforeEach(() => {
  vi.clearAllMocks();
  rpc = vi.fn().mockResolvedValue({ data: {}, error: null });
  query = {};
  for (const name of ["select", "eq"]) query[name] = vi.fn(() => query);
  query.maybeSingle = vi.fn().mockResolvedValue({ data: { id: quizId }, error: null });
  requireActor.mockResolvedValue({ actor: { id: "teacher" }, db: { from: () => query, rpc } });
});
const form = (points: string) => {
  const data = new FormData();
  Object.entries({ intent: "adjust", attemptId, questionId: "q1", revision: "2", points }).forEach(([key, value]) => data.set(key, value));
  return data;
};
describe("teacher grade actions", () => {
  it("requires the teacher role and checks that the attempt belongs to this quiz", async () => {
    await reviewGrade(classId, quizId, {}, form("0.29"));
    expect(requireActor).toHaveBeenCalledWith("teacher");
    expect(query.eq).toHaveBeenCalledWith("activity_id", quizId);
    expect(rpc).toHaveBeenCalledWith("adjust_grade", { target_attempt: attemptId, target_question: "q1", earned: 29, expected_revision: 2 });
    expect(revalidatePath).toHaveBeenCalledWith("/student/grades");
  });

  it.each(["-1", "1.001", "", "1e3", "90071992547410"])("rejects invalid points %s before mutation", async points => {
    expect((await reviewGrade(classId, quizId, {}, form(points))).error).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects an attempt outside the bound quiz", async () => {
    query.maybeSingle.mockResolvedValueOnce({ data: { id: quizId }, error: null }).mockResolvedValueOnce({ data: null, error: null });
    expect((await reviewGrade(classId, quizId, {}, form("1"))).error).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });
});
