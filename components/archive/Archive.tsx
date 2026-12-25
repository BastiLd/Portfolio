"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AudioEngine } from "@/lib/audio";
import { BAYS, LAST, bannerOf, bayOfSlug, categoryAt } from "@/lib/archive/layout";
import { CATEGORIES, PROJECTS, type CategoryId, type Project } from "@/lib/archive/projects";
import { WORLDS } from "@/lib/archive/worlds";
import type { Nav, Shown } from "./Scene";

const Scene = dynamic(() => import("./Scene"), { ssr: false });
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const START = 1; // erste Nische nach dem ersten Banner

const hasWebGL = () => {
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
};

const cat = (id: CategoryId) => CATEGORIES.find((c) => c.id === id)!;

function Links({ p }: { p: Project }) {
  if (!p.live && !p.repo) return null;
  return (
    <p className="ar-links">
      {p.live && <a href={p.live} target="_blank" rel="noreferrer">Live ansehen</a>}
      {p.repo && <a href={p.repo} target="_blank" rel="noreferrer">Code auf GitHub</a>}
    </p>
  );
}

export default function Archive({ font }: { font: string }) {
  const nav = useRef<Nav>({ u: START, vel: 0, target: START, idle: 1 });
  const audio = useRef<AudioEngine | null>(null);
  const indexRef = useRef<HTMLDialogElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const [mode, setMode] = useState<"wait" | "3d" | "list">("wait");
  const [fontReady, setFontReady] = useState(false);
  const [calm, setCalm] = useState(false);
  const [shot, setShot] = useState(false);
  const [intro, setIntro] = useState(true);
  const [focus, setFocus] = useState(START);
  const [shown, setShown] = useState<Shown | null>(null);
  const [sharp, setSharp] = useState(false);
  const [sound, setSound] = useState(false);
  const [query, setQuery] = useState("");
  const pending = useRef<number | null>(null);
  const shownRef = useRef<Shown | null>(null);
  shownRef.current = shown;

  // ---------------------------------------------------------------- Projekt öffnen und schließen
  const openBay = useCallback((bay: number) => {
    const project = BAYS[bay]?.project;
    if (!project) return;
    const cur = shownRef.current;
    if (cur?.bay === bay && cur.open) return;
    setIntro(false);
    setSharp(false);
    nav.current.target = bay;
    nav.current.idle = 1;
    // Erst hinlaufen (und ein altes Projekt zurückbringen), dann öffnen
    pending.current = bay;
    if (cur) setShown({ ...cur, open: false });
    else if (Math.abs(nav.current.u - bay) < 0.6) {
      pending.current = null;
      setShown({ project, bay, open: true });
    }
  }, []);
  const close = useCallback(() => {
    pending.current = null;
    setShown((s) => (s ? { ...s, open: false } : s));
  }, []);
  const tryPending = useCallback(() => {
    const bay = pending.current;
    if (bay === null || shownRef.current || Math.abs(nav.current.u - bay) > 0.6) return;
    pending.current = null;
    setShown({ project: BAYS[bay].project!, bay, open: true });
  }, []);
  const onGone = useCallback(() => {
    shownRef.current = null;
    setShown(null);
    tryPending();
  }, [tryPending]);
  const onFocus = useCallback(
    (i: number) => {
      setFocus(i);
      queueMicrotask(tryPending);
    },
    [tryPending],
  );

  const go = useCallback(
    (bay: number) => {
      close();
      setIntro(false);
      nav.current.target = Math.min(LAST, Math.max(0, bay));
      nav.current.idle = 1;
    },
    [close],
  );
  const onPick = useCallback(
    (bay: number) => {
      if (shownRef.current?.open) return close();
      if (bay === Math.round(nav.current.u) && BAYS[bay].project) openBay(bay);
      else go(bay);
    },
    [close, go, openBay],
  );
  const onIntroDone = useCallback(() => setIntro(false), []);
  const onStep = useCallback(() => audio.current?.step(), []);

  // ---------------------------------------------------------------- Start
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const isShot = q.has("shot");
    setShot(isShot);
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const upd = () => setCalm(mq.matches);
    upd();
    mq.addEventListener("change", upd);
    if (mq.matches || (isShot && q.get("shot") !== "intro")) setIntro(false);
    const slug = decodeURIComponent(location.hash.slice(1));
    const bay = bayOfSlug.get(slug);
    if (bay !== undefined) {
      nav.current.u = nav.current.target = bay;
      setFocus(bay);
      setIntro(false);
      pending.current = bay;
    }
    // Schilder werden auf Canvas gezeichnet, dafür muss die Schrift geladen sein
    document.fonts.load(`40px ${font}`, "Aäöüß").catch(() => {}).finally(() => setFontReady(true));
    setMode(hasWebGL() ? "3d" : "list");
    return () => mq.removeEventListener("change", upd);
  }, [font]);
  useEffect(() => () => audio.current?.stop(), []);

  // Adresse zeigt immer auf das offene Projekt, damit man es verlinken kann
  useEffect(() => {
    if (mode === "wait" || pending.current !== null) return;
    history.replaceState(null, "", shown?.open ? `#${shown.project.slug}` : location.pathname + location.search);
  }, [shown, mode]);
  useEffect(() => {
    if (shown?.open) {
      audio.current?.brickify();
      sheetRef.current?.focus({ preventScroll: true });
    } else if (shown) audio.current?.shatter();
  }, [shown]);

  // ---------------------------------------------------------------- Rad, Ziehen, Tasten
  const surface = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = surface.current;
    if (!el || mode !== "3d") return;
    const push = (d: number) => {
      const n = nav.current;
      if (shownRef.current?.open) return;
      setIntro(false);
      n.target = Math.min(LAST, Math.max(0, n.target + d));
      n.idle = 0;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      push(Math.max(-3, Math.min(3, (d * (e.deltaMode === 1 ? 30 : 1)) / 150)));
    };
    let drag: { id: number; x: number; y: number } | null = null;
    const down = (e: PointerEvent) => (drag = { id: e.pointerId, x: e.clientX, y: e.clientY });
    const move = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = drag.x - e.clientX;
      const dy = e.clientY - drag.y;
      push((Math.abs(dx) > Math.abs(dy) ? dx : dy) / Math.max(120, Math.min(230, innerWidth * 0.22)));
      drag.x = e.clientX;
      drag.y = e.clientY;
    };
    const up = () => (drag = null);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("pointerdown", down);
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    return () => {
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("pointerdown", down);
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
    };
  }, [mode]);

  const stepProject = useCallback(
    (d: number) => {
      const cur = shownRef.current;
      let i = Math.round(cur ? cur.bay : nav.current.target) + d;
      if (cur?.open) {
        while (BAYS[i] && !BAYS[i].project) i += d;
        if (BAYS[i]) openBay(i);
      } else go(i);
    },
    [go, openBay],
  );
  useEffect(() => {
    if (mode !== "3d") return;
    const key = (e: KeyboardEvent) => {
      if (indexRef.current?.open || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key;
      const onControl = (e.target as HTMLElement).closest("button, a, input");
      if (k === "ArrowRight" || k === "ArrowUp") stepProject(1);
      else if (k === "ArrowLeft" || k === "ArrowDown") stepProject(-1);
      else if (k === "Escape") close();
      else if (k === "Enter" && !onControl) openBay(Math.round(nav.current.u));
      else return;
      e.preventDefault();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [mode, stepProject, close, openBay]);

  const toggleSound = async () => {
    if (sound) {
      audio.current?.stop();
      audio.current = null;
      return setSound(false);
    }
    audio.current = new AudioEngine();
    setSound(true);
    await audio.current.start();
    audio.current.setSection("intro");
  };

  // ---------------------------------------------------------------- Verzeichnis
  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CATEGORIES.map((c) => ({
      c,
      list: PROJECTS.filter((p) => p.category === c.id && (!q || `${p.name} ${p.what} ${p.tech.join(" ")}`.toLowerCase().includes(q))),
    })).filter((g) => g.list.length);
  }, [query]);
  const pickFromIndex = (p: Project) => {
    indexRef.current?.close();
    openBay(bayOfSlug.get(p.slug)!);
  };
  const directory = (
    <>
      <div className="ar-index-head">
        <h2>Verzeichnis</h2>
        <label>
          <span>Suchen</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, Thema oder Technik" />
        </label>
      </div>
      {found.length === 0 && <p className="ar-none">Dazu steht nichts im Archiv. Versuch es mit einem kürzeren Wort.</p>}
      {found.map(({ c, list }) => (
        <section key={c.id}>
          <h3>{c.label}</h3>
          <ul>
            {list.map((p) => (
              <li key={p.slug}>
                {mode === "3d" ? (
                  <button className="ar-entry" onClick={() => pickFromIndex(p)}>{p.name}</button>
                ) : (
                  <strong className="ar-entry">{p.name}</strong>
                )}
                {p.category !== "closed" && <p>{p.what}</p>}
                {mode !== "3d" && <Links p={p} />}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );

  if (mode === "list") return <div className="ar-list"><h1>Archiv</h1><a href={`${BASE}/`}>Zurück zu Akt 1</a>{directory}</div>;

  const bay = BAYS[focus];
  const here = bay.project;
  const active = categoryAt(focus);
  const opened = shown?.open ? shown.project : null;
  const world = opened ? WORLDS[opened.world] : null;

  return (
    <div className={`ar ${opened ? "is-open" : ""} ${intro ? "is-intro" : ""}`}>
      <div className="ar-surface" ref={surface}>
        {mode === "3d" && fontReady && (
          <Scene
            nav={nav} font={font} shown={shown} sharp={sharp} calm={calm} intro={intro} shot={shot}
            onIntroDone={onIntroDone} onFocus={onFocus} onPick={onPick} onGone={onGone} onStep={onStep}
          />
        )}
      </div>

      <header className="ar-top">
        <h1>Archiv</h1>
        <nav aria-label="Archiv">
          <button onClick={() => indexRef.current?.showModal()}>Verzeichnis</button>
          <button onClick={toggleSound} aria-pressed={sound}>{sound ? "Ton aus" : "Ton an"}</button>
          <a href={`${BASE}/`}>Akt 1</a>
        </nav>
      </header>

      {intro && mode === "3d" && <button className="ar-skip" onClick={() => setIntro(false)}>Überspringen</button>}

      <nav className="ar-floors" aria-label="Abteilungen">
        {[...CATEGORIES].reverse().map((c) => (
          <button key={c.id} aria-current={c.id === active || undefined} onClick={() => go(bannerOf.get(c.id)!)}>
            {c.short}
          </button>
        ))}
      </nav>

      {!opened && !intro && (
        <div className="ar-label" aria-live="polite">
          <div key={focus}>
            <h2>{here ? here.name : cat(bay.banner!).label}</h2>
            <p>{here ? here.what : cat(bay.banner!).note}</p>
          </div>
          <div className="ar-actions">
            <button onClick={() => stepProject(-1)} disabled={focus === 0} aria-label="Eine Nische zurück">←</button>
            {here ? (
              <button className="ar-main" onClick={() => openBay(focus)}>{here.category === "closed" ? "Anklopfen" : "Herausholen"}</button>
            ) : (
              <button className="ar-main" onClick={() => go(focus + 1)}>Hineingehen</button>
            )}
            <button onClick={() => stepProject(1)} disabled={focus === LAST} aria-label="Eine Nische weiter">→</button>
          </div>
        </div>
      )}

      {opened && (
        <article className="ar-sheet" ref={sheetRef} tabIndex={-1} aria-label={opened.name} key={opened.slug}>
          <div className="ar-scroll">
            <h2>{opened.name}</h2>
            <p className="ar-what">{opened.what}</p>
            <dl>
              <div><dt>Stand</dt><dd>{opened.state}</dd></div>
              {opened.tech.length > 0 && <div><dt>Gebaut mit</dt><dd>{opened.tech.join(", ")}</dd></div>}
              <div><dt>Herkunft</dt><dd>Akt {world!.act}, {world!.name}</dd></div>
            </dl>
            <Links p={opened} />
          </div>
          <div className="ar-actions">
            <button onClick={() => stepProject(-1)} aria-label="Voriges Projekt">←</button>
            <button className="ar-main" onClick={close}>Zurückstellen</button>
            <button onClick={() => stepProject(1)} aria-label="Nächstes Projekt">→</button>
            {opened.image && <button onClick={() => setSharp((v) => !v)} aria-pressed={sharp}>{sharp ? "Als Steine" : "Scharf stellen"}</button>}
          </div>
        </article>
      )}

      <dialog ref={indexRef} className="ar-index" aria-label="Verzeichnis" onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
        <div className="ar-index-body">
          <button className="ar-close" onClick={() => indexRef.current?.close()}>Schließen</button>
          {directory}
        </div>
      </dialog>
    </div>
  );
}
