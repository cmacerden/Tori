import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

it("renders selectable choices without embedding the correct answer", async () => {
  const { QuizPreview } = await import("../../apps/web/src/features/quizzes/preview");
  const html = renderToStaticMarkup(createElement(QuizPreview, { snapshot: {
    title: "Cells", theme: "#3b5ccc", targetItemCount: 1, actualItemCount: 1,
    durationMinutes: null, attemptLimit: 1,
    sections: [{ id: "s1", heading: "Basics", items: [{ points: 100, question: {
      id: "q1", type: "choice", prompt: "Choose", options: [{ id: "o1", label: "Animal" }, { id: "o2", label: "Plant" }],
    } }] }],
  } }));
  expect(html.match(/type="radio"/g)).toHaveLength(2);
  expect(html).toContain("Animal"); expect(html).toContain("Plant");
  expect(html).not.toMatch(/correct=|checked=|answerKeys/);
});
