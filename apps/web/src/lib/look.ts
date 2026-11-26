import type { Season } from "./mood";

/**
 * Farbwelt der 3D-Bühne. Die Markenfarben (Ground, Growth, Signal) bleiben Akzente für Auswahl und Status;
 * Fläche und Modell sind ruhig, damit die Arbeit und nicht die Kulisse wirkt.
 */
export interface Palette {
  bg: string; hemiSky: string; hemiGround: string;
  plate: string; plateEdge: string; lawn: string; lawnWinter: string; path: string; paved: string; court: string;
  plaster: string; concrete: string; wood: string; woodSlat: string; roof: string; roofFlat: string; rim: string;
  glass: string; lit: string; trunk: string; conifer: string; crowns: Record<Season, string[]>;
  growth: string; snow: string; ink: string;
  /** Nacht: eigenes Umgebungs- und Mondlicht, damit Baukörper lesbar bleiben. */
  ambient?: number; moon?: number;
}
export type LookId = "standard" | "modell" | "himmel" | "ground";
export const LOOKS: LookId[] = ["standard", "modell", "himmel", "ground"];
export const lookLabel: Record<LookId, string> = { standard: "Studienmodell, Graphit bei Nacht", modell: "Architekturmodell", himmel: "Open Sky", ground: "Ground" };

const base = { growth: "#D7FF2E", snow: "#F4F7F8", lit: "#E6F7A8" };

/** Architekturmodell: weisses Studienmodell bei Tag, Graphit mit warmem Licht bei Nacht. */
const modell = {
  day: {
    ...base, bg: "#E9E4D9", hemiSky: "#FFFFFF", hemiGround: "#D2CBBC",
    plate: "#F6F3EC", plateEdge: "#DAD4C7", lawn: "#E3E5D3", lawnWinter: "#E8E5DB", path: "#EEEAE1", paved: "#F0ECE4", court: "#DCE4EA",
    plaster: "#FBFAF6", concrete: "#EFECE5", wood: "#DCD4C4", woodSlat: "#CBC2AF", roof: "#E6E2D9", roofFlat: "#F2EFE8", rim: "#DCD6CA",
    glass: "#9AACB6", trunk: "#C2BBAA", conifer: "#CDD4C6",
    crowns: { spring: ["#E1E8D2", "#D9E2C8"], summer: ["#D5DDC9", "#CBD5BE"], autumn: ["#DDE3CC", "#D3DBC0"], winter: [] }, ink: "#17251F",
  },
  night: {
    ...base, bg: "#171D1C", hemiSky: "#8EA3B3", hemiGround: "#171D1C", ambient: 0.85, moon: 1.15,
    plate: "#2A3230", plateEdge: "#1E2523", lawn: "#2C3631", lawnWinter: "#303834", path: "#333B39", paved: "#363E3C", court: "#2E3E4A",
    plaster: "#58625F", concrete: "#4E5855", wood: "#544D44", woodSlat: "#433D36", roof: "#46504D", roofFlat: "#4F5956", rim: "#3C4542",
    glass: "#1F2D36", trunk: "#3A342E", conifer: "#2E3B34",
    crowns: { spring: ["#3A4A3E", "#405043"], summer: ["#36463B", "#3D4D41"], autumn: ["#54493A", "#4B4438"], winter: [] }, ink: "#F3F1E8",
  },
};

/** Open Sky: heller Himmel bei Tag, tiefes Schieferblau bei Nacht, Modell in warmen Neutraltönen. */
const himmel = {
  day: { ...modell.day, bg: "#D9E3EB", hemiGround: "#C6CDCF", plate: "#EEEDE7", lawn: "#D8DFCC", court: "#C8D8E6", glass: "#5F7A8C",
    crowns: { spring: ["#B9CC94", "#C6D6A4"], summer: ["#9DB384", "#A9BE90"], autumn: ["#B7C790", "#A9BC84"], winter: [] }, conifer: "#8FA287" },
  night: { ...modell.night, bg: "#172431", hemiSky: "#9DB6CA", hemiGround: "#172431", plate: "#26343F", plateEdge: "#1C2832", lawn: "#273739",
    plaster: "#566676", concrete: "#4C5B69", roof: "#435260", roofFlat: "#4B5A68", rim: "#3A4855", glass: "#1C2A35" },
};

/** Ground: Markenfarbe als Nacht, aber tief und entsättigt statt flächig grün. */
const ground = {
  day: { ...modell.day, bg: "#F1EFE8" },
  night: { ...modell.night, bg: "#0E241D", hemiSky: "#86A59C", hemiGround: "#0E241D", plate: "#1D352D", plateEdge: "#142A23", lawn: "#203A2E",
    plaster: "#4D615A", concrete: "#45584F", roof: "#3C4F48", roofFlat: "#44574F", rim: "#34463F", glass: "#16261F" },
};

/** Standard: weisses Studienmodell am Tag, Graphit mit warmem Licht bei Nacht (passt zur UI-Palette 1.1). */
const standard = { day: modell.day, night: modell.night };

const looks: Record<LookId, { day: Palette; night: Palette }> = { standard, modell, himmel, ground };
export const paletteOf = (look: LookId, night: boolean): Palette => looks[look][night ? "night" : "day"];
export const isLook = (v: string | null): v is LookId => !!v && (LOOKS as string[]).includes(v);
