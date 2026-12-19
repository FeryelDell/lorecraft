import { useState } from "react";
import { compressImageToDataUrl } from "./imageUtils";

const ROLE_OPTIONS = ["Protagonist", "Companion", "Antagonist", "NPC", "Narrator"];
const COLOR_PRESETS = ["#fa5c5c", "#50fa7b", "#00f0ff", "#ffb86c", "#cba6f7", "#ff4fd8", "#ffffff"];

export const DEFAULT_CAST = [
  {
    id: "char-narrator",
    name: "Narrator",
    role: "Narrator",
    color: "#c4a7ff",
    avatar: "",
    bio: "Omniscient story voice and scene descriptions.",
  },
  {
    id: "char-protagonist",
    name: "Protagonist",
    role: "Protagonist",
    color: "#50fa7b",
    avatar: "",
    bio: "The player-controlled lead.",
  },
];

export default function CastModal({ cast, onClose, onAddCharacter, onUpdateCharacter, onDeleteCharacter }) {
  const [selectedId, setSelectedId] = useState(cast[0]?.id || null);
  const [avatarError, setAvatarError] = useState("");
  const activeChar = cast.find((c) => c.id === selectedId) || cast[0] || null;

  function handleCreate() {
    const newChar = {
      id: `char-${Date.now()}`,
      name: `Character ${cast.length + 1}`,
      role: "NPC",
      color: COLOR_PRESETS[cast.length % COLOR_PRESETS.length],
      avatar: "",
      bio: "",
    };
    onAddCharacter(newChar);
    setSelectedId(newChar.id);
  }

  async function handleAvatarUpload(e) {
    const file = e.target.files?.[0];
    if (!file || !activeChar) return;
    setAvatarError("");
    try {
      const dataUrl = await compressImageToDataUrl(file, 160, 0.82);
      onUpdateCharacter(activeChar.id, { avatar: dataUrl });
    } catch (err) {
      setAvatarError(err.message);
    } finally {
      e.target.value = "";
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="cast-modal" onClick={(e) => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="cast-modal-header">
          <div>
            <h2 style={{ fontSize: "1.15rem" }}>Character Cast Manager</h2>
            <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
              Edit a character once to update their portrait & color across every node.
            </span>
          </div>
          <button type="button" onClick={onClose}>
            ✕ Close
          </button>
        </div>

        {/* Split Body: Cast List (Left) + Character Sheet (Right) */}
        <div className="cast-modal-body">
          <div className="cast-list-pane">
            <button type="button" onClick={handleCreate} className="btn-primary" style={{ width: "100%" }}>
              + New Character
            </button>

            <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem", overflowY: "auto" }}>
              {cast.map((char) => {
                const isSelected = activeChar?.id === char.id;
                return (
                  <button
                    key={char.id}
                    type="button"
                    onClick={() => setSelectedId(char.id)}
                    className={`cast-list-item ${isSelected ? "active" : ""}`}
                  >
                    {char.avatar ? (
                      <img
                        src={char.avatar}
                        alt={char.name}
                        className="cast-avatar"
                        style={{ borderColor: char.color }}
                      />
                    ) : (
                      <span
                        className="cast-avatar cast-avatar-fallback"
                        style={{ borderColor: char.color, color: char.color }}
                      >
                        {(char.name || "?").charAt(0).toUpperCase()}
                      </span>
                    )}
                    <div style={{ minWidth: 0, textAlign: "left" }}>
                      <div
                        style={{
                          fontWeight: 700,
                          fontSize: "0.86rem",
                          color: char.color,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {char.name || "Unnamed"}
                      </div>
                      <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>{char.role}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="cast-editor-pane">
            {!activeChar ? (
              <p style={{ color: "var(--text-muted)", margin: "auto" }}>
                Create a character to start building your cast.
              </p>
            ) : (
              <>
                <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
                  {activeChar.avatar ? (
                    <img
                      src={activeChar.avatar}
                      alt={activeChar.name}
                      className="cast-avatar-lg"
                      style={{ borderColor: activeChar.color }}
                    />
                  ) : (
                    <span
                      className="cast-avatar-lg cast-avatar-fallback"
                      style={{ borderColor: activeChar.color, color: activeChar.color }}
                    >
                      {(activeChar.name || "?").charAt(0).toUpperCase()}
                    </span>
                  )}

                  <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                    <div style={{ display: "flex", gap: "0.45rem" }}>
                      <label className="btn-accent" style={{ padding: "0.35rem 0.7rem", fontSize: "0.78rem", borderRadius: "7px", border: "1px solid var(--accent)", cursor: "pointer" }}>
                        ↑ Upload Portrait
                        <input type="file" accept="image/*" onChange={handleAvatarUpload} style={{ display: "none" }} />
                      </label>
                      {activeChar.avatar && (
                        <button
                          type="button"
                          className="btn-danger"
                          style={{ padding: "0.35rem 0.65rem", fontSize: "0.78rem" }}
                          onClick={() => onUpdateCharacter(activeChar.id, { avatar: "" })}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    {avatarError && <span style={{ color: "var(--danger)", fontSize: "0.75rem" }}>{avatarError}</span>}
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: "0.65rem" }}>
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem", fontSize: "0.78rem", color: "var(--text-muted)" }}>
                    Character Name
                    <input
                      type="text"
                      value={activeChar.name}
                      onChange={(e) => onUpdateCharacter(activeChar.id, { name: e.target.value })}
                    />
                  </label>

                  <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem", fontSize: "0.78rem", color: "var(--text-muted)" }}>
                    Role
                    <select
                      value={activeChar.role}
                      onChange={(e) => onUpdateCharacter(activeChar.id, { role: e.target.value })}
                    >
                      {ROLE_OPTIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                  <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>Signature Color</span>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", flexWrap: "wrap" }}>
                    {COLOR_PRESETS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => onUpdateCharacter(activeChar.id, { color: hex })}
                        style={{
                          width: "26px",
                          height: "26px",
                          padding: 0,
                          borderRadius: "50%",
                          background: hex,
                          border: activeChar.color === hex ? "2px solid var(--text-main)" : "1px solid var(--border)",
                        }}
                        title={hex}
                      />
                    ))}
                    <input
                      type="color"
                      value={activeChar.color}
                      onChange={(e) => onUpdateCharacter(activeChar.id, { color: e.target.value })}
                      style={{ width: "34px", height: "28px", padding: "2px", cursor: "pointer" }}
                      title="Custom color"
                    />
                  </div>
                </div>

                <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem", fontSize: "0.78rem", color: "var(--text-muted)" }}>
                  Voice / Character Notes
                  <textarea
                    rows={3}
                    placeholder="Speech quirks, faction, backstory cues..."
                    value={activeChar.bio || ""}
                    onChange={(e) => onUpdateCharacter(activeChar.id, { bio: e.target.value })}
                    style={{ resize: "vertical" }}
                  />
                </label>

                <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "auto" }}>
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={() => {
                      onDeleteCharacter(activeChar.id);
                      const remaining = cast.filter((c) => c.id !== activeChar.id);
                      setSelectedId(remaining[0]?.id || null);
                    }}
                  >
                    Delete Character
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}