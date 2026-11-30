import type { Answer, Answers, PlayerAttempt } from "@tori/contracts";
import {
  answerSignature, clearOtherDrafts, draftKey, readDraft, remainingSeconds, validatePlayerAnswers,
} from "./player-state";

type Reply<T> = { data: T; error?: never; conflict?: never } | { data?: never; error: string; conflict?: boolean };
export type PlayerServices = {
  save: (input: { attemptId: string; expectedRevision: number; answers: Answers }) =>
    Promise<Reply<{ revision: number; savedAt: string; late: boolean }>>;
  refresh: (attemptId: string) => Promise<Reply<PlayerAttempt>>;
  end: (input: { attemptId: string; intent: "submit" | "student_stop" }) => Promise<Reply<PlayerAttempt>>;
  ended: () => void;
};
type View = {
  attempt: PlayerAttempt; answers: Answers; dirty: boolean; conflict: boolean; conflictNeedsRefresh: boolean;
  ready: boolean; busy: boolean; recovered: boolean; serverNow: number;
  message: string; storageError: string;
};

// One queue orders saves, refreshes and submission; network replies never erase newer local edits.
export class PlayerSession {
  private view: View;
  private listeners = new Set<() => void>();
  private pending: Promise<unknown> = Promise.resolve();
  private storage?: Storage;
  private timer?: ReturnType<typeof setTimeout>;
  private closed = false;
  private anchor: { server: number; wall: number; mono: number };
  private lastDeadlineCheck = 0;
  private saving?: Promise<boolean>;
  private refreshing?: Promise<void>;
  private saveAgain = false;

  constructor(attempt: PlayerAttempt, private services: PlayerServices) {
    const now = Date.parse(attempt.serverNow);
    this.anchor = { server: now, wall: Date.now(), mono: performance.now() };
    this.view = {
      attempt, answers: attempt.answers, dirty: false, conflict: false, conflictNeedsRefresh: false, ready: false,
      busy: false, recovered: false, serverNow: now, message: "Server-saved answers loaded.", storageError: "",
    };
  }
  snapshot = () => this.view;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private update(patch: Partial<View>) {
    if (this.closed) return;
    this.view = { ...this.view, ...patch };
    this.listeners.forEach(listener => listener());
  }
  mount(storage?: Storage) {
    this.closed = false;
    this.storage = storage;
    try {
      if (!storage) throw new Error("Local draft storage is unavailable. Keep this page open until answers save.");
      clearOtherDrafts(storage, this.view.attempt.studentId);
      const draft = readDraft(storage, this.view.attempt);
      if (draft && answerSignature(draft.answers) !== answerSignature(this.view.attempt.answers)) {
        this.update({
          answers: draft.answers, dirty: true,
          conflict: draft.revision !== this.view.attempt.revision,
          message: "A local unsaved draft was restored. Review it before saving.",
        });
      }
    } catch (error) {
      this.update({ storageError: error instanceof Error ? error.message : "Local draft storage is unavailable." });
    }
    this.update({ ready: true });
  }
  dispose() { this.closed = true; clearTimeout(this.timer); }
  private persist() {
    const { attempt, answers } = this.view;
    try {
      if (!this.storage) throw new Error();
      this.storage.setItem(draftKey(attempt.studentId, attempt.attemptId), JSON.stringify({
        revision: attempt.revision, answers, updatedAt: Date.now(),
      }));
      this.update({ storageError: "" });
    } catch {
      this.update({ storageError: "Local backup failed. Keep this page open; unsaved answers may be lost if it closes." });
    }
  }
  private clearDraft() {
    try {
      this.storage?.removeItem(draftKey(this.view.attempt.studentId, this.view.attempt.attemptId));
    } catch { this.update({ storageError: "Saved, but the local backup could not be cleared." }); }
  }
  private enqueue<T>(work: () => Promise<T>): Promise<T> {
    const result = this.pending.then(work);
    this.pending = result.catch(() => undefined);
    return result;
  }
  tick() {
    const elapsed = Math.max(Date.now() - this.anchor.wall, performance.now() - this.anchor.mono, 0);
    this.update({ serverNow: this.anchor.server + elapsed });
    if (this.view.attempt.state === "in_progress" && remainingSeconds(this.view.attempt.deadlineAt, this.view.serverNow) === 0 &&
      Date.now() - this.lastDeadlineCheck >= 10_000) {
      this.lastDeadlineCheck = Date.now();
      void this.refresh();
    }
  }
  edit(questionId: string, value: Answer) {
    if (!this.view.ready || this.view.busy || this.view.attempt.state !== "in_progress" ||
      remainingSeconds(this.view.attempt.deadlineAt, this.view.serverNow) === 0) return;
    const answers = { ...this.view.answers, [questionId]: value };
    try { validatePlayerAnswers(this.view.attempt, answers); }
    catch {
      this.update({ message: "That edit exceeds the answer limits or is invalid. It was not accepted; your previous draft is unchanged." });
      return;
    }
    this.update({ answers, dirty: true, recovered: false, message: "Unsaved changes." });
    this.persist();
    clearTimeout(this.timer);
    if (!this.view.conflict) this.timer = setTimeout(() => { void this.save(); }, 800);
  }
  save = () => {
    if (this.saving) { this.saveAgain = true; return this.saving; }
    this.saveAgain = false;
    this.saving = this.enqueue(() => this.saveNow()).finally(() => {
      this.saving = undefined;
      if (this.saveAgain && this.view.dirty && !this.view.conflict && !this.closed && this.view.attempt.state === "in_progress") {
        void this.save();
      }
    });
    return this.saving;
  };
  private async saveNow() {
    if (this.closed || this.view.conflict) return false;
    if (!this.view.dirty) return true;
    const { attempt, answers } = this.view;
    this.update({ message: "Saving answers…" });
    try {
      const result = await this.services.save({
        attemptId: attempt.attemptId, expectedRevision: attempt.revision, answers,
      });
      if (this.closed) return false;
      if (result.error !== undefined) {
        this.update({ message: result.error, conflict: Boolean(result.conflict), conflictNeedsRefresh: Boolean(result.conflict) });
        return false;
      }
      const unchanged = answerSignature(this.view.answers) === answerSignature(answers);
      this.update({
        attempt: { ...this.view.attempt, revision: result.data.revision,
          ...(!result.data.late && { answers }) },
        dirty: !unchanged, recovered: result.data.late,
        message: result.data.late ? "Recovered draft sent for teacher review. Submitted answers were not changed." :
          unchanged ? "All answers saved to the server." : "Newer edits are not saved yet.",
      });
      if (unchanged) this.clearDraft();
      else this.persist();
      return !result.data.late && unchanged;
    } catch {
      this.update({ message: "Save not confirmed. Your draft is kept; retry when connected." });
      return false;
    }
  }
  private acceptServer(attempt: PlayerAttempt) {
    const same = answerSignature(this.view.answers) === answerSignature(attempt.answers);
    const conflict = this.view.dirty && !same && attempt.revision !== this.view.attempt.revision;
    this.anchor = { server: Date.parse(attempt.serverNow), wall: Date.now(), mono: performance.now() };
    this.update({
      attempt, serverNow: this.anchor.server, conflict: this.view.conflict || conflict, conflictNeedsRefresh: false,
      ...(!this.view.dirty && !this.view.recovered && { answers: attempt.answers }),
      ...(same && !this.view.recovered && { dirty: false }),
      ...(conflict && { message: "Server answers changed. Your local draft is kept; choose which copy to use." }),
    });
    if (same && !this.view.dirty) this.clearDraft();
    if (attempt.state !== "in_progress") {
      clearTimeout(this.timer);
      this.services.ended();
    }
  }
  refresh = () => {
    if (this.refreshing) return this.refreshing;
    this.refreshing = this.enqueue(async () => {
      if (this.closed) return;
      try {
        const result = await this.services.refresh(this.view.attempt.attemptId);
        if (this.closed) return;
        if (result.error !== undefined) this.update({ message: result.error });
        else this.acceptServer(result.data);
      } catch {
        this.update({ message: "Connection interrupted. Keep working before the deadline; your unsaved draft stays on this device." });
      }
    }).finally(() => { this.refreshing = undefined; });
    return this.refreshing;
  };
  useServerCopy() {
    if (this.view.conflictNeedsRefresh) return;
    this.update({ answers: this.view.attempt.answers, dirty: false, conflict: false, recovered: false, message: "Server copy selected." });
    this.clearDraft();
  }
  keepLocalCopy() {
    if (this.view.conflictNeedsRefresh) return;
    this.update({ conflict: false, message: "Local copy selected. Save explicitly to replace the reviewed server copy." });
    this.persist();
  }
  finish(intent: "submit" | "student_stop") {
    if (this.view.busy || this.closed) return Promise.resolve();
    clearTimeout(this.timer);
    this.update({ busy: true });
    return this.enqueue(async () => {
      try {
        if (intent === "submit" && !await this.saveNow()) return;
        const result = await this.services.end({ attemptId: this.view.attempt.attemptId, intent });
        if (this.closed) return;
        if (result.error !== undefined) this.update({ message: result.error });
        else {
          this.acceptServer(result.data);
          this.update({ message: "Attempt ended. Scores appear only under your teacher’s release policy." });
        }
      } catch { this.update({ message: "Submission not confirmed. Keep this page open and retry; duplicate submissions are safe." }); }
      finally { this.update({ busy: false }); }
    });
  }
}
