"use client";
import React, { useRef, useEffect, useState } from "react";
import {
  X,
  ChevronDown,
  Check,
  Plus,
  Trash2,
  Play,
  NotebookPen,
  Bell,
  CalendarDays,
} from "lucide-react";
import {
  carers,
  birthday,
  healthKinds,
  instant,
  local,
  names,
  quick,
  timers,
  type Entry,
  type Item,
  type Kind,
  type Person,
  type Routine,
} from "../lib/care";
type Change = (item: Item, remove?: boolean) => Promise<boolean>;
export function Icon({ kind }: { kind: Kind }) {
  const index = healthKinds.includes(kind) ? 7 : quick.indexOf(kind);
  if (index < 0) return kind === "reminder" ? <Bell /> : <NotebookPen />;
  return (
    <span
      className="art"
      aria-hidden="true"
      style={{
        backgroundPosition:
          ((index % 4) * 100) / 3 + "% " + (index < 4 ? 0 : 100) + "%",
      }}
    />
  );
}
export function Select({
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="select">
      <select {...props}>{children}</select>
      <ChevronDown size={16} />
    </span>
  );
}
export function Dialog({
  close,
  children,
  title,
  icon,
}: {
  close: () => void;
  children: React.ReactNode;
  title: string;
  icon?: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = "";
    };
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-label={title}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialog-inner">
        <div className="modal-head">
          <h2>
            {icon}
            {title}
          </h2>
          <button
            type="button"
            className="round"
            aria-label="Close"
            onClick={close}
          >
            <X size={21} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function Segments({
  choices,
  value,
  change,
}: {
  choices: string[];
  value?: string;
  change: (s: string) => void;
}) {
  return (
    <div className="segments">
      {choices.map((x) => (
        <button
          type="button"
          key={x}
          className={value === x ? "chosen" : ""}
          aria-pressed={value === x}
          onClick={() => change(x)}
        >
          {x}
        </button>
      ))}
    </div>
  );
}
export function Picker({
  choose,
  onlyHealth = false,
}: {
  choose: (k: Kind) => void;
  onlyHealth?: boolean;
}) {
  return (
    <div className="pick">
      {(onlyHealth
        ? healthKinds
        : ([...quick.slice(0, 7), ...healthKinds, "note", "reminder"] as Kind[])
      ).map((k) => (
        <button key={k} onClick={() => choose(k)}>
          <span className={"tile " + k}>
            <Icon kind={k} />
          </span>
          {names[k]}
        </button>
      ))}
    </div>
  );
}
export function EntryForm({
  entry,
  save,
  busy,
  now,
  close,
  error,
  r,
}: {
  entry: Entry;
  save: Change;
  busy: boolean;
  now: number;
  close: () => void;
  error: string;
  r: Routine;
}) {
  const [e, set] = useState(entry),
    [confirm, setConfirm] = useState(false),
    [warning, warn] = useState("");
  const update = (s: Partial<Entry>) => {
    set({ ...e, ...s });
    warn("");
  };
  const k = e.kind,
    editing = !!e.version,
    rem = k === "reminder",
    timed = timers.includes(k);
  const today = local(now).day;
  const running = !!e.active;
  const custom = (
    {
      symptom: "What did you notice?",
      training: "Command",
      vet: "Visit or treatment",
      note: "Title (optional)",
      reminder: "Remind us to",
      meal: "Food",
    } as Partial<Record<Kind, string>>
  )[k];
  const number = (v: string) => (v === "" ? undefined : Number(v));
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (confirm) return;
    if (!rem && instant(e.day, e.time) > Date.now() + 30000)
      return warn("Choose a past time or log a reminder instead.");
    if (e.active && !e.time) return warn("A timer needs a start time.");
    if (e.successes != null && (!e.tries || e.successes > e.tries))
      return warn("Enter at least as many attempts as successes.");
    if (
      e.duration &&
      e.time &&
      timed &&
      instant(e.day, e.time) + 60000 * e.duration > Date.now() + 60000
    ) {
      return warn(
        "This session would end in the future. Set the start time earlier or start a timer.",
      );
    }
    if (k === "training" && e.tries != null && e.successes == null)
      return warn("Enter the number of successful attempts, including zero.");
    await save(e);
  };
  const finished = (minutes: number) => {
    if (
      editing ||
      !minutes ||
      !e.time ||
      e.day !== today ||
      (e.time !== entry.time &&
        e.time !== local(now - (e.duration || 0) * 60000).time)
    )
      return {};
    return local(now - minutes * 60000);
  };
  return (
    <Dialog
      close={close}
      title={
        (editing ? "Edit " : rem ? "New " : "Log ") + names[k].toLowerCase()
      }
      icon={
        <span className={"tile " + k}>
          <Icon kind={k} />
        </span>
      }
    >
      <form className="form" onSubmit={submit}>
        {timed && (
          <div className="field">
            <span>Session</span>
            <Segments
              choices={["Completed", editing ? "Running" : "Start timer"]}
              value={
                running ? (editing ? "Running" : "Start timer") : "Completed"
              }
              change={(s) => {
                const on = s !== "Completed";
                update({
                  active: on,
                  duration: undefined,
                  ...(on && !editing ? local(Date.now()) : {}),
                });
              }}
            />
          </div>
        )}
        {k === "crate" && (
          <div className="field">
            <span>Space</span>
            <Segments
              choices={["Crate", "Pen"]}
              value={e.place}
              change={(place) => update({ place })}
            />
          </div>
        )}
        {k === "sleep" && (
          <div className="field">
            <span>Sleep type</span>
            <Segments
              choices={["Nap", "Overnight", "Sleep pattern"]}
              value={e.detail}
              change={(detail) => update({ detail })}
            />
          </div>
        )}
        {(k === "potty" || k === "accident") && (
          <>
            <div className="field">
              <span>What happened?</span>
              <Segments
                choices={
                  k === "potty"
                    ? ["Pee", "Poop", "Both", "No luck", "Unknown"]
                    : ["Pee", "Poop", "Both"]
                }
                value={e.result}
                change={(result) => update({ result })}
              />
            </div>
            <div className="field">
              <span>Where?</span>
              <Segments
                choices={
                  k === "potty"
                    ? ["Outside", "Pad", "Unspecified"]
                    : ["Indoors", "Pen", "Crate", "Other"]
                }
                value={e.place}
                change={(place) => update({ place })}
              />
            </div>
          </>
        )}
        {custom && (
          <label>
            {custom}
            <input
              maxLength={140}
              required={k !== "meal" && k !== "note"}
              list={k === "training" ? "commands" : undefined}
              value={e.detail || ""}
              onChange={(el) => update({ detail: el.target.value })}
              placeholder={
                k === "vet"
                  ? "e.g. Puppy checkup"
                  : rem
                    ? "e.g. Call the vet"
                    : k === "symptom"
                      ? "e.g. Coughing"
                      : ""
              }
            />
          </label>
        )}
        {k === "training" && (
          <>
            <datalist id="commands">
              {[
                ...new Set([
                  r.command,
                  "Sit",
                  "Stay",
                  "Come",
                  "Down",
                  "Leave it",
                  "Drop it",
                  "Touch",
                  "Name recognition",
                ]),
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </datalist>
            <div className="pair">
              <label>
                Attempts
                <input
                  type="number"
                  min={1}
                  max={999}
                  placeholder="Optional"
                  value={e.tries ?? ""}
                  onChange={(el) => update({ tries: number(el.target.value) })}
                />
              </label>
              <label>
                Successes
                <input
                  type="number"
                  min={0}
                  max={e.tries || 999}
                  placeholder="Optional"
                  value={e.successes ?? ""}
                  onChange={(el) =>
                    update({ successes: number(el.target.value) })
                  }
                />
              </label>
            </div>
          </>
        )}
        {(k === "weight" || k === "meal") && (
          <label>
            {k === "meal" ? "Amount eaten (g)" : "Weight (lb)"}
            <input
              type="number"
              inputMode="decimal"
              required={k === "weight"}
              min="0.01"
              max={9999}
              step="0.01"
              placeholder={k === "meal" ? "Optional" : "Pounds"}
              value={e.amount ?? ""}
              onChange={(el) => update({ amount: number(el.target.value) })}
            />
          </label>
        )}
        {(k === "vet" || k === "symptom") && (
          <label>
            {k === "vet" ? "Record type" : "Status"}
            <Select
              value={e.result}
              onChange={(el) => update({ result: el.target.value })}
            >
              {(k === "vet"
                ? ["Visit", "Vaccination", "Medication", "Follow-up", "Other"]
                : ["Reported", "Monitoring", "Vet contacted", "Resolved"]
              ).map((x) => (
                <option key={x}>{x}</option>
              ))}
            </Select>
          </label>
        )}
        {(timed || k === "training") && !running && (
          <label>
            Duration in minutes
            <input
              inputMode="numeric"
              type="number"
              min={1}
              max={2880}
              value={e.duration ?? ""}
              required={timed && e.detail !== "Sleep pattern"}
              placeholder={timed ? "How long?" : "Optional"}
              onChange={(el) => {
                const duration = number(el.target.value);
                update({ duration, ...finished(duration || 0) });
              }}
            />
          </label>
        )}
        <div className="pair">
          <label>
            Date
            <input
              type="date"
              min={birthday}
              max={rem ? "2100-12-31" : today}
              value={e.day}
              onChange={(el) => update({ day: el.target.value })}
              required
            />
          </label>
          <label>
            {timed ? "Start time" : "Time"}{" "}
            <input
              type="time"
              value={e.time}
              required={rem || running}
              onChange={(el) => update({ time: el.target.value })}
            />
          </label>
        </div>
        {e.imported && (
          <small>
            Imported record. Missing times and amounts were left blank.
          </small>
        )}
        <div className="field">
          <span>{rem ? "Assigned to" : "Caregiver"}</span>
          <Segments
            choices={rem ? ["Either", ...carers] : carers}
            value={rem ? e.assigned : e.by}
            change={(s) =>
              update(
                rem
                  ? { assigned: s as Entry["assigned"] }
                  : { by: s as Person },
              )
            }
          />
        </div>
        <label>
          {k === "note" ? "Note" : "Notes (optional)"}
          <textarea
            maxLength={3000}
            required={k === "note"}
            value={e.note}
            placeholder={
              rem ? "Anything to remember?" : "Details for the next person…"
            }
            rows={2}
            onChange={(el) => update({ note: el.target.value })}
          />
        </label>
        {rem && editing && (
          <label className="toggle">
            <input
              type="checkbox"
              checked={!!e.done}
              onChange={(el) => update({ done: el.target.checked })}
            />
            Completed
          </label>
        )}
        {rem && (
          <small>
            Shared reminders appear in the plan and bell while the site is open.
            All times are Central.
          </small>
        )}
        {(warning || error) && (
          <p role="alert" className="error">
            {warning || error}
          </p>
        )}
        {confirm ? (
          <div className="delete-check">
            <strong>Delete this for both of you?</strong>
            <div className="row">
              <button type="button" onClick={() => setConfirm(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn danger"
                disabled={busy}
                onClick={() => save(entry, true)}
              >
                Delete
              </button>
            </div>
          </div>
        ) : (
          <div className="actions">
            {editing && (
              <button
                type="button"
                className="delete"
                aria-label="Delete entry"
                onClick={() => setConfirm(true)}
              >
                <Trash2 size={18} />
                Delete
              </button>
            )}
            <button className="btn primary" disabled={busy}>
              {running && !editing ? <Play size={16} /> : <Check size={18} />}
              {busy
                ? "Saving…"
                : editing
                  ? "Save changes"
                  : rem
                    ? "Add reminder"
                    : running
                      ? "Start timer"
                      : "Save entry"}
            </button>
          </div>
        )}
      </form>
    </Dialog>
  );
}
export function RoutineForm({
  routine: r,
  save,
  busy,
  error,
  close,
}: {
  routine: Routine;
  save: Change;
  busy: boolean;
  error: string;
  close: () => void;
}) {
  const [s, set] = useState({ ...r, meals: [...r.meals] });
  const patch = (o: Partial<Routine>) => set({ ...s, ...o });
  const duplicate = new Set(s.meals).size !== s.meals.length;
  return (
    <Dialog
      title="Edit routine"
      close={close}
      icon={<CalendarDays size={22} />}
    >
      <form
        className="form"
        onSubmit={(ev) => {
          ev.preventDefault();
          if (!duplicate) save({ ...s, meals: [...s.meals].sort() });
        }}
      >
        <p>
          These daily targets are shared. Adjust them to Bobby’s routine. All
          times are Central.
        </p>
        <label>
          Usual food
          <input
            value={s.food}
            maxLength={140}
            onChange={(el) => patch({ food: el.target.value })}
          />
        </label>
        <div className="field">
          <span>Meal times</span>
          <div className="pair">
            {s.meals.map((time, i) => (
              <div className="meal-time" key={i}>
                <input
                  required
                  type="time"
                  aria-label={"Meal " + (i + 1)}
                  value={time}
                  onChange={(el) =>
                    patch({
                      meals: s.meals.map((v, j) =>
                        i === j ? el.target.value : v,
                      ),
                    })
                  }
                />
                {s.meals.length > 1 && (
                  <button
                    aria-label={"Remove meal " + (i + 1)}
                    type="button"
                    onClick={() =>
                      patch({ meals: s.meals.filter((_, j) => j !== i) })
                    }
                  >
                    <X size={17} />
                  </button>
                )}
              </div>
            ))}
            {s.meals.length < 6 && (
              <button
                type="button"
                className="link"
                onClick={() => patch({ meals: [...s.meals, ""] })}
              >
                <Plus size={17} /> Add meal
              </button>
            )}
          </div>
        </div>
        <div className="pair">
          <label>
            Potty interval (min)
            <input
              required
              min={10}
              max={720}
              type="number"
              value={s.gap || ""}
              onChange={(el) => patch({ gap: +el.target.value })}
            />
          </label>
          <label>
            After meals (min)
            <input
              required
              type="number"
              min={0}
              max={120}
              value={s.after}
              onChange={(el) => patch({ after: +el.target.value })}
            />
          </label>
        </div>
        <small>
          Use 0 to turn off after-meal prompts. A finished nap brings the next
          potty break forward. An empty trip sets a 10-minute retry.
        </small>
        <div className="pair">
          <label>
            Walk
            <input
              type="time"
              value={s.walk}
              onChange={(el) => patch({ walk: el.target.value })}
            />
          </label>
          <label>
            Bedtime potty
            <input
              type="time"
              value={s.bed}
              onChange={(el) => patch({ bed: el.target.value })}
            />
          </label>
          <label>
            Practice time
            <input
              type="time"
              value={s.train}
              onChange={(el) => patch({ train: el.target.value })}
            />
          </label>
          <label>
            Focus command
            <input
              required
              maxLength={140}
              value={s.command}
              onChange={(el) => patch({ command: el.target.value })}
            />
          </label>
        </div>
        <small>Clear a walk, bedtime or training time to hide that task.</small>
        {(duplicate || error) && (
          <p className="error">
            {duplicate ? "Choose different times for each meal." : error}
          </p>
        )}
        <div className="actions">
          <button className="btn primary" disabled={busy}>
            <Check size={18} />
            Save routine
          </button>
        </div>
      </form>
    </Dialog>
  );
}
