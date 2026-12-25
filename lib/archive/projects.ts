import type { IconKey } from "./icons";
import type { WorldId } from "./worlds";

/**
 * Alle Projekte des Archivs, in der Reihenfolge, in der sie im Turm von unten nach oben stehen.
 * Neues Projekt: hier eine Zeile ergänzen, der Turm wächst von selbst mit.
 */
export type CategoryId = "web" | "desktop" | "extension" | "server" | "minecraft" | "film" | "closed" | "idea";

export type Project = {
  slug: string;
  name: string;
  category: CategoryId;
  what: string; // ein, zwei Sätze
  tech: string[];
  state: string;
  icon: IconKey;
  color: string; // Grundplatte des Steine-Motivs
  /** Akt, aus dem das Projekt stammt. Bestimmt den Stil, in dem es beim Öffnen erscheint. */
  world: WorldId;
  live?: string;
  repo?: string;
  image?: { src: string; aspect: number };
};

export const CATEGORIES: { id: CategoryId; label: string; short: string; note: string }[] = [
  { id: "web", label: "Websites und Web-Apps", short: "Websites", note: "Alles, was im Browser läuft." },
  { id: "desktop", label: "Desktop-Apps", short: "Desktop", note: "Programme für den eigenen Rechner." },
  { id: "extension", label: "Browser-Erweiterungen", short: "Extensions", note: "Kleine Helfer für fremde Seiten." },
  { id: "server", label: "Bots, Server und Homelab", short: "Server", note: "Läuft, auch wenn niemand hinschaut." },
  { id: "minecraft", label: "Minecraft", short: "Minecraft", note: "Mods und Datapacks." },
  { id: "film", label: "Videos, Animation und 3D", short: "Animation", note: "Dinge, die sich bewegen." },
  { id: "closed", label: "Verschlossene Kammern", short: "Kammern", note: "Hier steht bisher nur ein Name an der Tür." },
  { id: "idea", label: "Unfertiges und Ideen", short: "Ideen", note: "Ganz oben wird noch gebaut." },
];

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const pages = (name: string) => `https://bastild.github.io/${name}`;
const gh = (name: string) => `https://github.com/BastiLd/${name}`;
const img = (file: string, aspect: number) => ({ src: `${BASE}/projects/${file}`, aspect });

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

type Extra = Partial<Pick<Project, "world" | "live" | "repo" | "image">>;
type Row = [name: string, what: string, tech: string, state: string, icon: IconKey, color: string, extra?: Extra];

const rows: Record<CategoryId, Row[]> = {
  web: [
    ["VetNow Kärnten", "Notfall-Tierarzt-Finder für Kärnten: Praxen filtern, Status-Ampel, Chat und Praxis-Dashboard. Ein Produkt auf vier Plattformen.", "React, Vite, Expo, Chrome MV3, Node, Docker", "Live, mit Testdaten", "paw", "#1b8f86", { live: pages("vetnow"), repo: gh("vetnow"), image: img("vetnow.jpg", 848 / 1756) }],
    ["Aktenzeichen Ungelöst", "Ermittlungsspiel mit 225 realen Kriminalfällen aus 48 Ländern, Spurenmodus und Spiel auf zwei Geräten.", "HTML, CSS, JavaScript, PWA, offline", "Live", "lupe", "#8f2a24", { live: pages("MurderMystery"), repo: gh("MurderMystery"), image: img("aktenzeichen.jpg", 1304 / 868) }],
    ["MUDE Web", "Website der Community MUDE: drei Designs, Scroll-Bühne, eine Spiegelwand als Multiversum, Seiten für Creator und Community.", "HTML, CSS, JavaScript ohne Build", "Live, wächst weiter", "panels", "#5b2a86", { world: "zine", live: pages("mvd-web"), repo: gh("mvd-web") }],
    ["AI Command Center", "Ein Desktop im Browser für OSINT, Sicherheits-Checks und Homelab, mit über 30 Apps und KI-Assistent.", "React, TypeScript, Vite, PWA, Docker, Vitest, Playwright", "In aktiver Entwicklung", "terminal", "#2a7a4b"],
    ["Ankerplatz", "Barrierefreie Plattform für Erfahrungsberichte zu ADHS und Epilepsie.", "React, Vite, Tailwind, Supabase", "Live", "anchor", "#2f6b4f", { world: "aquarell", live: pages("ankerplatz-site"), image: img("ankerplatz.jpg", 320 / 244) }],
    ["Nachhilfe CHS Villach", "Klickbarer Prototyp der Nachhilfe-App der Schülervertretung, mit eigenem Design-System und eigenen Figuren.", "Next.js, TypeScript, Tailwind", "Live, Prototyp", "cap", "#7fb2e8", { world: "aquarell", live: pages("nachhilfe-chs-villach"), repo: gh("nachhilfe-chs-villach"), image: img("nachhilfe.jpg", 480 / 360) }],
    ["DNF – Do Not Forget", "Schulplaner für Aufgaben, Prüfungen, Stundenplan und Kalender.", "TypeScript, PWA, PHP", "Läuft auf dem eigenen Server", "calendar", "#2f66d0"],
    ["Colored In", "KI-Generator für Farbpaletten mit über 50.000 Paletten, dazu eine Chrome-Erweiterung.", "React, TypeScript, Vite, Tailwind, shadcn/ui, Supabase", "Live", "palette", "#4b2f8f", { world: "aquarell", live: pages("colored-in"), repo: gh("colored-in") }],
    ["Discord Bot Maker", "Discord-Bots im Flow-Editor zusammenklicken und als ZIP exportieren.", "React, TypeScript, Vite, xyflow, JSZip", "Live", "flow", "#7a4420", { world: "zine", live: pages("Discord_Bot-Maker"), repo: gh("Discord_Bot-Maker") }],
    ["MFU App", "Film- und Serienreihenfolge fürs Marvel-Fan-Universe, mit gemeinsamem Editor.", "Supabase, Laravel", "Online, noch nicht öffentlich", "film", "#a3322b", { world: "zine" }],
    ["Lernapps", "Länder, Flaggen, Hauptstädte, Umrisse, Spanisch und Satellitenkarte zum Üben.", "TypeScript", "Live", "globe", "#e9b949", { live: pages("lernapps"), repo: gh("lernapps") }],
    ["Schriftprobe", "Schriften ausprobieren und vergleichen, komplett lokal im Browser.", "HTML, CSS, JavaScript", "Live", "letter", "#1f5b3a", { live: pages("Schriftprobe"), repo: gh("Schriftprobe"), image: img("schriftprobe.jpg", 480 / 365) }],
    ["Social Media & Mathematik", "Interaktive Präsentation statt PowerPoint, mit kleinen Simulatoren. Gemeinsam mit Mijo.", "HTML, CSS, JavaScript, Three.js", "Live", "spiral", "#3a2c5e"],
    ["Small but Good", "Kuratierte Empfehlungsseite für kleine Creator und Projekte, auch CuratedHub genannt.", "Next.js, TypeScript, Supabase, Tailwind", "Live", "star", "#b5564b", { image: img("small-but-good.jpg", 400 / 304) }],
    ["S-N – Simba & Nala", "Gedenkseite für Simba und Nala. Die persönliche Geschichte hinter VetNow.", "Next.js, React, Tailwind", "Live", "heart", "#2b5c74", { world: "aquarell", live: pages("S-N"), repo: gh("S-N"), image: img("simba-nala.jpg", 480 / 365) }],
    ["Kärnten Explorer", "Ausflüge mit der Jugendkarte planen, mit Karte und Routen.", "Vite, TypeScript, MapLibre, OpenTripPlanner, PHP", "Läuft lokal", "pin", "#4d9a5b"],
    ["Popcorn Club", "Watchparty-Seite mit Live-Chat, Umfragen und Tickets.", "HTML, JavaScript, Supabase Realtime", "Fertig", "popcorn", "#27408b", { world: "zine" }],
    ["WebHafen", "Eigenes Website-Hosting als Docker-App, mit Analytics-Dashboard.", "Docker, Node.js, PHP, Caddy", "Läuft im Homelab", "ship", "#2d6f9e"],
    ["AGP-Katalog", "Katalog aller Projekte von Basti und Mijo. Der Vorläufer dieses Archivs.", "HTML, CSS, JavaScript", "Live", "grid", "#1b2a49", { live: pages("agp"), repo: gh("agp"), image: img("agp.jpg", 400 / 304) }],
    ["BastiLd Mod Hub", "Zweisprachige Seite für die eigenen Minecraft-Mods.", "HTML, CSS, JavaScript", "Live", "block", "#6fb7e8", { live: pages("MCDiskussionWeb"), repo: gh("MCDiskussionWeb") }],
    ["Aufgabenliste", "Tages-Checkliste mit Geräteabgleich und Push-Erinnerungen, ganz ohne Fremdpakete.", "Node.js, PWA, Web Push, Docker", "Fertig", "check", "#d96f32"],
    ["Mini-Games (CHS)", "Vier kleine Browser-Spiele für die Schule, darunter ein HTML-Puzzle und eine Wortsuche.", "HTML, CSS, JavaScript", "Live auf dem eigenen Server", "gamepad", "#8a4fd0", { world: "zine" }],
    ["Roblox – Die Kontroversen", "Recherche-Website über Roblox und die Kritik daran.", "HTML, Tailwind, JavaScript", "Live auf dem eigenen Server", "alert", "#d9d4c5", { world: "zine" }],
    ["FlashLearn", "Karteikarten-App im Browser, ein frühes Lernprojekt.", "HTML, CSS, JavaScript", "Live auf dem eigenen Server", "cards", "#c98a2b"],
    ["Wunderwelten Reisen", "Reise-Website als Layout-Übung.", "HTML, Tailwind, JavaScript", "Live auf dem eigenen Server", "globe", "#f0a35e"],
    ["DigitalFAB", "Mehrseitige Agentur-Website als Übungsprojekt.", "HTML, CSS, JavaScript", "Live auf dem eigenen Server", "window", "#31405f"],
    ["bastianklaus.online", "Die erste eigene Seite, mit Projektübersicht und Tischtennis-Turnier.", "HTML, CSS, JavaScript, Apache", "Live auf dem eigenen Server", "house", "#78b5d8", { world: "aquarell" }],
    ["Studiow – Warteliste", "Installierbare Warteliste-Seite mit Datenbank.", "HTML, CSS, JavaScript, Supabase, Node, PWA", "Live auf dem eigenen Server", "check", "#4a4e8f"],
    ["Discord Archive (Browser)", "Discord-Exporte direkt im Browser durchsuchen, ohne Server.", "React 19, TypeScript, Vite", "Fertig", "bubble", "#5865c9"],
    ["Mittelkap-Bot-Studio", "Selbst gehostete deutsche Bot-Zentrale mit Oberfläche.", "Python", "Repo", "robot", "#a8483e"],
    ["zorah-business", "Business-Website für jemand anderen.", "HTML", "Live", "window", "#b98a72", { live: "https://zorah-business.netlify.app" }],
    ["Montrigor-Website", "Website für Montrigor, gehostet über WebHafen.", "PHP, Docker", "Archiviert", "window", "#5a6b3f"],
    ["Lernseiten", "Sammlung kleiner Lernseiten aus der Anfangszeit.", "HTML", "Frühe Übungen", "cap", "#d3a43a"],
  ],
  desktop: [
    ["GHGFlix", "Eigene Streaming-App für die Filmsammlung, mit Filmdaten, eigenem Player, Handy- und TV-App.", "Tauri 2, React 19, Rust, TypeScript, Supabase, Docker", "Installierbar", "play", "#7a1f24"],
    ["Voice to Text", "Wandelt Sprachnachrichten offline in Text um, als Desktop-App und in der Kommandozeile.", "Python, Tauri 2, Rust", "Fertig", "mic", "#2b5f75"],
    ["Audio zu Text", "Der Vorgänger von Voice to Text: Transkription und Zusammenfassung über eine Schnittstelle.", "Python, Whisper API", "Fertig, Januar 2026", "mic", "#6b6f7a"],
    ["Everything Self", "Dateisuche und Programmverwaltung, die auch Reste aufräumt.", "C#, .NET 6, WPF", "Fertig", "folder", "#35588f"],
    ["MediaSync", "Filme und Serien auf dem Server vergleichen, umbenennen und verschieben.", "Node, Express, React 19, Docker", "Repo", "server", "#c77a2c"],
    ["Plex Transfer", "Geführtes Kopieren und Umbenennen auf dem Weg zum Plex-Server.", "Electron, Node, Python", "Repo", "server", "#d8a021"],
    ["Medien-Suche", "Durchsucht und vergleicht Plex, PC, NAS und USB-Platten.", "Electron, React 19, TypeScript, sql.js, Fuse.js", "Repo", "lupe", "#c9a24a"],
    ["Media Duplikat Finder", "Findet doppelte Filme und Serienfolgen.", "Electron, React 18, TypeScript, Vitest", "Repo", "film", "#4f8f8b"],
    ["Discord Archive Viewer", "Discord-Exporte lokal in vertrauter Optik ansehen.", "Electron, React, TypeScript", "Fertig", "bubble", "#3f4a9c"],
    ["ObbyMM", "Mindmaps und Notizen in einem Programm.", "Electron, React, xyflow", "Repo", "flow", "#4a2f73"],
    ["Wo was – Filme & Serien", "Zeigt auf einer Weltkarte, wo ein Film streambar ist.", "Electron, React, Leaflet", "Frühes Projekt, 2025", "globe", "#d77a61"],
    ["Token-Usage-Dashboard", "Zeigt lokal, wie viele Tokens Claude Code verbraucht.", "Node.js", "Fertig", "bars", "#2c3350"],
    ["CursorForge", "Eigene Mauszeiger für Windows erstellen.", "Tauri 2, React 19, Rust", "Fertig", "cursor", "#e2a33a"],
    ["Before/After Wisch-Animation", "Macht aus zwei Bildern eine endlose Vorher-Nachher-Animation.", "Python, Pillow, ffmpeg, Tkinter", "Fertig", "split", "#546b8c"],
    ["SearchApp", "Dateisuche mit eigener Oberfläche und Inhaltsanalyse.", "Python, Tkinter", "Frühes Projekt, 2025", "folder", "#7a8f55"],
    ["Tracker & Kamera Kaufkompass", "Textmenü zum Vergleichen von GPS-Trackern und Kameras.", "Node.js, PowerShell", "Fertig", "pin", "#4a6b8c"],
  ],
  extension: [
    ["Rezensions-Lupe", "Amazon-Rezensionen filtern, Fakes erkennen und Sterne auswerten.", "Chrome-Erweiterung", "Fertig, v1.1", "star", "#2f3d55"],
    ["YT Looper", "YouTube-Abschnitte und ganze Playlists in Schleife abspielen.", "Chrome-Erweiterung, Tests und Build", "Fertig", "loop", "#2b2e38"],
    ["Stellen-Link", "Erzeugt einen Link, der genau zur aktuellen Stelle einer Seite springt.", "Browser-Erweiterung", "Fertig", "link", "#3978a8"],
    ["Privacy Guard", "Blockiert Werbung, Cookies und Tracking.", "Chrome-Erweiterung", "Repo", "shield", "#28465c", { repo: gh("adblock-chrome-extension") }],
    ["DNF · Untis Fachfarben", "Eigene Fachfarben und Prüfungshinweise für WebUntis.", "Browser-Erweiterung", "Fertig, v1.0.3", "calendar", "#e07b39"],
    ["VetNow Kärnten – Praxis", "Kleine Arbeitsoberfläche für Tierarztpraxen.", "Chrome-Erweiterung", "Fertig", "paw", "#27637a"],
    ["Tresorheft", "Füllt gespeicherte Zugänge auf Anmeldeseiten aus.", "Browser-Erweiterung", "Fertig", "lock", "#4b3a66"],
    ["Gemini Chat Export", "Sichert Gemini-Chats samt Bildern.", "Browser-Erweiterung", "Fertig", "bubble", "#3a78c9"],
    ["AutoCapture", "Macht Screenshots ganzer Seiten samt Unterseiten.", "Browser-Erweiterung", "Fertig", "camera", "#d1c7ad"],
    ["Auto Tab Close", "Schließt Tabs nach eigenen Regeln.", "Browser-Erweiterung", "Fertig", "tabs", "#546178"],
    ["Media Grabber", "Erkennt Audio und Video auf Webseiten.", "Browser-Erweiterung", "Fertig", "download", "#8f4a6b"],
    ["ORF Sound Downloader", "Speichert Radiosendungen zum späteren Hören.", "Browser-Erweiterung", "Fertig", "download", "#a8332e"],
    ["Stadt Land Fluss Auto-Fill", "Füllt bei Stadt-Land-Fluss alle Kategorien aus. Ein Spaßprojekt.", "Browser-Erweiterung", "Fertig", "check", "#3b8f6e"],
    ["CHS Instagram Audit Helper", "Wertet einen Instagram-Auftritt für eine Schulaufgabe aus.", "Browser-Erweiterung", "Fertig", "bars", "#a34a86"],
    ["VoiceMessageDownloader", "Setzt einen Download-Knopf an Sprachnachrichten.", "BetterDiscord-Plugin", "Fertig", "mic", "#4753b0"],
  ],
  server: [
    ["Kartenbot / Nexus Battle", "Deutscher Sammelkarten-Bot für Discord mit Kämpfen, täglichen Belohnungen, Admin-Panel und Archiv-Website.", "Python, discord.py, SQLite, pytest", "v2.3.21, seit August 2025", "cards", "#3b2a63"],
    ["CraftControl", "Steuerzentrale für Minecraft-Server auf ZimaOS.", "FastAPI, Docker", "Repo", "block", "#54616f"],
    ["Homelab Discord Bot Manager", "Mehrere Discord-Bots als Container verwalten, mit Live-Logs.", "FastAPI, WebSockets, Docker", "Repo", "robot", "#4a57b5"],
    ["Container Control Panel", "Steuerzentrale für Bot- und App-Container, in der Optik an Katabump angelehnt.", "React, Express, PostgreSQL, Docker", "Läuft lokal", "server", "#59708f"],
    ["MediaStack Regler", "Steuerpult für die Medien-Dienste im Homelab.", "React, Vite, three.js", "Repo", "knobs", "#b8542f"],
    ["Mediathek-Downloader", "Web-Oberfläche für Inhalte aus Mediatheken.", "Python, Flask", "Fertig", "download", "#2f5f8f"],
    ["Docker für Discord Bot", "ZimaOS-App zum Betreiben von Bots.", "Docker", "Läuft lokal", "ship", "#3f7fb5"],
  ],
  minecraft: [
    ["Restore Inventory", "Die allererste Mod: sichert das Inventar und stellt es wieder her.", "Java, Fabric", "Repo", "chest", "#4f8a45"],
    ["Take it Anywhere", "Inventar und Bauwerke in jede Welt mitnehmen.", "Java, Fabric, Cloth Config", "Fertig", "backpack", "#4a90b8"],
    ["Stealth Creative", "Unsichtbar und durch Wände im Kreativmodus.", "Java, Fabric", "Fertig, 2025", "ghost", "#4b4468"],
    ["Hotbar Scroll", "Ändert, wie das Mausrad durch die Schnellleiste läuft.", "Java, Fabric, Mixin", "Fertig, 2025", "mouse", "#5f7d3a"],
    ["MAB", "Mod und Datapack mit eigenen Bauwerken.", "Java, Fabric, mcfunction", "Fertig, 2025", "house", "#6aa5d8"],
    ["Who did what when", "Hält fest, wer welche Kiste geöffnet hat.", "Java, Fabric", "Fertig, 2025", "lupe", "#6e8a4a"],
    ["Timer Datapack", "Spiel-Timer für Challenges.", "Datapack", "Fertig, 2025", "clock", "#c9a03a"],
  ],
  film: [
    ["Schülersprecher-Video", "Wahlvideo mit eigenen Mathe-Animationen.", "Manim, Videoschnitt", "Fertig", "megaphone", "#2f7d9c", { world: "zine" }],
    ["Manim Online", "Eigene Mathe-Animationen und KI-Suchprogramme.", "Python, Manim", "Fertig, Frühjahr 2025", "sigma", "#22335c"],
    ["weltraum-shader", "Weltraum-Himmel als Shader-Bausteine mit eigenen Himmelsbildern.", "GLSL", "Baukasten", "planet", "#16182b"],
  ],
  closed: [
    "Skills", "Abgleich", "Transfermov", "Website-first-html", "bastiklaus", "Check AI Request", "Palabra Spanisch",
    "BTD6 Mod Sources", "Montrigor-Mix", "DeepseekHarness", "Mindvault", "CHS Manim-Projekt", "Website ChatGPT",
    "Website Gemini", "TransfertoServer", "MOD KOPIE PASTE",
  ].map((n): Row => [n, "Von diesem Projekt kennt das Archiv bisher nur den Namen. Die Tür geht auf, sobald die Geschichte dazu da ist.", "", "Noch verschlossen", "unknown", "#4a5263"]),
  idea: [
    ["Avocado at Law", "Recht lernen in kleinen Lektionen, für Jugendliche in Österreich.", "Expo", "Angefangen", "avocado", "#f2d9a0"],
    ["Discord Helper", "Handy-App mit Discord-Tab und eigener Navigationsleiste.", "", "Idee", "phone", "#5f6fd0"],
    ["KI-Ideen-Bewerter", "Idee eingeben, und die KI sagt, ob daraus eine Web-App oder eine App wird und wie man startet.", "", "Idee", "bulb", "#3b4a78"],
    ["IdeenHub / Webbing", "Plattform zum Sammeln von Ideen für Web-Apps.", "", "Angefangen", "grid", "#5b6472"],
    ["Manim Studio", "Desktop-App zum Bauen von Mathe-Animationen.", "Manim", "Phase 8, Timeline fehlt noch", "sigma", "#5a3a7a"],
    ["Excel Formel Retter", "Beschreibt man eine Formel in Worten, schreibt die KI sie für Excel.", "KI", "Angefangen", "bars", "#1f6b43", { repo: gh("Fromel-Excel") }],
    ["KI-Antwort-Verifizierer", "Prüft Antworten einer KI gegen Quellen.", "KI", "Angefangen, 2025", "shield", "#6b4a3a"],
    ["Viele WebApps", "Sammlung kleiner Web-Apps mit Bezahlfunktion.", "Stripe", "Angefangen", "window", "#4f7a9c"],
    ["Pfotennotruf Kärnten", "Seite für Tiernotfälle. Daraus wurde VetNow.", "", "In VetNow aufgegangen", "paw", "#c0563f"],
    ["Perry Rat", "Seite für einen Animations-Kanal.", "", "Intro fertig", "rat", "#3f9a8a"],
    ["MFU-TEST", "Vorschau-Seite fürs Marvel-Fan-Universe.", "", "Intro fertig", "film", "#6b2f2f"],
    ["Quizelt", "Karteikarten-App fürs Handy.", "Flutter", "Angefangen, 2025", "cards", "#5a9c6b"],
    ["ResuMax Clone", "Nachbau einer Lebenslauf-Seite, zum Üben.", "", "Übung", "paper", "#3d5a80"],
    ["Coolors Clone", "Nachbau eines Paletten-Generators, zum Üben.", "", "Nie gebaut", "palette", "#8c9bb0"],
    ["Movies & Series Downloader Auto", "Automatisches Laden von Filmen und Serien.", "", "Nie gebaut", "download", "#5c5470"],
    ["Game Server Dashboard", "Entwürfe für eine Übersicht über Spiel-Server.", "Docker", "Test", "gamepad", "#7a9c4a"],
    ["Old Ermittler", "Die Vorstufe von Aktenzeichen Ungelöst.", "", "Vorläufer", "lupe", "#b8a27a"],
    ["Test-Seiten", "Kleine Versuche, darunter eine Chemie-Website.", "HTML", "Tests", "flask", "#c4cbd8"],
    ["Portfolio", "Diese Seite. Du stehst gerade mittendrin.", "Next.js, React Three Fiber, Blender", "Im Bau", "block", "#e2574c"],
  ],
};

export const PROJECTS: Project[] = CATEGORIES.flatMap(({ id }) =>
  rows[id].map(([name, what, tech, state, icon, color, extra]) => ({
    slug: slugify(name),
    name,
    category: id,
    what,
    tech: tech ? tech.split(", ") : [],
    state,
    icon,
    color,
    world: "stein" as const,
    ...extra,
  })),
);
