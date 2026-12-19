"use client";
import { useState, useMemo } from "react";
import {
  Check,
  ChevronRight,
  MoreHorizontal,
  Plus,
  BookOpen,
  Square,
} from "lucide-react";
import {
  carers,
  birthday,
  type Entry,
  kinds,
  type Kind,
  healthKinds,
  names,
  mins,
  clock,
  dayLabel,
  nextDay,
  dayStats,
  successful,
  local,
  label,
  sub,
  onDay,
  type Task,
} from "../lib/care";
import { Icon, Select } from "./forms";
type Open = (e: Entry) => void;
export function Avatar({ name }: { name: string }) {
  return (
    <span className={"avatar " + (name === carers[1] ? "second" : "first")}>
      {name.charAt(0)}
    </span>
  );
}
export function EventRow({
  event: e,
  now,
  edit,
}: {
  event: Entry;
  now: number;
  edit: Open;
}) {
  return (
    <button
      className="event"
      onClick={() => edit(e)}
      aria-label={"Edit " + label(e) + " " + e.day + " " + e.time}
    >
      <span className={"tile " + e.kind}>
        <Icon kind={e.kind} />
      </span>
      <span className="description">
        <strong>{label(e)}</strong>
        {sub(e, now) && <span>{sub(e, now)}</span>}
      </span>
      <span className="person">
        <Avatar name={e.by} />
        {e.by}
      </span>
      <span className="when">{e.time ? clock(e.time) : "Untimed"}</span>
      <MoreHorizontal size={19} className="more" />
    </button>
  );
}
export function LogList({
  entries,
  now,
  edit,
  day,
  health = false,
  add,
}: {
  entries: Entry[];
  now: number;
  edit: Open;
  day?: string;
  health?: boolean;
  add: () => void;
}) {
  const [filter, setFilter] = useState(""),
    [date, setDate] = useState(""),
    [query, setQuery] = useState(""),
    [who, setWho] = useState(""),
    [size, setSize] = useState(50);
  const list = entries.filter(
    (e) =>
      (!health || healthKinds.includes(e.kind)) &&
      (!filter || e.kind === filter) &&
      (!who || e.by === who) &&
      (!(day || date) || onDay(e, day || date, now)) &&
      (!query ||
        [label(e), sub(e, now), names[e.kind]]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase())),
  );
  const today = day === local(now).day;
  const all = health ? healthKinds : kinds.filter((k) => k !== "reminder");
  const selector = (
    <Select
      value={filter}
      aria-label="Filter activity"
      onChange={(e) => setFilter(e.target.value)}
    >
      <option value="">All types</option>
      {all.map((k) => (
        <option value={k} key={k}>
          {names[k]}
        </option>
      ))}
    </Select>
  );
  const grouped = new Map<string, Entry[]>();
  for (const row of list.slice(0, size)) {
    const date = day || row.day;
    if (!grouped.has(date)) grouped.set(date, []);
    grouped.get(date)!.push(row);
  }
  return (
    <section className="panel log">
      <div className="panel-head">
        <h2>
          {day
            ? today
              ? "Today’s activity"
              : dayLabel(day) + " activity"
            : health
              ? "Health records"
              : "All activity"}
        </h2>
        {day ? (
          selector
        ) : (
          <span className="count">
            {list.length} {list.length === 1 ? "entry" : "entries"}
          </span>
        )}
      </div>
      {!day && (
        <div className="filters">
          <input
            type="search"
            placeholder="Search entries"
            aria-label="Search entries"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {selector}
          <Select
            aria-label="Caregiver"
            value={who}
            onChange={(e) => setWho(e.target.value)}
          >
            <option value="">Both caregivers</option>
            {carers.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
          <input
            type="date"
            aria-label="Filter by day"
            max={local(now).day}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
      )}
      {Array.from(grouped.entries()).map(([d, items]) => (
        <div key={d}>
          {!day && <h3 className="group-title">{dayLabel(d, true, true)}</h3>}
          {items.map((e) => (
            <EventRow key={e.id} event={e} edit={edit} now={now} />
          ))}
        </div>
      ))}
      {!list.length && (
        <div className="empty">
          <BookOpen size={30} />
          <strong>
            {filter || date || query || who
              ? "No matching entries"
              : "Nothing logged yet"}
          </strong>
          {filter || date || query || who ? (
            <button
              className="link"
              onClick={() => {
                setFilter("");
                setQuery("");
                setDate("");
                setWho("");
              }}
            >
              Clear filters
            </button>
          ) : (
            <button className="link" onClick={add}>
              <Plus size={17} />
              Log activity
            </button>
          )}
        </div>
      )}
      {list.length > size && (
        <button className="link load" onClick={() => setSize(size + 50)}>
          Show more entries
        </button>
      )}
    </section>
  );
}
export function Tasks({
  tasks,
  now,
  open,
  check,
  compact = false,
}: {
  tasks: Task[];
  now: number;
  open: (t: Task) => void;
  check: Open;
  compact?: boolean;
}) {
  const current = local(now);
  return (
    <div className={"tasks " + (compact ? "compact" : "")}>
      {tasks.map((t, i) => {
        const d = local(t.at),
          diff = Math.ceil((t.at - now) / 60000),
          due = !t.rest && !t.done && diff <= 0;
        const when = t.done
          ? "Done"
          : t.rest
            ? "On waking"
            : due && t.kind === "potty" && !t.slot
              ? "Now"
              : diff > 0 && diff <= 60 && compact
                ? "In " + mins(diff)
                : (d.day !== current.day ? dayLabel(d.day) + " · " : "") +
                  clock(d.time);
        const reminder = t.kind === "reminder";
        return (
          <div
            className={"task " + (t.done ? "done" : "")}
            key={t.item?.id || t.title + t.at + i}
          >
            <button onClick={() => open(t)} className="task-main">
              <span className={"tile " + t.kind}>
                <Icon kind={t.kind} />
              </span>
              <span className="description">
                <strong>{t.title}</strong>
                <span>{t.hint}</span>
              </span>
              <span className={"due " + (due ? "urgent" : "")}>
                {t.done && <Check size={14} />}
                {when}
              </span>
            </button>
            {reminder ? (
              <button
                className="small-action"
                aria-label={t.done ? "Reopen reminder" : "Complete reminder"}
                onClick={() => check(t.item!)}
              >
                {t.done ? <Check size={17} /> : <Square size={17} />}
              </button>
            ) : (
              <button
                className="small-action"
                aria-label={(t.done ? "View " : "Log ") + t.title}
                onClick={() => open(t)}
              >
                {t.done ? <ChevronRight size={18} /> : <Plus size={18} />}
              </button>
            )}
          </div>
        );
      })}
      {!tasks.length && (
        <div className="empty">
          <Check size={24} />
          <strong>All caught up</strong>
        </div>
      )}
    </div>
  );
}
export function Totals({
  entries,
  day,
  now,
}: {
  entries: Entry[];
  day: string;
  now: number;
}) {
  const stats = dayStats(entries, day, now);
  stats.potty = entries.filter(
    (e) => e.day === day && e.kind === "potty",
  ).length;
  const bins = ["meal", "potty", "accident", "sleep"] as const;
  return (
    <section className="panel totals">
      <h2>Daily totals</h2>
      <div className="numbers">
        {bins.map((k, i) => (
          <div key={k}>
            <strong>{k === "sleep" ? mins(stats[k]) : stats[k]}</strong>
            <small>{["Meals", "Potty trips", "Accidents", "Sleep"][i]}</small>
          </div>
        ))}
      </div>
    </section>
  );
}
const labels = {
  meal: "Meals",
  potty: "Successful potty trips",
  accident: "Accidents",
  sleep: "Sleep",
  crate: "Crate / pen time",
  walk: "Walk time",
  training: "Training sessions",
  weight: "Weight",
};
export function Trends({ entries, now }: { entries: Entry[]; now: number }) {
  const [metric, change] = useState<keyof typeof labels>("potty");
  const [period, range] = useState(7),
    [offset, setOffset] = useState(0),
    [selected, select] = useState<number | null>(null);
  const day = local(now).day;
  const series = useMemo(
    () =>
      Array.from({ length: period }, (_, i) => {
        const d = nextDay(day, i + 1 - period - offset);
        return { day: d, ...dayStats(entries, d, now) };
      }),
    [entries, period, day, offset, Math.floor(now / 60000)],
  );
  const max = Math.max(1, ...series.map((s) => s[metric]));
  const isTime = ["sleep", "crate", "walk"].includes(metric);
  const format = (n: number) =>
    isTime ? mins(n) : metric === "weight" ? (n ? n + " lb" : "—") : String(n);
  const filtered = entries.filter(
    (e) => e.day >= series[0].day && e.day <= series.at(-1)!.day,
  );
  const total =
    metric === "weight"
      ? filtered.find((e) => e.kind === "weight")?.amount || 0
      : series.reduce((sum, d) => sum + d[metric], 0);
  const wins = filtered.filter(successful).length,
    accidents = filtered.filter((e) => e.kind === "accident").length;
  const commands = new Map<
    string,
    { sessions: number; tries: number; wins: number }
  >();
  for (const e of filtered.filter((e) => e.kind === "training")) {
    const name = e.detail?.trim().toLowerCase() || "Other",
      c = commands.get(name) || { sessions: 0, tries: 0, wins: 0 };
    commands.set(name, {
      sessions: c.sessions + 1,
      tries: c.tries + (e.tries || 0),
      wins: c.wins + (e.successes || 0),
    });
  }
  const which = selected === null ? null : series[selected];
  return (
    <>
      <section className="panel trends">
        <div className="panel-head">
          <h2>Care trends</h2>
          <div className="row">
            <Select
              aria-label="Metric"
              value={metric}
              onChange={(e) => change(e.target.value as keyof typeof labels)}
            >
              {Object.entries(labels).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Range"
              value={period}
              onChange={(e) => {
                range(+e.target.value);
                setOffset(0);
                select(null);
              }}
            >
              {[7, 14, 30].map((n) => (
                <option key={n} value={n}>
                  {n} days
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div className="total-trend">
          <span>
            <b>{format(which ? which[metric] : total)}</b>{" "}
            {(which ? which[metric] : total) === 1
              ? labels[metric].toLowerCase().replace(/s$/, "")
              : labels[metric].toLowerCase()}{" "}
            {which
              ? "on " + dayLabel(which.day)
              : metric === "weight"
                ? "· last in period"
                : "· total"}
          </span>
          {which && (
            <button className="link" onClick={() => select(null)}>
              Show total
            </button>
          )}
        </div>
        <div className={"chart bars" + period}>
          {series.map((s, i) => (
            <button
              key={s.day}
              aria-pressed={i === selected}
              onClick={() => select(i === selected ? null : i)}
              title={dayLabel(s.day) + ": " + format(s[metric])}
              aria-label={dayLabel(s.day) + ", " + format(s[metric])}
            >
              <span
                className="bar"
                style={{
                  height: (s[metric] / max) * 80 + "%",
                  background: s[metric] ? undefined : "#f5eae2",
                }}
              >
                {period === 7 && <strong>{format(s[metric])}</strong>}
              </span>
              <small>
                {period === 7
                  ? new Date(s.day + "T12:00Z").toLocaleDateString("en-US", {
                      weekday: "short",
                      timeZone: "UTC",
                    })
                  : i % Math.ceil(period / 7) === 0
                    ? s.day.slice(-2)
                    : ""}
              </small>
            </button>
          ))}
        </div>
        <div className="period">
          <button
            disabled={series[0].day <= birthday}
            onClick={() => {
              setOffset(offset + period);
              select(null);
            }}
          >
            Earlier
          </button>
          <strong>
            {dayLabel(series[0].day)} – {dayLabel(series.at(-1)!.day)}
          </strong>
          <button
            disabled={!offset}
            onClick={() => {
              setOffset(offset - period);
              select(null);
            }}
          >
            Later
          </button>
        </div>
        <small>
          Based on logged entries only. Missing days have no recorded activity.
          Untimed observations without a duration don’t add minutes.
        </small>
      </section>
      <div className="columns">
        <section className="panel detail-panel">
          <h2>Command practice</h2>
          {commands.size ? (
            Array.from(commands.entries()).map(([name, c]) => (
              <div className="stat" key={name}>
                <strong>{name[0].toUpperCase() + name.slice(1)}</strong>
                <span>
                  {c.sessions} {c.sessions === 1 ? "session" : "sessions"}
                  {c.tries
                    ? " · " + c.wins + "/" + c.tries + " successful"
                    : ""}
                </span>
              </div>
            ))
          ) : (
            <p>No training sessions recorded in this period.</p>
          )}
        </section>
        <section className="panel detail-panel">
          <h2>Potty progress</h2>
          <div className="total-trend">
            <span>
              <b>
                {wins + accidents
                  ? Math.round((wins / (wins + accidents)) * 100) + "%"
                  : "—"}
              </b>{" "}
              successful
            </span>
          </div>
          <p>
            {wins} successful {wins === 1 ? "trip" : "trips"} · {accidents}{" "}
            {accidents === 1 ? "accident" : "accidents"}
          </p>
          <small>
            Only confirmed trips outside or on the pad count as successful.
          </small>
        </section>
      </div>
    </>
  );
}
