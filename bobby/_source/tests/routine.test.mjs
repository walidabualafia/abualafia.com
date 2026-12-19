import test from "node:test";
import assert from "node:assert/strict";
import {
  age,
  blank,
  instant,
  local,
  routine,
  makePlan,
  upcoming,
  dayStats,
  minutesOn,
} from "../src/lib/care.ts";

const date = "2026-12-18";
const at = (t) => instant(date, t);
const now = at("14:00");
const entry = (kind, time, extra = {}) => ({
  ...blank(kind, "Partner", date, at(time), routine),
  ...extra,
});
const prompt = (events) =>
  makePlan(events, routine, now).find((x) => x.kind === "potty" && !x.slot);
test("age, Central time, and calendar changes", () => {
  assert.equal(age(date), "10 weeks, 6 days old");
  assert.equal(local(Date.parse("2026-12-19T01:05:00Z")).day, date);
  assert.equal(local(Date.parse("2027-07-23T16:05:00Z")).time, "11:05");
  assert.equal(
    instant("2027-03-15", "00:00") - instant("2027-03-14", "00:00"),
    23 * 3600000,
  );
});
test("sleep pauses a prompt, and waking brings it forward", () => {
  const sleep = entry("sleep", "13:17", { active: true });
  assert.equal(prompt([sleep]).rest, true);
  assert.equal(
    prompt([{ ...sleep, active: false, duration: 41 }]).at,
    at("13:58"),
  );
});
test("empty trip, completed trip, meal and historical note", () => {
  const meal = entry("meal", "13:57");
  assert.equal(prompt([meal]).at, at("14:12"));
  assert.equal(
    prompt([entry("potty", "13:59", { result: "No luck" })]).at,
    at("14:09"),
  );
  assert.equal(prompt([meal, entry("potty", "13:59")]).at, at("15:29"));
  assert.equal(
    prompt([entry("potty", "05:00", { day: "2026-12-14" }), meal]).at,
    at("14:12"),
  );
  assert.equal(
    prompt([entry("potty", "05:00", { day: "2026-12-14" })]).at,
    now,
  );
});
test("sleep crossing midnight divides minutes between days", () => {
  const nap = entry("sleep", "23:43", { duration: 60, day: "2026-12-17" });
  assert.equal(minutesOn(nap, nap.day, now), 17);
  assert.equal(dayStats([nap], date, now).sleep, 43);
});
test("unconfirmed trips and general notes do not count toward success or sleep minutes", () => {
  const rows = [
    entry("potty", "13:59", { result: "Unknown" }),
    entry("potty", "03:00", { place: "Unspecified" }),
    entry("sleep", "12:40", { time: "", note: "40–60 min stretches" }),
  ];
  assert.equal(dayStats(rows, date, now).potty, 0);
  assert.equal(dayStats(rows, date, now).sleep, 0);
});
test("a later meal keeps earlier unscheduled slots out of Up next", () => {
  const meal = entry("meal", "12:02");
  const plan = makePlan([meal], routine, now);
  assert.equal(plan.find((t) => t.title === "Lunch").done, true);
  assert.equal(
    upcoming(plan, now).find((t) => t.kind === "meal").at,
    at("15:30"),
  );
});
test("caregiver reminder is shared, completing it clears Up next", () => {
  const task = entry("reminder", "12:30", {
    assigned: "Me",
    detail: "Vet follow-up",
  });
  assert.equal(
    upcoming(makePlan([task], routine, now), now)[0].title,
    "Vet follow-up",
  );
  assert.ok(
    !upcoming(makePlan([{ ...task, done: true }], routine, now), now).some(
      (t) => t.kind === "reminder",
    ),
  );
});
test("a different command leaves the focus command open", () => {
  const plan = makePlan(
    [entry("training", "13:00", { detail: "Recall" })],
    routine,
    now,
  );
  assert.equal(plan.find((t) => t.kind === "training").done, false);
});
