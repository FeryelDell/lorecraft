import { useEffect, useState } from "react";
import { Handle, Position, useUpdateNodeInternals } from "@xyflow/react";
import { BEAT_TYPE_MAP, findCastForBeat, getNodeBeats, getNodeLeadSpeaker } from "./beatUtils";

const PREVIEW_LIMIT = 3;

const KIND_META = {
  dialogue: { label: "Dialogue", color: "var(--kind-dialogue)" },
  narration: { label: "Narration", color: "var(--kind-narration)" },
  action: { label: "Action", color: "var(--kind-action)" },
  ending: { label: "Ending", color: "var(--kind-ending)" },
};

export default function DialogueNode({ id, data, selected }) {
  const updateNodeInternals = useUpdateNodeInternals();
  const [showAllBeats, setShowAllBeats] = useState(false);

  const beats = getNodeBeats(data);
  const visibleBeats = showAllBeats ? beats : beats.slice(0, PREVIEW_LIMIT);
  const hiddenBeatCount = Math.max(0, beats.length - PREVIEW_LIMIT);
  const castList = data._cast || [];

  const choices = data.choices || [];
  const tags = data.tags || [];
  const kind = KIND_META[data.kind] || KIND_META.dialogue;
  const isEnding = data.kind === "ending";
  const isCollapsed = Boolean(data.collapsed);
  const descendantCount = data.descendantCount || 0;
  const hasChildren = descendantCount > 0;
  const leadSpeaker = getNodeLeadSpeaker(data);

  useEffect(() => {
    updateNodeInternals(id);
  }, [id, beats.length, showAllBeats, choices.length, data.kind, data.image, isCollapsed, updateNodeInternals]);

  return (
    <div
      className="story-node"
      style={{
        width: "315px",
        background: "var(--node-bg)",
        border: selected ? `2px solid ${kind.color}` : "1px solid var(--node-border)",
        borderTop: `4px solid ${kind.color}`,
        borderRadius: "10px",
        color: "var(--text-main)",
        fontSize: "0.85rem",
        overflow: "visible",
        boxShadow: selected
          ? "var(--node-glow), var(--shadow)"
          : isCollapsed && hasChildren
          ? "5px 5px 0 var(--bg-surface), 6px 6px 0 var(--accent), var(--shadow)"
          : "var(--shadow)",
      }}
    >
      {/* Incoming wire anchor (Left — Horizontal Flow) */}
      <Handle
        type="target"
        position={Position.Left}
        style={{
          background: "var(--text-main)",
          width: 11,
          height: 11,
          border: "2px solid var(--node-bg)",
        }}
      />

      {/* Optional Scene Artwork / Game Screenshot Banner */}
      {data.image && (
        <div
          style={{
            position: "relative",
            width: "100%",
            height: "126px",
            overflow: "hidden",
            borderBottom: "1px solid var(--border)",
            background: "#000",
          }}
        >
          <img
            src={data.image}
            alt={data.title || data.speaker || "Scene preview"}
            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
          />
          {data.mood && (
            <span
              style={{
                position: "absolute",
                top: "7px",
                right: "7px",
                fontFamily: "var(--font-mono)",
                fontSize: "0.64rem",
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                padding: "0.18rem 0.48rem",
                borderRadius: "999px",
                background: "rgba(0, 0, 0, 0.72)",
                color: "#ffffff",
                border: "1px solid rgba(255, 255, 255, 0.25)",
                backdropFilter: "blur(4px)",
              }}
            >
              {data.mood}
            </span>
          )}
        </div>
      )}

      {/* Header: Avatar + Speaker + Node Kind Badge */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "0.5rem",
          padding: "0.5rem 0.75rem",
          background: "var(--bg-surface)",
          borderBottom: "1px solid var(--border)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.55rem", minWidth: 0 }}>
          {data.castAvatar ? (
            <img
              src={data.castAvatar}
              alt={data.speaker || "Speaker"}
              className="cast-avatar"
              style={{ width: 26, height: 26, borderColor: data.castColor || kind.color }}
            />
          ) : data.castColor ? (
            <span
              className="cast-avatar cast-avatar-fallback"
              style={{
                width: 26,
                height: 26,
                fontSize: "0.72rem",
                borderColor: data.castColor,
                color: data.castColor,
              }}
            >
              {(data.speaker || "?").charAt(0).toUpperCase()}
            </span>
          ) : null}

          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontFamily: "var(--font-display)",
                fontWeight: 700,
                fontSize: "0.9rem",
                color: data.title ? "var(--text-main)" : data.castColor || kind.color,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {data.title || leadSpeaker}
            </div>
            {data.title && (
              <div
                style={{
                  fontSize: "0.7rem",
                  color: "var(--text-muted)",
                  fontFamily: "var(--font-mono)",
                }}
              >
                {beats.length} {beats.length === 1 ? "beat" : "beats"}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "0.3rem", flexShrink: 0 }}>
          {!data.title && beats.length > 1 && (
            <span
              style={{
                fontFamily: "var(--font-mono)",
                fontSize: "0.62rem",
                padding: "0.14rem 0.4rem",
                borderRadius: "999px",
                background: "var(--bg-panel)",
                border: "1px solid var(--border)",
                color: "var(--text-muted)",
              }}
            >
              {beats.length}×
            </span>
          )}
          {!data.image && data.mood && (
            <span
              style={{
                fontFamily: "var(--font-mono)",
                fontSize: "0.62rem",
                padding: "0.14rem 0.4rem",
                borderRadius: "999px",
                background: "var(--bg-panel)",
                border: "1px solid var(--border)",
                color: "var(--text-muted)",
              }}
            >
              {data.mood}
            </span>
          )}
          <span
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: "0.62rem",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              padding: "0.14rem 0.44rem",
              borderRadius: "999px",
              border: `1px solid ${kind.color}`,
              color: kind.color,
            }}
          >
            {kind.label}
          </span>
        </div>
      </div>

      {/* Location & Audio Cue Strip */}
      {(data.location || data.audioCue) && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "0.55rem",
            padding: "0.35rem 0.75rem",
            borderBottom: "1px solid var(--border)",
            fontFamily: "var(--font-mono)",
            fontSize: "0.68rem",
            color: "var(--text-muted)",
            background: "var(--bg-panel)",
          }}
        >
          {data.location && <span>◎ {data.location}</span>}
          {data.audioCue && <span>♪ {data.audioCue}</span>}
        </div>
      )}

      {/* Multi-Beat Script Body */}
      <div className="beat-stack">
        {visibleBeats.length === 0 ? (
          <div style={{ color: "var(--text-muted)", fontStyle: "italic", fontSize: "0.8rem" }}>
            Click to write script beats...
          </div>
        ) : (
          visibleBeats.map((beat) => {
            const bMeta = BEAT_TYPE_MAP[beat.type] || BEAT_TYPE_MAP.dialogue;
            const char = findCastForBeat(beat, castList);

            if (beat.type === "action") {
              return (
                <div key={beat.id} className="beat-item beat-action">
                  [{beat.text || "Stage direction..."}]
                </div>
              );
            }

            if (beat.type === "sfx") {
              return (
                <div key={beat.id} className="beat-item beat-sfx">
                  <span>SFX</span> {beat.text || "Sound cue..."}
                </div>
              );
            }

            if (beat.type === "ui") {
              return (
                <div key={beat.id} className="beat-item beat-ui">
                  <div className="beat-ui-header">
                    <span>{beat.speaker || "UI"}</span>
                    {beat.delivery && <span>· {beat.delivery}</span>}
                  </div>
                  <div>{beat.text || "Message text..."}</div>
                </div>
              );
            }

            if (beat.type === "thought") {
              return (
                <div key={beat.id} className="beat-item beat-thought">
                  <div className="beat-speaker-line">
                    <span style={{ color: char?.color || bMeta.color }}>
                      {beat.speaker || "Inner Thought"}
                    </span>
                    <span className="beat-delivery">
                      {beat.delivery ? `(${beat.delivery})` : "(thinking)"}
                    </span>
                  </div>
                  <div>{beat.text || "..."}</div>
                </div>
              );
            }

            // Default: Spoken Dialogue
            return (
              <div key={beat.id} className="beat-item">
                <div className="beat-speaker-line">
                  <span style={{ color: char?.color || bMeta.color }}>
                    {beat.speaker || "Character"}
                  </span>
                  {beat.delivery && <span className="beat-delivery">({beat.delivery})</span>}
                </div>
                <div>{beat.text || "..."}</div>
              </div>
            );
          })
        )}

        {hiddenBeatCount > 0 && (
          <button
            type="button"
            className="nodrag nopan beat-expand-btn"
            onClick={(e) => {
              e.stopPropagation();
              setShowAllBeats((prev) => !prev);
            }}
          >
            {showAllBeats
              ? "▴ Show compact preview"
              : `▾ +${hiddenBeatCount} more ${hiddenBeatCount === 1 ? "beat" : "beats"} in scene`}
          </button>
        )}
      </div>

      {/* Tags & Director Note */}
      {(tags.length > 0 || data.notes) && (
        <div
          style={{
            padding: "0 0.75rem 0.6rem",
            display: "flex",
            flexDirection: "column",
            gap: "0.4rem",
          }}
        >
          {tags.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
              {tags.map((tag, idx) => (
                <span
                  key={`${tag}-${idx}`}
                  style={{
                    fontFamily: "var(--font-mono)",
                    fontSize: "0.65rem",
                    padding: "0.12rem 0.42rem",
                    borderRadius: "4px",
                    background: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}

          {data.notes && (
            <div
              style={{
                fontSize: "0.72rem",
                color: "var(--text-muted)",
                borderLeft: "2px solid var(--border)",
                paddingLeft: "0.45rem",
                fontStyle: "italic",
                overflow: "hidden",
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
              }}
            >
              ✎ {data.notes}
            </div>
          )}
        </div>
      )}

      {/* Branching Choices OR Ending Tag OR Linear Right Handle */}
      {choices.length > 0 ? (
        <div style={{ borderTop: "1px solid var(--border)", padding: "0.4rem 0" }}>
          {choices.map((choice) => (
            <div
              key={choice.id}
              style={{
                position: "relative",
                padding: "0.38rem 1.45rem 0.38rem 0.75rem",
                fontSize: "0.8rem",
                color: "var(--choice)",
                display: "flex",
                alignItems: "center",
                gap: "0.35rem",
                flexWrap: "wrap",
              }}
            >
              <span>↳ {choice.text || "Empty choice"}</span>
              {choice.condition && (
                <span
                  style={{
                    fontFamily: "var(--font-mono)",
                    fontSize: "0.64rem",
                    padding: "0.08rem 0.36rem",
                    borderRadius: "4px",
                    border: "1px solid var(--border)",
                    color: "var(--text-muted)",
                    background: "var(--bg-surface)",
                  }}
                >
                  [{choice.condition}]
                </span>
              )}
              <Handle
                type="source"
                position={Position.Right}
                id={choice.id}
                style={{
                  background: "var(--choice-handle)",
                  width: 11,
                  height: 11,
                  right: -6,
                  border: "2px solid var(--node-bg)",
                }}
              />
            </div>
          ))}
        </div>
      ) : isEnding ? (
        <div
          style={{
            borderTop: "1px solid var(--border)",
            padding: "0.38rem 0.75rem",
            fontFamily: "var(--font-mono)",
            fontSize: "0.68rem",
            textTransform: "uppercase",
            letterSpacing: "0.08em",
            color: "var(--kind-ending)",
            textAlign: "center",
          }}
        >
          ■ End of Branch
        </div>
      ) : (
        <Handle
          type="source"
          position={Position.Right}
          style={{
            background: kind.color,
            width: 11,
            height: 11,
            border: "2px solid var(--node-bg)",
          }}
        />
      )}

      {/* Mindmap Branch Collapse / Expand Bar */}
      {hasChildren && (
        <div
          style={{
            borderTop: "1px solid var(--border)",
            padding: "0.35rem 0.65rem",
            display: "flex",
            justifyContent: "flex-end",
            background: isCollapsed ? "var(--accent-soft)" : "transparent",
          }}
        >
          <button
            type="button"
            className="nodrag nopan"
            onClick={(e) => {
              e.stopPropagation();
              data.onToggleCollapse?.(id);
            }}
            style={{
              padding: "0.18rem 0.55rem",
              fontFamily: "var(--font-mono)",
              fontSize: "0.7rem",
              borderRadius: "999px",
              borderColor: isCollapsed ? "var(--accent)" : "var(--border)",
              color: isCollapsed ? "var(--accent)" : "var(--text-muted)",
              background: "var(--bg-panel)",
            }}
          >
            {isCollapsed ? `▸ Expand (${descendantCount})` : `▾ Collapse (${descendantCount})`}
          </button>
        </div>
      )}
    </div>
  );
}