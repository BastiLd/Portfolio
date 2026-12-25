"use client";
import { useEffect, useRef, useState } from "react";
import type { AudioEngine } from "@/lib/audio";
import { MOODS } from "@/lib/aquarell/base";
import { AquarellMusic } from "@/lib/aquarell/music";
import { AquarellRenderer, AquarellWorld, END, LAND, MOOD_AT } from "@/lib/aquarell/world";
import "./watercolor.css";

const TEXTS = [
  { kicker: "Neugierig", title: "Alles fängt mit einer Idee an.", body: "Websites, Apps, Erweiterungen: Jede davon war am Anfang nur ein Klecks auf einem leeren Blatt." },
  { kicker: "Nachdenklich", title: "Nicht jede wird fertig.", body: "Diese Blätter sind liegen geblieben. Was ich dabei gelernt habe, steckt in allem, was danach kam." },
  { kicker: "Voller Energie", title: "Und dann klappt es.", body: "Der Moment, in dem aus einer Skizze etwas wird, das man wirklich anklicken kann." },
];

type Props = {
  /** false: nur vorbereiten (Shader laden), true: abspielen */
  active: boolean;
  shot: number | null;
  audio: React.RefObject<AudioEngine | null>;
  /** Akt 1 ist komplett verdeckt und darf pausieren */
  onCovered: () => void;
  onRestart: () => void;
};

export default function WatercolorAct({ active, shot, audio, onCovered, onRestart }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<{ world: AquarellWorld; out: AquarellRenderer } | null>(null);
  const music = useRef<AquarellMusic | null>(null);
  const covered = useRef(onCovered);
  covered.current = onCovered;
  const [section, setSection] = useState(-1);
  const [mood, setMood] = useState(0);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);

  // Aufbau: Welt bauen und alle Shader vorab übersetzen, damit der Übergang nicht ruckelt
  useEffect(() => {
    let out: AquarellRenderer | null = null;
    const fit = () => out?.resize(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, 1.5));
    try {
      const world = new AquarellWorld();
      out = new AquarellRenderer(canvas.current!, world);
      engine.current = { world, out };
      fit();
      void out.gl.compileAsync(world.scene, world.camera);
      out.render();
    } catch (e) {
      console.error("Akt 2 konnte nicht starten", e);
      setFailed(true);
      setDone(true);
    }
    addEventListener("resize", fit);
    return () => {
      removeEventListener("resize", fit);
      out?.dispose();
      engine.current = null;
    };
  }, []);

  useEffect(() => {
    const en = engine.current;
    if (!active || !en) return;
    const { world, out } = en;
    const keys = new Set<string>();
    const ptr = { x: 0, y: 0 };
    let raf = 0;
    let last = performance.now();
    let hidden = false;
    let sec = -1;
    let slow = 0;
    let frames = 0;

    world.onEvent = (e) => {
      if (e.type === "mood") {
        setMood(e.index);
        music.current?.setMood(e.index);
      } else if (e.type === "splash") music.current?.splash();
      else if (e.type === "land") music.current?.land();
      else setDone(true);
    };
    const texts = () => {
      // Text jeweils kurz nach dem Stimmungswechsel, vor dem nächsten wieder weg
      const i = [0, 1, 2].findIndex((k) => world.t > (k === 0 ? 7 : MOOD_AT[k] + 1.6) && world.t < (k === 0 ? 14.5 : MOOD_AT[k] + 10.5));
      if (i !== sec) setSection((sec = i));
    };
    const seek = (t: number) => {
      setDone(false);
      world.reset();
      world.steer.set(0, 0);
      while (world.t < t) world.step(1 / 30);
      texts();
      out.render();
    };
    world.reset();

    if (shot !== null) {
      // Prüfmodus: deterministisch vorspulen; __akt2(t) springt ohne Neuladen
      let at = shot;
      (window as unknown as { __akt2: typeof seek }).__akt2 = (t) => seek((at = t));
      const again = () => seek(at);
      again();
      covered.current();
      addEventListener("resize", again);
      return () => removeEventListener("resize", again);
    }

    if (audio.current) {
      music.current = new AquarellMusic(audio.current.ctx, audio.current.master);
      music.current.start();
    }
    // Wer weniger Bewegung möchte, landet direkt am ruhigen Ende
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      while (world.t < END + 3) world.step(1 / 20);
      texts();
    }
    const mv = (e: PointerEvent) => {
      ptr.x = (e.clientX / innerWidth) * 2 - 1;
      ptr.y = 1 - (e.clientY / innerHeight) * 2;
    };
    const kd = (e: KeyboardEvent) => keys.add(e.key.toLowerCase());
    const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    addEventListener("pointermove", mv);
    addEventListener("pointerdown", mv);
    addEventListener("keydown", kd);
    addEventListener("keyup", ku);

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const raw = Math.max(0, (now - last) / 1000); // der erste Zeitstempel kann vor dem Start liegen
      last = now;
      const on = (...k: string[]) => (k.some((x) => keys.has(x)) ? 1 : 0);
      const kx = on("d", "arrowright") - on("a", "arrowleft");
      const ky = on("w", "arrowup") - on("s", "arrowdown");
      if (kx || ky) {
        ptr.x = Math.max(-1, Math.min(1, ptr.x + kx * raw * 2));
        ptr.y = Math.max(-1, Math.min(1, ptr.y + ky * raw * 2));
      }
      world.steer.set(ptr.x, ptr.y);
      world.step(Math.min(raw, 1 / 20));
      out.render();
      texts();
      if (!hidden && world.t > 2.4) {
        hidden = true;
        covered.current();
      }
      // Auflösung stufenweise senken, wenn das Gerät nicht nachkommt
      if (raw < 0.25 && world.t > 2.4) {
        slow += raw;
        if (++frames === 90) {
          if (slow / 90 > 1 / 42 && out.scale > 0.5) {
            out.scale *= 0.82;
            out.resize(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, 1.5));
          }
          slow = frames = 0;
        }
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("pointermove", mv);
      removeEventListener("pointerdown", mv);
      removeEventListener("keydown", kd);
      removeEventListener("keyup", ku);
      music.current?.stop();
      music.current = null;
    };
  }, [active, shot, audio]);

  const skip = () => {
    const w = engine.current?.world;
    if (!w) return;
    while (w.t < LAND - 1.2) w.step(1 / 20);
  };

  const txt = TEXTS[section];
  return (
    <div className={`wc ${active ? "on" : ""} mood-${MOODS[mood].key}`}>
      <canvas ref={canvas} aria-hidden="true" />
      {active && txt && !done && (
        <section className="wc-text" key={section}>
          <em>{txt.kicker}</em>
          <h2>{txt.title}</h2>
          <p>{txt.body}</p>
        </section>
      )}
      {active && !done && shot === null && <button className="wc-skip" onClick={skip}>Überspringen</button>}
      {active && done && (
        <section className="wc-end">
          <em>{MOODS[mood].name}</em>
          <h2>Schön, dass du da bist.</h2>
          <p>Mal die Welt um: Jede Farbe ist eine Stimmung.</p>
          {!failed && (
            <div className="wc-moods" role="group" aria-label="Stimmung wählen">
              {MOODS.map((m, i) => (
                <button
                  key={m.key}
                  aria-pressed={mood === i}
                  style={{ "--a": m.colors[5], "--b": m.colors[0] } as React.CSSProperties}
                  onClick={() => engine.current?.world.setMood(i, true)}
                >
                  <i />
                  {m.name}
                </button>
              ))}
            </div>
          )}
          <nav>
            <a href="https://github.com/BastiLd" target="_blank" rel="noreferrer">Mehr auf GitHub</a>
            <button onClick={onRestart}>Nochmal von vorn</button>
          </nav>
        </section>
      )}
    </div>
  );
}
