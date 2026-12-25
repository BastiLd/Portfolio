import type { Metadata } from "next";
import { Caprasimo, Schibsted_Grotesk } from "next/font/google";
import Archive from "@/components/archive/Archive";
import "./archiv.css";

const display = Caprasimo({ weight: "400", subsets: ["latin", "latin-ext"], variable: "--ar-display" });
const text = Schibsted_Grotesk({ subsets: ["latin", "latin-ext"], variable: "--ar-text" });

export const metadata: Metadata = {
  title: "Archiv · Portfolio",
  description: "Alle Projekte in einem gestochenen Turm: Websites, Apps, Erweiterungen, Mods und Ideen.",
};

export default function Page() {
  return (
    <div className={`${display.variable} ${text.variable}`}>
      <Archive font={display.style.fontFamily} />
    </div>
  );
}
