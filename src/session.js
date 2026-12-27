import { assign, check, validate } from './model.js';
import { inspect } from './scheduler.js';

// A request token belongs to exactly one revision, even after undo or redo.
// Events are immutable snapshots. Editing forms always work on a clone.
export class Session {
  constructor(event) {
    this.event = validate(event);
    this.saved = this.event;
    this.past = [];
    this.future = [];
    this.request = null;
    this.plan = null;
  }
  get dirty() {
    return this.saved !== this.event;
  }
  cancel() {
    this.request = this.plan = null;
  }
  begin(mode) {
    this.cancel();
    return (this.request = { event: this.event, mode });
  }
  receive(token, result) {
    if (!token || token !== this.request || token.event !== this.event) return false;
    check(result.mode === token.mode, 'plan', 'stale');
    const next = assign(this.event, result.ids);
    const state = inspect(next);
    check(!state.issues.some((list, i) => list.length && !state.slots[i].pinned), 'plan', 'invalid');
    this.request = null;
    this.plan = { next, result };
    return true;
  }
  apply(plan) {
    check(plan && this.plan === plan, 'plan', 'stale');
    this.commit(plan.next, plan.result.mode);
  }
  commit(next, action) {
    validate(next);
    this.cancel();
    if (JSON.stringify(next) === JSON.stringify(this.event)) return;
    this.past.push({ before: this.event, after: next, action });
    if (this.past.length > 40) this.past.shift();
    this.event = next;
    this.future = [];
  }
  undo() {
    this.cancel();
    const entry = this.past.pop();
    if (entry) {
      this.future.push(entry);
      this.event = entry.before;
    }
  }
  redo() {
    this.cancel();
    const entry = this.future.pop();
    if (entry) {
      this.past.push(entry);
      this.event = entry.after;
    }
  }
}
