import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { KeyRound, LockKeyhole, Eye, EyeOff, FileKey2 } from "lucide-react";
import {
  connect,
  parseKey,
  savedKey,
  type Journal,
  AccessError,
} from "./store";
import { setProfile } from "./lib/care";
import Tracker from "./app/tracker";

function Root() {
  const [session, setSession] = useState<Journal | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [value, change] = useState("");
  const [show, reveal] = useState(false);
  const [remember, setRemember] = useState(true);
  const file = React.useRef<HTMLInputElement>(null);
  function start(s: Journal) {
    setProfile(s.first.profile);
    setSession(s);
    change("");
    setMessage("");
    reveal(false);
  }
  function lock(text = "") {
    localStorage.removeItem(savedKey);
    sessionStorage.removeItem(savedKey);
    setSession(null);
    change("");
    setMessage(text);
    history.replaceState(null, "", location.pathname);
  }
  async function login(v: string, persist: boolean) {
    if (pending) return;
    setPending(true);
    setMessage("");
    try {
      const { key } = parseKey(v);
      const s = await connect(key);
      localStorage.removeItem(savedKey);
      sessionStorage.removeItem(savedKey);
      (persist ? localStorage : sessionStorage).setItem(savedKey, key);
      start(s);
    } catch (err) {
      if (err instanceof AccessError) lock(err.message);
      else
        setMessage(
          err instanceof Error
            ? err.message
            : "Could not open the shared journal.",
        );
    } finally {
      setPending(false);
    }
  }
  useEffect(() => {
    const saved = localStorage.getItem(savedKey),
      temporary = sessionStorage.getItem(savedKey);
    if (saved || temporary) login((saved || temporary)!, !!saved);
    const otherTab = (ev: StorageEvent) => {
      if (ev.key === savedKey && !ev.newValue) lock();
    };
    window.addEventListener("storage", otherTab);
    return () => window.removeEventListener("storage", otherTab);
  }, []);
  if (session)
    return (
      <Tracker
        journal={session}
        exit={(msg = "") => {
          lock(msg);
        }}
      />
    );
  return (
    <main className="signin">
      <section className="welcome">
        <div className="cover">
          <img src="./bobby.webp" alt="Bobby the black pug in a sunny meadow" />
          <div className="welcome-brand">
            <img src="./favicon.svg" alt="" />
            Bobby
          </div>
        </div>
        <div className="welcome-body">
          <h1>Bobby’s care journal</h1>
          <p>Use your caregiver key to see today’s activity and what’s next.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              login(value, remember);
            }}
          >
            <label htmlFor="access">Caregiver key</label>
            <div className="key-field">
              <KeyRound size={20} />
              <input
                id="access"
                autoComplete="current-password"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                required
                type={show ? "text" : "password"}
                placeholder="Paste your private key"
                value={value}
                onChange={(e) => change(e.target.value)}
                disabled={pending}
              />
              <button
                type="button"
                aria-label={show ? "Hide key" : "Show key"}
                onClick={() => reveal(!show)}
              >
                {show ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
            <label className="stay">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              Remember on this device
            </label>
            <button className="btn primary" disabled={pending}>
              <LockKeyhole size={17} />
              {pending ? "Opening journal…" : "Open shared journal"}
            </button>
          </form>
          <input
            hidden
            type="file"
            ref={file}
            aria-label="Choose key file"
            accept=".txt,text/plain"
            onChange={async (e) => {
              const picked = e.target.files?.[0];
              e.target.value = "";
              if (!picked) return;
              if (picked.size > 256) {
                setMessage("Choose the personal caregiver key text file.");
                return;
              }
              try {
                await login(await picked.text(), remember);
              } catch {
                setMessage("Could not read the file. Paste the key instead.");
              }
            }}
          />
          <button
            className="link local-option"
            disabled={pending}
            onClick={() => file.current?.click()}
          >
            <FileKey2 size={17} />
            Open with key file
          </button>
          {message && (
            <p role="alert" className="error">
              {message}
            </p>
          )}
        </div>
      </section>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Root />);
