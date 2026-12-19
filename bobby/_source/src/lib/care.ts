export let birthday = "2026-10-03";
export let carers = ["Me", "Partner"];
export let clinic = "";
export function setProfile(profile: {
  birthday: string;
  carers: string[];
  clinic: string;
}) {
  birthday = profile.birthday;
  carers = profile.carers;
  clinic = profile.clinic;
}
export const kinds = [
  "meal",
  "potty",
  "accident",
  "crate",
  "sleep",
  "walk",
  "training",
  "symptom",
  "vet",
  "weight",
  "note",
  "reminder",
] as const;
export type Kind = (typeof kinds)[number];
export type Person = string;
export const names: Record<Kind, string> = {
  meal: "Meal",
  potty: "Potty",
  accident: "Accident",
  crate: "Crate / Pen",
  sleep: "Sleep",
  walk: "Walk",
  training: "Training",
  symptom: "Symptom",
  vet: "Vet note",
  weight: "Weight",
  note: "Note",
  reminder: "Reminder",
};
export const healthKinds: Kind[] = ["symptom", "vet", "weight"];
export const timers: Kind[] = ["sleep", "crate", "walk"];
export const quick: Kind[] = [
  "meal",
  "potty",
  "accident",
  "crate",
  "sleep",
  "walk",
  "training",
  "symptom",
];
export type Entry = {
  id: string;
  version: number;
  slot?: string;
  by: Person;
  day: string;
  time: string;
  kind: Kind;
  note: string;
  detail?: string;
  amount?: number;
  place?: string;
  result?: string;
  duration?: number;
  active?: boolean;
  successes?: number;
  tries?: number;
  assigned?: Person | "Either";
  done?: boolean;
  completedOn?: string;
  imported?: boolean;
};
export type Routine = {
  id: "routine";
  version: number;
  meals: string[];
  food: string;
  gap: number;
  after: number;
  train: string;
  walk: string;
  bed: string;
  command: string;
};
export type Item = Routine | Entry;
export const routine: Routine = {
  id: "routine",
  version: 0,
  meals: ["09:15", "12:00", "15:30", "18:30"],
  food: "",
  gap: 90,
  after: 15,
  train: "16:00",
  walk: "17:30",
  bed: "21:30",
  command: "Sit",
};
const formatter = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Chicago",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export function local(stamp: number) {
  const [day, time] = formatter.format(stamp).split(" ");
  return { day, time };
}
export function instant(day: string, time: string) {
  const wall = Date.parse(day + "T" + (time || "00:00") + ":00Z");
  let at = wall + 6 * 3600000;
  for (let i = 0; i < 2; i++) {
    const l = local(at);
    const diff = wall - Date.parse(l.day + "T" + l.time + ":00Z");
    if (!diff) break;
    at += diff;
  }
  return at;
}
export function nextDay(day: string, n = 1) {
  return new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
}
export function dayLabel(day: string, long = false, year = false) {
  return new Date(day + "T12:00Z").toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: long ? "long" : "short",
    day: "numeric",
    weekday: long ? "long" : undefined,
    year: year ? "numeric" : undefined,
  });
}
export function age(day: string) {
  const days = Math.max(
    0,
    Math.round((Date.parse(day) - Date.parse(birthday)) / 86400000),
  );
  if (days < 126)
    return (
      Math.floor(days / 7) +
      " weeks" +
      (days % 7
        ? ", " + (days % 7) + (days % 7 === 1 ? " day" : " days")
        : "") +
      " old"
    );
  const d = new Date(day),
    b = new Date(birthday),
    m =
      (d.getUTCFullYear() - b.getUTCFullYear()) * 12 +
      d.getUTCMonth() -
      b.getUTCMonth() -
      (d.getUTCDate() < b.getUTCDate() ? 1 : 0);
  return m < 24 ? m + " months old" : Math.floor(m / 12) + " years old";
}
export function clock(time: string) {
  if (!time) return "Time unknown";
  const [h, m] = time.split(":");
  return (+h % 12 || 12) + ":" + m + " " + (+h >= 12 ? "PM" : "AM");
}
export function mins(n: number) {
  n = Math.max(0, Math.round(n));
  return n >= 60
    ? Math.floor(n / 60) + "h" + (n % 60 ? " " + (n % 60) + "m" : "")
    : n + " min";
}
export const start = (e: Entry) => instant(e.day, e.time);
export const elapsed = (e: Entry, now: number) =>
  e.active
    ? Math.max(0, Math.floor((now - start(e)) / 60000))
    : e.duration || 0;
export function minutesOn(e: Entry, day: string, now: number) {
  if (!e.active && !e.duration) return 0;
  if (!e.time) return e.day === day ? e.duration || 0 : 0;
  const first = start(e),
    last = e.active ? now : first + (e.duration || 0) * 60000;
  return Math.max(
    0,
    Math.floor(
      (Math.min(last, instant(nextDay(day), "")) -
        Math.max(first, instant(day, ""))) /
        60000,
    ),
  );
}
export const isActivity = (e: Entry) => e.kind !== "reminder";
export const onDay = (e: Entry, day: string, now: number) =>
  e.day === day || (e.day < day && (e.active || minutesOn(e, day, now) > 0));
export const successful = (e: Entry) =>
  e.kind === "potty" &&
  e.place !== "Unspecified" &&
  ["Pee", "Poop", "Both"].includes(e.result || "");
export const sortRecent = (a: Entry, b: Entry) =>
  (b.day + b.time).localeCompare(a.day + a.time);
export function label(e: Entry) {
  switch (e.kind) {
    case "potty":
      return e.place === "Outside"
        ? "Outdoor potty"
        : e.place === "Pad"
          ? "Potty pad"
          : "Potty trip";
    case "crate":
      return (e.place || "Crate") + " time";
    case "training":
      return e.detail || "Training";
    case "vet":
      return e.detail || "Vet note";
    case "symptom":
      return e.detail || "Symptom";
    case "reminder":
      return e.detail || "Reminder";
    case "weight":
      return "Weight · " + e.amount + " lb";
    case "note":
      return e.detail || "Care note";
    case "sleep":
      return e.detail || "Sleep";
    default:
      return names[e.kind];
  }
}
export function sub(e: Entry, now: number) {
  const bits: (string | undefined | false)[] = [];
  if (e.kind === "meal") bits.push(e.amount ? e.amount + " g" : "", e.detail);
  if (e.kind === "potty" || e.kind === "accident")
    bits.push(
      e.result === "Unknown" ? "Outcome unknown" : e.result,
      e.kind === "accident" && e.place,
    );
  if (e.kind === "training")
    bits.push(
      e.tries
        ? String(e.successes || 0) + " of " + e.tries + " successful"
        : e.result,
    );
  if (e.kind === "symptom" || e.kind === "vet") bits.push(e.result);
  if (e.kind === "reminder")
    bits.push(e.assigned === "Either" ? "Either of you" : e.assigned);
  if (e.active || e.duration)
    bits.push(mins(elapsed(e, now)), e.active && "In progress");
  if (e.note) bits.push(e.note);
  return bits.filter(Boolean).join(" · ");
}
export function blank(
  k: Kind,
  by: Person,
  day: string,
  now: number,
  r: Routine,
): Entry {
  const time = local(now).time;
  return {
    id: crypto.randomUUID(),
    version: 0,
    by,
    day,
    time,
    kind: k,
    note: "",
    ...(
      {
        meal: { detail: r.food },
        potty: { place: "Outside", result: "Pee" },
        accident: { result: "Pee", place: "Indoors" },
        sleep: { detail: "Nap" },
        crate: { place: "Crate" },
        training: { detail: r.command, result: "Practiced" },
        vet: { result: "Visit" },
        symptom: { result: "Monitoring" },
        reminder: { assigned: "Either", done: false },
      } as Partial<Record<Kind, Partial<Entry>>>
    )[k],
  };
}
export type Task = {
  kind: Kind;
  title: string;
  hint: string;
  at: number;
  done?: boolean;
  item?: Entry;
  rest?: boolean;
  slot?: string;
};
export function makePlan(entries: Entry[], r: Routine, now: number) {
  const { day } = local(now),
    today = entries.filter((e) => e.day === day),
    tasks: Task[] = [];
  const list = (kind: Kind) => today.filter((e) => e.kind === kind);
  const meals = list("meal").sort(sortRecent).reverse();
  const slots = r.meals.map((x) => ({
    time: x,
    at: instant(day, x),
    event: undefined as Entry | undefined,
  }));
  for (const meal of meals) {
    const available = slots.filter((s) => !s.event);
    if (!available.length) break;
    const best =
      available.find((s) => s.time === meal.slot) ??
      (meal.time
        ? available.sort(
            (a, b) =>
              Math.abs(start(meal) - a.at) - Math.abs(start(meal) - b.at),
          )[0]
        : available[0]);
    best.event = meal;
  }
  slots.forEach(({ time, at, event }, i) =>
    tasks.push({
      kind: "meal",
      title:
        i === 0
          ? "Breakfast"
          : i === slots.length - 1
            ? "Dinner"
            : i === 1
              ? "Lunch"
              : "Afternoon meal",
      at,
      done: !!event,
      item: event,
      slot: time,
      hint: r.food || "Meal",
    }),
  );
  function single(kind: Kind, title: string, time: string, hint: string) {
    if (!time) return;
    const item = list(kind).find(
      (e) =>
        kind !== "training" ||
        e.detail?.trim().toLowerCase() === r.command.trim().toLowerCase(),
    );
    tasks.push({
      kind,
      title,
      at: instant(day, time),
      done: !!item,
      item,
      hint,
      slot: time,
    });
  }
  single("training", "Practice " + r.command, r.train, "Training session");
  single("walk", "Walk", r.walk, "Time outside");
  const sleeping = entries.find((e) => e.kind === "sleep" && e.active);
  const lastPotty = entries
    .filter(
      (e) =>
        (e.kind === "potty" || e.kind === "accident") &&
        e.time &&
        e.result !== "Unknown" &&
        (e.day === day ||
          (e.day === nextDay(day, -1) && now - start(e) < r.gap * 60000)),
    )
    .sort(sortRecent)[0];
  const last = lastPotty ? start(lastPotty) : 0;
  const bedtime = r.bed ? instant(day, r.bed) : 0;
  const lastBreak =
    !!bedtime &&
    !!lastPotty &&
    successful(lastPotty) &&
    (last >= bedtime - 30 * 60000 || lastPotty.slot === r.bed);
  const lastMeal = meals.filter((e) => e.time).at(-1);
  const wake = entries
    .filter((e) => e.kind === "sleep" && !e.active && e.time && e.duration)
    .reduce((n, e) => Math.max(n, start(e) + e.duration! * 60000), 0);
  let at = last ? last + r.gap * 60000 : now;
  let hint = last
    ? (lastPotty?.kind === "accident" ? "Accident at " : "Last trip at ") +
      clock(lastPotty!.time)
    : "No timed trip yet today";
  if (lastPotty && lastPotty.result === "No luck") {
    at = last + 10 * 60000;
    hint = "Try again after an empty trip";
  }
  if (
    lastMeal &&
    start(lastMeal) > last &&
    r.after &&
    (!last || start(lastMeal) + r.after * 60000 < at)
  ) {
    at = start(lastMeal) + r.after * 60000;
    hint = r.after + " min after a meal";
  }
  if (
    wake > last &&
    wake >= instant(day, "") &&
    wake <= now + 60000 &&
    (!lastMeal || wake >= start(lastMeal)) &&
    (!last || wake < at)
  ) {
    at = Math.min(now, wake);
    hint = "After waking up";
  }
  if (sleeping) {
    hint = "After Bobby wakes up";
    at = now;
  }
  const retry = lastPotty?.result === "No luck" && !!bedtime && at >= bedtime;
  if (
    !lastBreak &&
    (retry || !bedtime || sleeping || (at < bedtime && now < bedtime))
  ) {
    tasks.push({
      kind: "potty",
      title: "Potty break",
      hint,
      at,
      rest: !!sleeping,
    });
  }
  if (bedtime && !retry && (!sleeping || now < bedtime))
    tasks.push({
      kind: "potty",
      title: "Bedtime potty",
      at: bedtime,
      hint: "Last trip before bed",
      done: lastBreak,
      item: lastBreak ? lastPotty : undefined,
      slot: r.bed,
    });
  entries
    .filter(
      (e) =>
        e.kind === "reminder" &&
        (!e.done || e.completedOn === day || e.day === day),
    )
    .forEach((e) =>
      tasks.push({
        kind: "reminder",
        title: label(e),
        hint: sub(e, now),
        at: start(e),
        done: e.done,
        item: e,
      }),
    );
  return tasks.sort((a, b) => a.at - b.at);
}
export function upcoming(plan: Task[], now: number) {
  const todo = plan.filter((t) => !t.done);
  const lastMealSlot = Math.max(
    0,
    ...plan.filter((t) => t.kind === "meal" && t.done).map((t) => t.at),
  );
  const meals = todo.filter(
    (t) => t.kind === "meal" && t.at <= now && t.at > lastMealSlot,
  );
  const latest = meals.at(-1);
  const important = (t: Task) =>
    t.at > now
      ? 4
      : t.kind === "reminder"
        ? 0
        : t.kind === "potty"
          ? 1
          : t.kind === "meal"
            ? 2
            : t.at < now - 120 * 60000
              ? 5
              : 3;
  return todo
    .filter(
      (t) =>
        t.kind !== "meal" ||
        (t.at > lastMealSlot && (t.at > now || t === latest)),
    )
    .sort((a, b) => important(a) - important(b) || a.at - b.at);
}
export const dayStats = (events: Entry[], day: string, now: number) => {
  const rows = events.filter((e) => e.day === day);
  const count = (kind: Kind) => rows.filter((e) => e.kind === kind).length;
  const duration = (k: Kind) =>
    events
      .filter(
        (e) =>
          e.kind === k &&
          e.day <= day &&
          (e.day === day || e.active || nextDay(e.day, 2) >= day),
      )
      .reduce((tot, e) => tot + minutesOn(e, day, now), 0);
  return {
    meal: count("meal"),
    potty: rows.filter(successful).length,
    accident: count("accident"),
    sleep: duration("sleep"),
    walk: duration("walk"),
    training: count("training"),
    crate: duration("crate"),
    weight: rows.find((e) => e.kind === "weight")?.amount || 0,
  };
};
