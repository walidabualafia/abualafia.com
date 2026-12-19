"use client";
import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import {
  LogOut,
  Bell,
  Sun,
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  HeartPulse,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  Check,
  NotebookPen,
  Settings2,
  Square,
  Download,
  Scale,
  AlertCircle,
  Stethoscope,
} from "lucide-react";
import {
  carers,
  clinic,
  birthday,
  age,
  names,
  routine,
  blank,
  makePlan,
  upcoming,
  dayLabel,
  elapsed,
  local,
  mins,
  nextDay,
  isActivity,
  sortRecent,
  label,
  quick,
  healthKinds,
  type Kind,
  type Entry,
  type Person,
  type Routine,
  type Item,
  type Task,
} from "../lib/care";
import { Dialog, EntryForm, Icon, Picker, RoutineForm } from "./forms";
import { Avatar, LogList, Tasks, Totals, Trends } from "./panels";
import { type Journal, AccessError } from "../store";
const tabs = ["Today", "Care log", "Daily plan", "Trends", "Health"];
const icons = [Sun, BookOpen, CalendarDays, ChartNoAxesCombined, HeartPulse];
type Modal = Entry | "choose" | "health" | "routine" | "reminders" | null;
type Row = Item & { deleted?: boolean };
function merge(before: Record<string, Row>, changes: Row[]) {
  const next = { ...before };
  for (const item of changes)
    if (!next[item.id] || next[item.id].version < item.version)
      next[item.id] = item;
  return next;
}
export default function Tracker({
  journal,
  exit,
}: {
  journal: Journal;
  exit: (msg?: string) => void;
}) {
  const [data, setData] = useState<Record<string, Row>>(() =>
    merge({}, journal.first.items),
  );
  const [now, setNow] = useState(Date.now),
    [ready] = useState(true),
    [offline, setOffline] = useState(""),
    [person, who] = useState<Person>(journal.first.person);
  const [page, setPage] = useState(0),
    [chosen, choose] = useState(""),
    [menu, toggle] = useState(false),
    [modal, show] = useState<Modal>(null);
  const [toast, say] = useState(""),
    [error, warn] = useState(""),
    [busy, working] = useState(false);
  const cursor = useRef(journal.first.cursor),
    nav = useRef<HTMLDivElement>(null),
    calendar = useRef<HTMLInputElement>(null),
    saving = useRef(false);
  const refresh = useCallback(async () => {
    try {
      const result = await journal.sync(cursor.current);
      cursor.current = Math.max(cursor.current, result.cursor);
      if (result.items.length) setData((prev) => merge(prev, result.items));
      setOffline("");
      setNow(Date.now());
    } catch (err) {
      if (err instanceof AccessError) exit(err.message);
      else
        setOffline("Sync paused. Reconnect to save changes and get updates.");
    }
  }, [journal]);
  useEffect(() => {
    setNow(Date.now());
    refresh();
    const tick = () => {
      if (!document.hidden) {
        setNow(Date.now());
        refresh();
      }
    };
    const id = setInterval(tick, 12000);
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") toggle(false);
    };
    const dismiss = (e: MouseEvent) => {
      if (!nav.current?.contains(e.target as Node)) toggle(false);
    };
    const back = () => {
      setPage(
        Math.max(
          0,
          tabs.findIndex((t) => slug(t) === location.hash),
        ),
      );
      choose("");
      window.scrollTo(0, 0);
    };
    back();
    window.addEventListener("hashchange", back);
    window.addEventListener("online", tick);
    window.addEventListener("focus", tick);
    window.addEventListener("keydown", escape);
    document.addEventListener("click", dismiss);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      window.removeEventListener("hashchange", back);
      window.removeEventListener("online", tick);
      window.removeEventListener("focus", tick);
      window.removeEventListener("keydown", escape);
      document.removeEventListener("click", dismiss);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [refresh]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => say(""), 2800);
    return () => clearTimeout(id);
  }, [toast]);
  const today = local(now).day,
    day = chosen || today;
  const r = (data.routine || routine) as Routine;
  const entries = useMemo(
    () =>
      Object.values(data)
        .filter((e) => !e.deleted && e.id !== "routine")
        .sort((a, b) => sortRecent(a as Entry, b as Entry)) as Entry[],
    [data],
  );
  const log = entries.filter(isActivity),
    timers = log.filter((e) => e.active);
  const plan = useMemo(() => makePlan(entries, r, now), [data, now]);
  const next = upcoming(plan, now),
    due = next.filter((t) => t.at <= now && !t.rest),
    reminders = plan.filter((t) => t.kind === "reminder" && !t.done);
  function slug(x: string) {
    return "#" + x.toLowerCase().replace(" ", "-");
  }
  function go(p: number) {
    toggle(false);
    show(null);
    choose("");
    setPage(p);
    window.location.hash = slug(tabs[p]);
    window.scrollTo({ top: 0 });
  }
  function open(m: Modal) {
    warn("");
    toggle(false);
    show(m);
  }
  const add = (kind: Kind, date = page === 0 ? day : today, slot?: string) => {
    const active = timers.find((e) => e.kind === kind);
    if (active && date === today) {
      open(active);
      return;
    }
    const e = blank(
      kind,
      person,
      kind === "reminder" ? today : date,
      Date.now(),
      r,
    );
    if (kind === "reminder") Object.assign(e, local(Date.now() + 3600000));
    open({ ...e, slot });
  };
  const save = async (item: Item, remove = false) => {
    if (saving.current) return false;
    saving.current = true;
    working(true);
    warn("");
    try {
      if ("kind" in item && item.kind === "reminder")
        item = {
          ...item,
          completedOn: item.done ? item.completedOn || today : undefined,
        };
      const body = await journal.sync(cursor.current, item, remove);
      cursor.current = Math.max(cursor.current, body.cursor);
      setData((prev) => merge(prev, body.items));
      setOffline("");
      setNow(Date.now());
      show(null);
      say(
        remove
          ? "Entry deleted"
          : item.id === "routine"
            ? "Routine updated"
            : item.version
              ? "Changes saved"
              : journal.cloud
                ? "Added to the shared log"
                : "Saved on this device",
      );
      return true;
    } catch (err) {
      if (err instanceof AccessError) {
        exit(err.message);
        return false;
      }
      warn(
        err instanceof Error
          ? err.message
          : "Could not save. Please try again.",
      );
      refresh();
      return false;
    } finally {
      working(false);
      saving.current = false;
    }
  };
  const openTask = (t: Task) => {
    if (t.item) open(t.item);
    else add(t.kind, today, t.slot);
  };
  const check = (e: Entry) => save({ ...e, by: person, done: !e.done });
  const taskProps = { now, open: openTask, check };
  const finish = (e: Entry) => {
    if (elapsed(e, Date.now()) > 2880) {
      open(e);
      warn(
        "This timer has run for over 48 hours. Choose Completed and enter the actual length.",
      );
      return;
    }
    save({
      ...e,
      active: false,
      duration: Math.max(1, elapsed(e, Date.now())),
    });
  };
  function download() {
    const file = new Blob([JSON.stringify({ routine: r, entries }, null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = "bobby-" + today + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toggle(false);
  }
  const profile = (
    <div className="profile" ref={nav}>
      <button
        className="profile-trigger"
        aria-label="Caregiver menu"
        aria-expanded={menu}
        onClick={() => toggle(!menu)}
      >
        <Avatar name={person} />
        <span>{person}</span>
        <ChevronDown size={16} />
      </button>
      {menu && (
        <div className="dropdown">
          <small>Logging as</small>
          {carers.map((p) => (
            <button
              key={p}
              onClick={() => {
                who(p);

                toggle(false);
              }}
            >
              <Avatar name={p} />
              {p}
              {p === person && <Check size={16} />}
            </button>
          ))}
          <hr />
          <button onClick={() => open("routine")}>
            <Settings2 size={18} />
            Edit routine
          </button>
          <button onClick={download}>
            <Download size={18} />
            Export journal
          </button>
          <button onClick={() => exit()}>
            <LogOut size={18} />
            {"Lock journal"}
          </button>
          <small>
            {journal.cloud
              ? "Syncs automatically when connected."
              : "Local journal · This device only"}
          </small>
        </div>
      )}
    </div>
  );
  const titleAction =
    page === 2 ? (
      <div className="row">
        <button className="btn outline" onClick={() => open("routine")}>
          <Settings2 size={18} />
          Edit routine
        </button>
        <button className="btn primary" onClick={() => add("reminder")}>
          <Plus size={18} />
          Reminder
        </button>
      </div>
    ) : page === 3 ? null : (
      <button
        className="btn primary"
        onClick={() => open(page === 4 ? "health" : "choose")}
      >
        <Plus size={19} />
        {page === 4 ? "Add record" : "Log activity"}
      </button>
    );
  return (
    <>
      <header>
        <div className="container header-inner">
          <button className="brand" onClick={() => go(0)}>
            <img src="./favicon.svg" alt="" width="38" height="38" />
            Bobby
          </button>
          <nav>
            {tabs.map((name, i) => {
              const Glyph = icons[i];
              return (
                <button
                  key={name}
                  aria-current={page === i ? "page" : undefined}
                  onClick={() => go(i)}
                >
                  <Glyph size={19} />
                  {name}
                </button>
              );
            })}
          </nav>
          <div className="utilities">
            <button
              className="bell"
              aria-label="Reminders"
              onClick={() => open("reminders")}
            >
              <Bell size={22} />
              {due.length > 0 && <i />}
            </button>
            <span className="divider" />
            {profile}
          </div>
        </div>
      </header>
      <main className="container">
        {offline && (
          <div className="notice" role="alert">
            <AlertCircle size={18} />
            {offline}
            <button className="link" onClick={refresh}>
              Retry
            </button>
          </div>
        )}
        {error && !modal && (
          <div role="alert" className="notice">
            {error}
            <button onClick={() => warn("")}>Dismiss</button>
          </div>
        )}
        {!ready ? (
          <div className="loading">
            {!offline && (
              <>
                <img src="./favicon.svg" width="38" height="38" alt="" />
                Opening Bobby’s journal…
              </>
            )}
          </div>
        ) : (
          <>
            {page === 0 ? (
              <>
                <section className="hero">
                  <div className="hero-copy">
                    <div className="datebar">
                      <button
                        aria-label="Previous day"
                        disabled={day <= birthday}
                        onClick={() => choose(nextDay(day, -1))}
                      >
                        <ChevronLeft size={17} />
                      </button>
                      <button
                        className="date"
                        onClick={() => {
                          try {
                            calendar.current?.showPicker();
                          } catch {
                            calendar.current?.focus();
                          }
                        }}
                      >
                        {dayLabel(
                          day,
                          true,
                          day.slice(0, 4) !== today.slice(0, 4),
                        )}
                      </button>
                      <input
                        aria-label="Choose day"
                        type="date"
                        ref={calendar}
                        min={birthday}
                        max={today}
                        value={day}
                        onChange={(el) =>
                          choose(
                            el.target.value === today ? "" : el.target.value,
                          )
                        }
                      />
                      <button
                        disabled={day >= today}
                        aria-label="Next day"
                        onClick={() =>
                          choose(nextDay(day) === today ? "" : nextDay(day))
                        }
                      >
                        <ChevronRight size={17} />
                      </button>
                    </div>
                    <h1>Bobby’s day</h1>
                    <p>
                      {age(day)} <span>·</span>{" "}
                      <span className="breed">Black pug</span>
                    </p>
                    <div className="row">
                      <button
                        className="btn primary"
                        onClick={() => open("choose")}
                      >
                        <Plus size={20} />
                        Log activity
                      </button>
                      {chosen && (
                        <button className="jump" onClick={() => choose("")}>
                          Today
                        </button>
                      )}
                    </div>
                  </div>
                </section>
                <section className="quick">
                  <div className="section-head">
                    <h2>Quick log</h2>
                    <button
                      className="link note-cta"
                      onClick={() => add("note")}
                    >
                      <NotebookPen size={17} />
                      Add note
                    </button>
                  </div>
                  <div className="quick-grid">
                    {quick.map((k) => (
                      <button
                        key={k}
                        className={k}
                        onClick={() =>
                          k === "symptom" ? open("health") : add(k)
                        }
                      >
                        <Icon kind={k} />
                        <span>{k === "symptom" ? "Health" : names[k]}</span>
                      </button>
                    ))}
                  </div>
                </section>
              </>
            ) : (
              <div className="page-head">
                <div>
                  <h1>{tabs[page]}</h1>
                  <p>
                    {
                      [
                        "",
                        "Search Bobby’s shared history.",
                        dayLabel(today, true, true),
                        "See how Bobby’s routine is changing.",
                        "Symptoms, weight and vet visits.",
                      ][page]
                    }
                  </p>
                </div>
                {titleAction}
              </div>
            )}
            {timers.length > 0 && (
              <div className="timer-strip">
                {timers.map((t) => (
                  <div className="running" key={t.id}>
                    <button onClick={() => open(t)}>
                      <Icon kind={t.kind} />
                      <strong>{label(t)}</strong> · {mins(elapsed(t, now))} ·{" "}
                      {t.by}
                    </button>
                    <button
                      className="btn primary"
                      disabled={busy}
                      onClick={() => finish(t)}
                    >
                      <Square size={14} />
                      End
                    </button>
                  </div>
                ))}
              </div>
            )}
            {page === 0 && (
              <div className="columns">
                <div className="stack">
                  <LogList
                    entries={log}
                    day={day}
                    edit={open}
                    now={now}
                    add={() => open("choose")}
                  />
                  <Totals entries={log} day={day} now={now} />
                </div>
                <div className="stack">
                  <section className="panel next">
                    <div className="panel-head">
                      <h2>Up next</h2>
                      <button className="link accent" onClick={() => go(2)}>
                        View plan
                        <ChevronRight size={16} />
                      </button>
                    </div>
                    {chosen && (
                      <p className="context">For today, {dayLabel(today)}</p>
                    )}
                    <Tasks {...taskProps} compact tasks={next.slice(0, 3)} />
                  </section>
                  <button
                    className="reminder-link"
                    onClick={() => add("reminder")}
                  >
                    <Bell size={18} />
                    Add a shared reminder
                    <Plus size={17} />
                  </button>
                </div>
              </div>
            )}
            {page === 1 && (
              <LogList
                entries={log}
                edit={open}
                now={now}
                add={() => open("choose")}
              />
            )}
            {page === 2 && (
              <div className="columns">
                <section className="panel">
                  <div className="panel-head">
                    <h2>Today’s routine</h2>
                    <span className="count">
                      {
                        plan.filter((t) => t.done && t.kind !== "reminder")
                          .length
                      }{" "}
                      logged
                    </span>
                  </div>
                  <p className="explain">
                    Tap a task to log it or review the entry. Past times without
                    a log stay open.
                  </p>
                  <Tasks
                    {...taskProps}
                    tasks={plan.filter((t) => t.kind !== "reminder")}
                  />
                </section>
                <div className="stack">
                  <section className="panel">
                    <div className="panel-head">
                      <h2>Shared reminders</h2>
                      <button
                        className="round"
                        onClick={() => add("reminder")}
                        aria-label="Add reminder"
                      >
                        <Plus size={20} />
                      </button>
                    </div>
                    <Tasks
                      {...taskProps}
                      tasks={plan.filter((t) => t.kind === "reminder")}
                    />
                    <p className="explain bottom">
                      Tap a reminder to edit it. Check it off when it’s done.
                    </p>
                  </section>
                  <section className="panel detail-panel">
                    <h2>Potty reminders</h2>
                    <p>
                      Every {mins(r.gap)} while awake
                      {r.after ? ", " + r.after + " min after meals" : ""} and
                      after naps. An empty trip sets a 10-minute retry.
                    </p>
                    <button
                      className="link accent"
                      onClick={() => open("routine")}
                    >
                      Edit routine
                    </button>
                  </section>
                </div>
              </div>
            )}
            {page === 3 && <Trends entries={log} now={now} />}
            {page === 4 && (
              <>
                <div className="health-actions">
                  {healthKinds.map((k) => (
                    <button className="panel" key={k} onClick={() => add(k)}>
                      {k === "vet" ? (
                        <Stethoscope />
                      ) : k === "weight" ? (
                        <Scale />
                      ) : (
                        <HeartPulse />
                      )}
                      {names[k]}
                      <Plus size={18} />
                    </button>
                  ))}
                </div>
                <div className="columns">
                  <LogList
                    health
                    entries={log}
                    edit={open}
                    now={now}
                    add={() => open("health")}
                  />
                  <div className="stack">
                    <section className="panel detail-panel">
                      <h2>Bobby’s profile</h2>
                      <p>Black pug · Male</p>
                      <div className="stat">
                        <strong>Born</strong>
                        {new Date(birthday + "T12:00Z").toLocaleDateString(
                          "en-US",
                          {
                            month: "long",
                            day: "numeric",
                            year: "numeric",
                            timeZone: "UTC",
                          },
                        )}
                      </div>
                      <div className="stat">
                        <strong>Age</strong>
                        {age(today)}
                      </div>
                      {log
                        .filter((e) => e.kind === "weight")
                        .slice(0, 1)
                        .map((w) => (
                          <button
                            className="stat"
                            key={w.id}
                            onClick={() => open(w)}
                          >
                            <strong>Last weight</strong>
                            {w.amount} lb · {dayLabel(w.day)}
                          </button>
                        ))}
                      {clinic && (
                        <div className="stat">
                          <strong>Vet</strong>
                          {clinic}
                        </div>
                      )}
                    </section>
                    <section className="panel detail-panel">
                      <h2>Follow-ups</h2>
                      {log
                        .filter(
                          (e) =>
                            e.kind === "symptom" && e.result !== "Resolved",
                        )
                        .map((e) => (
                          <button
                            key={e.id}
                            className="stat"
                            onClick={() => open(e)}
                          >
                            <strong>{label(e)}</strong>
                            {e.result}
                          </button>
                        ))}
                      <button
                        className="link accent"
                        onClick={() => add("reminder")}
                      >
                        <Bell size={16} />
                        Set a reminder
                      </button>
                    </section>
                  </div>
                </div>
              </>
            )}
            <footer>
              {journal.cloud
                ? "Shared by " + carers.join(" & ")
                : "Local journal"}{" "}
              <span>·</span> Central time
            </footer>
          </>
        )}
      </main>
      {modal && typeof modal === "object" && (
        <EntryForm
          key={modal.id}
          r={r}
          entry={modal}
          save={save}
          busy={busy}
          error={error}
          close={() => open(null)}
          now={now}
        />
      )}
      {(modal === "choose" || modal === "health") && (
        <Dialog
          title={modal === "health" ? "Log health" : "Log activity"}
          close={() => open(null)}
        >
          <Picker onlyHealth={modal === "health"} choose={(k) => add(k)} />
        </Dialog>
      )}
      {modal === "routine" && (
        <RoutineForm
          routine={r}
          save={save}
          busy={busy}
          error={error}
          close={() => open(null)}
        />
      )}
      {modal === "reminders" && (
        <Dialog
          title="Reminders"
          icon={<Bell size={21} />}
          close={() => open(null)}
        >
          <h3 className="group-title">Needs attention</h3>
          <Tasks {...taskProps} tasks={due} />
          {reminders.some((t) => t.at > now) && (
            <>
              <h3 className="group-title">Coming up</h3>
              <Tasks
                {...taskProps}
                tasks={reminders.filter((t) => t.at > now)}
              />
            </>
          )}
          <p className="explain bottom">
            Reminders appear here while the site is open. Past routine times
            mean no log has been added.
          </p>
          {error && <p className="error">{error}</p>}
          <div className="actions">
            <button className="btn primary" onClick={() => add("reminder")}>
              <Plus size={18} />
              Add reminder
            </button>
          </div>
        </Dialog>
      )}
      {toast && (
        <div className="toast" role="status">
          <Check size={18} />
          {toast}
        </div>
      )}
    </>
  );
}
