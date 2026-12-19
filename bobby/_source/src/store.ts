import type { Item } from "./lib/care";

export type Row = Item & { deleted?: boolean };
export type Profile = { carers: string[]; birthday: string; clinic: string };
export type Snapshot = {
  items: Row[];
  cursor: number;
  person: string;
  profile: Profile;
};
export type Journal = {
  first: Snapshot;
  cloud: boolean;
  sync: (since: number, item?: Item, remove?: boolean) => Promise<Snapshot>;
};
export const savedKey = "bobby.access.v1";

export class AccessError extends Error {}
export const denied =
  "This caregiver key could not open the journal. Check the key or request a new one.";
const errors: Record<string, string> = {
  changed:
    "This entry changed on another device. Reopen the entry to review the latest version.",
  timer:
    "That timer is already running. Close this form to use the existing timer.",
  invalid: "Please check the entry before saving.",
};
export function parseKey(s: string) {
  const key = s.replace(/\s/g, "");
  if (!/^[a-f0-9]{64}$/.test(key))
    throw new AccessError(
      "Paste the full 64-character key or choose your caregiver key file.",
    );
  return { key };
}
export async function connect(key: string): Promise<Journal> {
  const code = parseKey(key).key;
  const endpoint =
    "https://ndolrxpbchlixntupqlz.supabase.co/rest/v1/rpc/bobby_sync";
  const api = "sb_publishable_2Lag6BCfnUD8C8iZRzndUA_M9yPhpRV";
  const sync = async (
    since: number,
    item?: Item,
    remove?: boolean,
  ): Promise<Snapshot> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        signal: controller.signal,
        cache: "no-store",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        redirect: "error",
        headers: { apikey: api, "Content-Type": "application/json" },
        body: JSON.stringify({
          access_code: code,
          since_rev: since,
          change_item: item || null,
          remove_item: !!remove,
        }),
      });
      if (response.status === 401 || response.status === 403)
        throw new AccessError(denied);
      if (response.status === 404)
        throw new Error(
          "The shared database isn’t configured. Check the project and database setup.",
        );
      if (!response.ok)
        throw new Error(
          "Could not reach the shared journal. Retry in a moment.",
        );
      const result = (await response.json()) as Snapshot & { error?: string };
      if (result.error === "denied") throw new AccessError(denied);
      if (result.error)
        throw new Error(errors[result.error] || "Could not save this change.");
      if (
        !result.profile?.carers?.includes(result.person) ||
        !result.profile?.birthday ||
        !Array.isArray(result.items) ||
        !Number.isInteger(result.cursor)
      )
        throw new Error("The journal is not set up yet.");
      return result;
    } catch (e) {
      if (e instanceof TypeError || controller.signal.aborted)
        throw new Error(
          "Connection lost. Reconnect to sync and save your changes.",
        );
      throw e;
    } finally {
      clearTimeout(timer);
    }
  };
  return { cloud: true, first: await sync(0), sync };
}
