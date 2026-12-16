// Persona = what the user builds. It maps to one of two default workspace experiences:
//   developer   → Conditions + Assets trees shown in the sidebar by default
//   storyteller → both hidden (Assets reveals after the first asset upload)
// Stored in localStorage so a guest's answer carries into account sign-up.

// Since 16 Dec 2026 the app is for game developers: the choices are kinds of game
// (the same ids as the welcome flow's GameKind), all with the developer workspace.
// The older ids stay valid so a stored answer is still read (and not asked again).
export type GamePersonaId = "rpg" | "action" | "narrative" | "strategy" | "other";
export type LegacyPersonaId = "video-games" | "tabletop" | "books" | "screen" | "comics" | "fun";
export type PersonaId = GamePersonaId | LegacyPersonaId;
export type Experience = "developer" | "storyteller";

export const PERSONAS: { id: GamePersonaId; emoji: string; experience: Experience }[] = [
  { id: "rpg", emoji: "⚔️", experience: "developer" },
  { id: "action", emoji: "🕹️", experience: "developer" },
  { id: "narrative", emoji: "💬", experience: "developer" },
  { id: "strategy", emoji: "♟️", experience: "developer" },
  { id: "other", emoji: "🎮", experience: "developer" },
];
const LEGACY: Record<LegacyPersonaId, Experience> = {
  "video-games": "developer", tabletop: "storyteller", books: "storyteller", screen: "storyteller", comics: "storyteller", fun: "storyteller",
};
const isPersonaId = (v: string): v is PersonaId => PERSONAS.some((p) => p.id === v) || Object.prototype.hasOwnProperty.call(LEGACY, v);

const KEY = "evenstory_persona";

export function getPersona(): PersonaId | null {
  if (typeof window === "undefined") return null;
  const v = window.localStorage.getItem(KEY);
  return v && isPersonaId(v) ? v : null;
}

export function setPersona(id: PersonaId) {
  if (typeof window !== "undefined") window.localStorage.setItem(KEY, id);
}

export function experienceFor(id: PersonaId | null): Experience {
  if (!id) return "developer"; // preserve existing default when unknown
  return PERSONAS.find((p) => p.id === id)?.experience ?? LEGACY[id as LegacyPersonaId] ?? "developer";
}

export function getExperience(): Experience {
  return experienceFor(getPersona());
}
