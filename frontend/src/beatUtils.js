export const BEAT_TYPES = [
  { id: "dialogue", label: "Dialogue", short: "DLG", color: "var(--kind-dialogue)", needsSpeaker: true },
  { id: "thought", label: "Inner Thought", short: "THOUGHT", color: "var(--kind-narration)", needsSpeaker: true },
  { id: "action", label: "Stage Action", short: "ACTION", color: "var(--text-muted)", needsSpeaker: false },
  { id: "sfx", label: "SFX", short: "SFX", color: "var(--kind-action)", needsSpeaker: false },
  { id: "ui", label: "UI / Device", short: "UI", color: "var(--accent)", needsSpeaker: true },
];

export const BEAT_TYPE_MAP = Object.fromEntries(BEAT_TYPES.map((t) => [t.id, t]));

export function createBeat(type = "dialogue", overrides = {}) {
  return {
    id: `beat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    speaker: type === "action" || type === "sfx" ? "" : "Character",
    characterId: "",
    delivery: "",
    text: "",
    ...overrides,
  };
}

// Reads beats from a node, gracefully migrating legacy single-text nodes
export function getNodeBeats(data) {
  if (Array.isArray(data?.beats)) return data.beats;

  const legacyText = data?.text ?? data?.label ?? "";
  const legacyType = data?.kind === "action" ? "action" : "dialogue";

  return [
    {
      id: "beat-legacy-0",
      type: legacyType,
      speaker: legacyType === "action" ? "" : data?.speaker ?? "Narrator",
      characterId: data?.characterId ?? "",
      delivery: "",
      text: legacyText,
    },
  ];
}

// Finds the lead speaker for headers and Wire Inspector labels
export function getNodeLeadSpeaker(data) {
  const beats = getNodeBeats(data);
  const firstSpeaking = beats.find((b) => b.speaker?.trim());
  return firstSpeaking?.speaker || data?.speaker || "Scene";
}

// Resolves a beat's Cast Manager entry (by ID first, then case-insensitive name)
export function findCastForBeat(beat, castList) {
  if (!Array.isArray(castList) || castList.length === 0) return null;
  if (beat.characterId) {
    const byId = castList.find((c) => c.id === beat.characterId);
    if (byId) return byId;
  }
  const name = (beat.speaker || "").trim().toLowerCase();
  if (!name) return null;
  return castList.find((c) => (c.name || "").trim().toLowerCase() === name) || null;
}