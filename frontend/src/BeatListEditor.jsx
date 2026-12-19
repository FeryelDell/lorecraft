import { useEffect, useState } from "react";
import { BEAT_TYPES, BEAT_TYPE_MAP, createBeat, findCastForBeat } from "./beatUtils";

const PLACEHOLDERS = {
  dialogue: "Spoken line of dialogue...",
  thought: "Character's internal monologue...",
  action: "Stage direction (e.g., Enters the kitchen carrying coffee)...",
  sfx: "Sound cue (e.g., BZZZT BZZZT — phone alarm)...",
  ui: "Phone SMS, portfolio notification, stream chat, or email body...",
};

export default function BeatListEditor({ beats, cast, onChangeBeats, onOpenCast }) {
  const [expandedId, setExpandedId] = useState(() => beats[0]?.id || null);

  // If the currently expanded beat disappeared (e.g., switched nodes), expand the first beat
  useEffect(() => {
    if (beats.length === 0) {
      setExpandedId(null);
    } else if (!beats.some((b) => b.id === expandedId)) {
      setExpandedId(beats[0].id);
    }
  }, [beats, expandedId]);

  function handleAdd(type) {
    // Inherit the last spoken character so typing back-and-forth dialogue is faster
    const lastSpeaking = [...beats].reverse().find((b) => b.speaker?.trim());
    const defaults =
      type === "action" || type === "sfx"
        ? { speaker: "", characterId: "" }
        : type === "ui"
        ? { speaker: "Notification", characterId: "" }
        : {
            speaker: lastSpeaking?.speaker || cast[0]?.name || "Narrator",
            characterId: lastSpeaking?.characterId || cast[0]?.id || "",
          };

    const nextBeat = createBeat(type, defaults);
    onChangeBeats([...beats, nextBeat]);
    setExpandedId(nextBeat.id);
  }

  function handleUpdate(beatId, patch) {
    onChangeBeats(beats.map((b) => (b.id === beatId ? { ...b, ...patch } : b)));
  }

  function handleMove(index, direction) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= beats.length) return;
    const copy = [...beats];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIndex, 0, moved);
    onChangeBeats(copy);
  }

  function handleDelete(beatId) {
    onChangeBeats(beats.filter((b) => b.id !== beatId));
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
          Script Sequence ({beats.length} {beats.length === 1 ? "beat" : "beats"})
        </span>
        <button
          type="button"
          onClick={onOpenCast}
          style={{ padding: "0.14rem 0.48rem", fontSize: "0.7rem" }}
        >
          Manage Cast
        </button>
      </div>

      {/* Beat Accordion List */}
      {beats.length === 0 ? (
        <div
          style={{
            padding: "1rem",
            textAlign: "center",
            border: "1px dashed var(--border)",
            borderRadius: "8px",
            fontSize: "0.8rem",
            color: "var(--text-muted)",
          }}
        >
          No script beats yet. Add a line below.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
          {beats.map((beat, idx) => {
            const meta = BEAT_TYPE_MAP[beat.type] || BEAT_TYPE_MAP.dialogue;
            const matchedChar = findCastForBeat(beat, cast);
            const isExpanded = beat.id === expandedId;

            return (
              <div
                key={beat.id}
                className={`beat-editor-card ${isExpanded ? "expanded" : ""}`}
                style={{ borderLeftColor: matchedChar?.color || meta.color }}
              >
                {/* Compact Header Row */}
                <div
                  className="beat-editor-header"
                  onClick={() => setExpandedId(isExpanded ? null : beat.id)}
                >
                  <span className="beat-mini-badge" style={{ color: meta.color, borderColor: meta.color }}>
                    {meta.short}
                  </span>

                  <div style={{ minWidth: 0, flex: 1 }}>
                    {meta.needsSpeaker && beat.speaker && (
                      <span
                        style={{
                          fontWeight: 700,
                          fontSize: "0.78rem",
                          color: matchedChar?.color || "var(--text-main)",
                          marginRight: "0.35rem",
                        }}
                      >
                        {beat.speaker}
                      </span>
                    )}
                    <span
                      style={{
                        fontSize: "0.75rem",
                        color: "var(--text-muted)",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        display: "inline-block",
                        maxWidth: "100%",
                        verticalAlign: "bottom",
                      }}
                    >
                      {beat.text || "(empty)"}
                    </span>
                  </div>

                  {/* Reorder & Delete Controls */}
                  <div
                    style={{ display: "flex", alignItems: "center", gap: "0.2rem", flexShrink: 0 }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="beat-icon-btn"
                      onClick={() => handleMove(idx, -1)}
                      disabled={idx === 0}
                      title="Move beat up"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="beat-icon-btn"
                      onClick={() => handleMove(idx, 1)}
                      disabled={idx === beats.length - 1}
                      title="Move beat down"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="beat-icon-btn btn-danger"
                      onClick={() => handleDelete(beat.id)}
                      title="Delete beat"
                    >
                      ×
                    </button>
                  </div>
                </div>

                {/* Expanded Beat Fields */}
                {isExpanded && (
                  <div className="beat-editor-body">
                    {/* Beat Type Pills */}
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.25rem" }}>
                      {BEAT_TYPES.map((t) => {
                        const active = beat.type === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => handleUpdate(beat.id, { type: t.id })}
                            style={{
                              padding: "0.2rem 0.45rem",
                              fontSize: "0.7rem",
                              borderColor: active ? t.color : "var(--border)",
                              color: active ? t.color : "var(--text-muted)",
                              background: active ? "var(--bg-hover)" : "var(--bg-panel)",
                            }}
                          >
                            {t.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Speaker + Cast Picker (for Dialogue / Thought / UI) */}
                    {meta.needsSpeaker && (
                      <>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.4rem" }}>
                          <select
                            value={matchedChar?.id || ""}
                            onChange={(e) => {
                              const picked = cast.find((c) => c.id === e.target.value);
                              if (!picked) {
                                handleUpdate(beat.id, { characterId: "" });
                                return;
                              }
                              handleUpdate(beat.id, { characterId: picked.id, speaker: picked.name });
                            }}
                            style={{ fontSize: "0.78rem", padding: "0.38rem 0.5rem" }}
                          >
                            <option value="">Custom...</option>
                            {cast.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>

                          <input
                            type="text"
                            placeholder={beat.type === "ui" ? "App / Sender" : "Speaker"}
                            value={beat.speaker || ""}
                            onChange={(e) =>
                              handleUpdate(beat.id, { speaker: e.target.value, characterId: "" })
                            }
                            style={{ fontSize: "0.78rem", padding: "0.38rem 0.55rem" }}
                          />
                        </div>

                        <input
                          type="text"
                          placeholder={
                            beat.type === "ui"
                              ? "Header / subject (e.g., Portfolio Comment, Stream Chat)"
                              : "Delivery cue (e.g., quietly, off-screen, whispers)"
                          }
                          value={beat.delivery || ""}
                          onChange={(e) => handleUpdate(beat.id, { delivery: e.target.value })}
                          style={{ fontSize: "0.76rem", padding: "0.35rem 0.55rem", fontStyle: "italic" }}
                        />
                      </>
                    )}

                    <textarea
                      rows={3}
                      placeholder={PLACEHOLDERS[beat.type] || "Write beat text..."}
                      value={beat.text || ""}
                      onChange={(e) => handleUpdate(beat.id, { text: e.target.value })}
                      style={{ fontSize: "0.83rem", lineHeight: 1.45, resize: "vertical" }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Quick-Add Beat Strip */}
      <div className="beat-quick-add">
        {BEAT_TYPES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => handleAdd(t.id)}
            style={{
              padding: "0.28rem 0.5rem",
              fontSize: "0.72rem",
              color: t.color,
              borderColor: "var(--border)",
            }}
          >
            + {t.label.split(" ")[0]}
          </button>
        ))}
      </div>
    </div>
  );
}