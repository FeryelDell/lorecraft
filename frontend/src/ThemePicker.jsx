import { useEffect, useRef, useState } from "react";
import { THEMES } from "./themes";

export default function ThemePicker({ theme, onChange }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const current = THEMES.find((t) => t.id === theme) || THEMES[0];

  // Close popover when clicking outside or pressing Escape
  useEffect(() => {
    if (!open) return;

    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    function handleKeyDown(e) {
      if (e.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} style={{ position: "relative" }}>
      {/* Trigger Pill */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="theme-trigger"
        aria-expanded={open}
      >
        <span className="swatch-dots">
          {current.swatches.slice(1, 4).map((hex, i) => (
            <span key={i} className="swatch-dot" style={{ background: hex }} />
          ))}
        </span>
        <span>{current.name}</span>
        <span style={{ fontSize: "0.7rem", opacity: 0.7 }}>{open ? "▲" : "▼"}</span>
      </button>

      {/* Floating Studio Popover */}
      {open && (
        <div className="theme-popover">
          <div className="theme-popover-title">Studio Aesthetic</div>
          <div className="theme-grid">
            {THEMES.map((t) => {
              const isActive = t.id === current.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    onChange(t.id);
                    setOpen(false);
                  }}
                  className={`theme-card ${isActive ? "active" : ""}`}
                >
                  {/* Mini Visual Canvas Preview */}
                  <div
                    className="theme-preview"
                    style={{
                      background: t.swatches[0],
                      borderColor: isActive ? t.swatches[1] : "var(--border)",
                    }}
                  >
                    <span
                      className="preview-node"
                      style={{ borderTopColor: t.swatches[1], background: "rgba(255,255,255,0.08)" }}
                    />
                    <span className="preview-wire" style={{ background: t.swatches[2] }} />
                    <span
                      className="preview-node"
                      style={{ borderTopColor: t.swatches[3], background: "rgba(255,255,255,0.08)" }}
                    />
                  </div>

                  <div className="theme-card-info">
                    <div className="theme-card-name">
                      <span>{t.name}</span>
                      {isActive && <span style={{ color: "var(--accent)" }}>●</span>}
                    </div>
                    <span className="theme-card-tagline">{t.tagline}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}