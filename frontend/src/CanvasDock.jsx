import { Panel, useReactFlow, useViewport } from "@xyflow/react";

export default function CanvasDock() {
  const { zoomIn, zoomOut, fitView, zoomTo } = useReactFlow();
  const { zoom } = useViewport();
  const zoomPercent = Math.round(zoom * 100);

  return (
    <Panel position="bottom-left">
      <div className="canvas-dock" role="toolbar" aria-label="Canvas zoom controls">
        <button
          type="button"
          className="dock-btn"
          onClick={() => zoomOut({ duration: 180 })}
          title="Zoom Out"
        >
          −
        </button>

        <button
          type="button"
          className="dock-btn dock-zoom-readout"
          onClick={() => zoomTo(1, { duration: 220 })}
          title="Reset zoom to 100%"
        >
          {zoomPercent}%
        </button>

        <button
          type="button"
          className="dock-btn"
          onClick={() => zoomIn({ duration: 180 })}
          title="Zoom In"
        >
          +
        </button>

        <span className="dock-divider" />

        <button
          type="button"
          className="dock-btn dock-fit-btn"
          onClick={() => fitView({ padding: 0.22, duration: 280 })}
          title="Fit entire story in view"
        >
          ⊞ Fit View
        </button>
      </div>
    </Panel>
  );
}