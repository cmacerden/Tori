import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { buildPublicationSnapshots } from "./publication";

// Drafts may be incomplete. They never serve as a published snapshot.
export function draftFromForm(form: FormData): Record<string, string> {
  const draft: Record<string, string> = {};
  const count = z.coerce.number().int().min(1).max(500).parse(form.get("count"));
  for (const [name, value] of form) {
    const field = /^q(\d+)\.(type|section|prompt|points|held|ungraded|options|correct|manual|answers|pairs)$/.exec(name);
    if (field && Number(field[1]) >= count) throw new Error("Question outside item count");
    if (!field && !["title", "theme", "target", "duration", "attempts", "count"].includes(name)) continue;
    if (typeof value !== "string" || value.length > 100000 || Object.hasOwn(draft, name)) throw new Error("Invalid draft field");
    draft[name] = value;
  }
  if (JSON.stringify(draft).length > 500000) throw new Error("Draft is too large");
  return draft;
}

export function formFromDraft(draft: Record<string, string>) {
  const form = new FormData();
  for (const [name, value] of Object.entries(draft)) form.set(name, value);
  return form;
}

export function publicationFromForm(form: FormData) {
  const value = (name: string) => String(form.get(name) ?? "").trim();
  const integer = (name: string, maximum: number) => z.coerce.number().int().min(1).max(maximum).parse(value(name));
  const count = integer("count", 500);
  const sections = new Map<string, { id: string; heading: string; items: { question: unknown; key: unknown }[] }>();
  for (let i = 0; i < count; i++) {
    const field = (name: string) => value(`q${i}.${name}`);
    const lines = (name: string) => field(name).split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const type = field("type");
    const rawPoints = field("points");
    if (rawPoints && !/^\d+(?:\.\d{1,2})?$/.test(rawPoints)) throw new Error("Use points with at most two decimal places.");
    if (!rawPoints && ["short", "long"].includes(type)) throw new Error("Set points for text questions.");
    const [whole, fraction = ""] = (rawPoints || "1").split(".");
    const exactPoints = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
    if (exactPoints > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("Points exceed the supported range.");
    const points = Number(exactPoints);
    const key = { type, points, held: field("held") === "on", ungraded: field("ungraded") === "on" };
    const question = { id: `q${i + 1}`, type, prompt: field("prompt") };
    let item: { question: unknown; key: unknown };
    switch (type) {
      case "choice": {
        const options = lines("options").map((label, index) => ({ id: `o${index + 1}`, label }));
        const correct = z.coerce.number().int().min(1).max(options.length).parse(field("correct"));
        item = { question: { ...question, options }, key: { ...key, correct: `o${correct}` } };
        break;
      }
      case "boolean":
        item = { question, key: { ...key, correct: z.enum(["true", "false"]).parse(field("correct")) === "true" } };
        break;
      case "short":
        item = { question, key: { ...key, manual: field("manual") === "on", accepted: lines("answers") } };
        break;
      case "long": item = { question, key }; break;
      case "blanks": {
        const accepted = lines("answers").map(line => line.split("|").map(answer => answer.trim()));
        item = { question: { ...question, blanks: accepted.map((_, index) => `b${index + 1}`) }, key: { ...key, accepted } };
        break;
      }
      case "matching": {
        const pairs = lines("pairs").map(line => {
          const separator = line.indexOf("=");
          if (separator < 1 || separator === line.length - 1) throw new Error("Enter matching pairs as left = right.");
          return [line.slice(0, separator).trim(), line.slice(separator + 1).trim()];
        });
        const left = pairs.map(([label]) => ({ id: randomUUID(), label }));
        const right = pairs.map(([, label]) => ({ id: randomUUID(), label }));
        const solution = Object.fromEntries(left.map((value, index) => [value.id, right[index].id]));
        item = { question: { ...question, left, right: right.toSorted((a, b) => a.label.localeCompare(b.label)) }, key: { ...key, pairs: solution } };
        break;
      }
      default: throw new Error("Choose a question type.");
    }
    const heading = field("section") || "Questions";
    if (!sections.has(heading)) sections.set(heading, { id: `s${sections.size + 1}`, heading, items: [] });
    sections.get(heading)!.items.push(item);
  }
  return buildPublicationSnapshots({ title: value("title"), theme: value("theme"), targetItemCount: integer("target", 500), durationMinutes: value("duration") ? integer("duration", 1440) : null, attemptLimit: integer("attempts", 100), sections: [...sections.values()] });
}
