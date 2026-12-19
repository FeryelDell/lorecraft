import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  MiniMap,
  Panel,
  addEdge,
  useNodesState,
  useEdgesState,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { apiRequest } from "./api";
import DialogueNode from "./DialogueNode";
import ThemePicker from "./ThemePicker";
import CanvasDock from "./CanvasDock";
import CastModal, { DEFAULT_CAST } from "./CastModal";
import { THEMES } from "./themes";
import { compressImageToDataUrl } from "./imageUtils";
import { autoLayoutHorizontal } from "./layoutUtils";
import BeatListEditor from "./BeatListEditor";
import { createBeat, getNodeBeats, getNodeLeadSpeaker } from "./beatUtils";

const EDGE_TYPES = [
  { id: "default", label: "Curved" },
  { id: "smoothstep", label: "Stepped" },
  { id: "straight", label: "Straight" },
];

const MOOD_OPTIONS = [
  "",
  "Neutral",
  "Tense",
  "Mysterious",
  "Angry",
  "Hopeful",
  "Melancholic",
  "Urgent",
  "Sarcastic",
];

const GRID_VARIANTS = {
  dots: BackgroundVariant.Dots,
  lines: BackgroundVariant.Lines,
  cross: BackgroundVariant.Cross,
};

const nodeTypes = {
  dialogue: DialogueNode,
};

const NODE_KINDS = [
  { id: "dialogue", label: "Dialogue" },
  { id: "narration", label: "Narration" },
  { id: "action", label: "Action" },
  { id: "ending", label: "Ending" },
];

const STARTER_NODES = [
  {
    id: "node-start",
    type: "dialogue",
    position: { x: 60, y: 160 },
    data: {
      kind: "narration",
      title: "Scene 1 — Opening",
      speaker: "Narrator",
      beats: [
        {
          id: "beat-start-1",
          type: "action",
          speaker: "",
          delivery: "",
          text: "Rain taps against the window. A sealed dossier sits on your desk.",
        },
        {
          id: "beat-start-2",
          type: "thought",
          speaker: "Protagonist",
          delivery: "tired",
          text: "No return address. Nobody leaves paper files anymore unless it's trouble.",
        },
      ],
      choices: [
        { id: "choice-open", text: "Break the seal" },
        { id: "choice-ignore", text: "Leave it untouched" },
      ],
    },
  },
  {
    id: "node-branch-a",
    type: "dialogue",
    position: { x: 450, y: 50 },
    data: {
      kind: "dialogue",
      title: "The Keycard",
      speaker: "Protagonist",
      beats: [
        {
          id: "beat-a-1",
          type: "dialogue",
          speaker: "Protagonist",
          delivery: "quietly",
          text: "Inside is a matte-black keycard and a single coordinate in Sector 4.",
        },
      ],
      choices: [],
    },
  },
  {
    id: "node-branch-b",
    type: "dialogue",
    position: { x: 450, y: 290 },
    data: {
      kind: "action",
      title: "Incoming Alert",
      speaker: "Protagonist",
      beats: [
        {
          id: "beat-b-1",
          type: "sfx",
          speaker: "",
          delivery: "",
          text: "BZZZT BZZZT — phone vibrates on the table",
        },
        {
          id: "beat-b-2",
          type: "ui",
          speaker: "Unknown",
          delivery: "SMS",
          text: "You didn't open it yet. Look out the window.",
        },
      ],
      choices: [],
    },
  },
];

const STARTER_EDGES = [
  {
    id: "edge-start-a",
    source: "node-start",
    sourceHandle: "choice-open",
    target: "node-branch-a",
    animated: true,
  },
  {
    id: "edge-start-b",
    source: "node-start",
    sourceHandle: "choice-ignore",
    target: "node-branch-b",
    animated: true,
  },
];

// BFS graph traversal: computes which nodes/edges are hidden by collapsed parents
function computeGraphVisibility(nodes, edges) {
  const childrenByParent = new Map();
  const incomingCount = new Map();

  nodes.forEach((n) => {
    childrenByParent.set(n.id, []);
    incomingCount.set(n.id, 0);
  });

  edges.forEach((e) => {
    if (childrenByParent.has(e.source) && incomingCount.has(e.target)) {
      childrenByParent.get(e.source).push(e.target);
      incomingCount.set(e.target, incomingCount.get(e.target) + 1);
    }
  });

  // 1. Count unique downstream descendants per node (for the "Collapse (N)" badge)
  const descendantCounts = new Map();
  nodes.forEach((startNode) => {
    const visited = new Set();
    const queue = [...(childrenByParent.get(startNode.id) || [])];
    while (queue.length > 0) {
      const curr = queue.shift();
      if (curr === startNode.id || visited.has(curr)) continue;
      visited.add(curr);
      (childrenByParent.get(curr) || []).forEach((next) => queue.push(next));
    }
    descendantCounts.set(startNode.id, visited.size);
  });

  // 2. Walk from root nodes (0 incoming edges) and stop at any collapsed node
  const collapsedSet = new Set(nodes.filter((n) => n.data?.collapsed).map((n) => n.id));
  const visible = new Set();
  const queue = [];

  nodes.forEach((n) => {
    if ((incomingCount.get(n.id) || 0) === 0) {
      visible.add(n.id);
      queue.push(n.id);
    }
  });

  while (queue.length > 0) {
    const curr = queue.shift();
    if (collapsedSet.has(curr)) continue;
    (childrenByParent.get(curr) || []).forEach((childId) => {
      if (!visible.has(childId)) {
        visible.add(childId);
        queue.push(childId);
      }
    });
  }

  const hiddenNodeIds = new Set();
  if (collapsedSet.size > 0) {
    nodes.forEach((n) => {
      if (!visible.has(n.id)) hiddenNodeIds.add(n.id);
    });
  }

  const hiddenEdgeIds = new Set();
  edges.forEach((e) => {
    if (hiddenNodeIds.has(e.source) || hiddenNodeIds.has(e.target) || collapsedSet.has(e.source)) {
      hiddenEdgeIds.add(e.id);
    }
  });

  return { hiddenNodeIds, hiddenEdgeIds, descendantCounts };
}

function normalizeNodes(rawNodes) {
  if (!rawNodes || rawNodes.length === 0) return STARTER_NODES;
  return rawNodes.map((n) => {
    const beats = getNodeBeats(n.data);
    return {
      ...n,
      type: "dialogue",
      data: {
        kind: n.data?.kind ?? "dialogue",
        title: n.data?.title ?? "",
        speaker: getNodeLeadSpeaker({ ...n.data, beats }),
        characterId: n.data?.characterId ?? "",
        mood: n.data?.mood ?? "",
        location: n.data?.location ?? "",
        audioCue: n.data?.audioCue ?? "",
        image: n.data?.image ?? "",
        tags: Array.isArray(n.data?.tags) ? n.data.tags : [],
        notes: n.data?.notes ?? "",
        collapsed: Boolean(n.data?.collapsed),
        beats,
        choices: n.data?.choices ?? [],
      },
    };
  });
}

export default function StoryEditor({
  project,
  isGuest,
  token,
  theme,
  onThemeChange,
  onBack,
  onProjectSaved,
}) {
  const hasSavedNodes = project.graph_data?.nodes?.length > 0;
  const [nodes, setNodes, onNodesChange] = useNodesState(() =>
    normalizeNodes(project.graph_data?.nodes)
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState(
    hasSavedNodes ? project.graph_data?.edges || [] : STARTER_EDGES
  );
  const [cast, setCast] = useState(() =>
    Array.isArray(project.graph_data?.cast) ? project.graph_data.cast : DEFAULT_CAST
  );
  const [castOpen, setCastOpen] = useState(false);
  const [rfInstance, setRfInstance] = useState(null);

  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState(null);
  const [inspectorTab, setInspectorTab] = useState("scene");
  const [imageError, setImageError] = useState("");
  const [saveStatus, setSaveStatus] = useState("");

  // Undo / Redo snapshot stack (capped at 40 steps)
  const [history, setHistory] = useState({ past: [], future: [] });
  const latestRef = useRef({});

  const pushHistory = useCallback(() => {
    const snap = structuredClone({
      nodes: latestRef.current.nodes || [],
      edges: latestRef.current.edges || [],
    });
    setHistory((h) => ({
      past: [...h.past.slice(-39), snap],
      future: [],
    }));
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.past.length === 0) return h;
      const previous = h.past[h.past.length - 1];
      const current = structuredClone({
        nodes: latestRef.current.nodes || [],
        edges: latestRef.current.edges || [],
      });
      setNodes(previous.nodes);
      setEdges(previous.edges);
      setSaveStatus("Undid last change");
      return {
        past: h.past.slice(0, -1),
        future: [current, ...h.future.slice(0, 39)],
      };
    });
  }, [setNodes, setEdges]);

  const handleRedo = useCallback(() => {
    setHistory((h) => {
      if (h.future.length === 0) return h;
      const next = h.future[0];
      const current = structuredClone({
        nodes: latestRef.current.nodes || [],
        edges: latestRef.current.edges || [],
      });
      setNodes(next.nodes);
      setEdges(next.edges);
      setSaveStatus("Redid change");
      return {
        past: [...h.past.slice(-39), current],
        future: h.future.slice(1),
      };
    });
  }, [setNodes, setEdges]);

  const activeThemeObj = THEMES.find((t) => t.id === theme) || THEMES[0];

  const handleToggleCollapse = useCallback(
    (nodeId) => {
      setNodes((prev) =>
        prev.map((n) =>
          n.id === nodeId
            ? { ...n, data: { ...n.data, collapsed: !n.data?.collapsed } }
            : n
        )
      );
      setSaveStatus("Unsaved changes");
    },
    [setNodes]
  );

  function handleSetAllCollapsed(collapsed) {
    setNodes((prev) =>
      prev.map((n) => ({
        ...n,
        data: { ...n.data, collapsed },
      }))
    );
  }

  function handleAutoArrange() {
    pushHistory();
    setNodes((prev) => autoLayoutHorizontal(prev, edges));
    setSaveStatus("Mindmap arranged");
    setTimeout(() => rfInstance?.fitView({ padding: 0.2, duration: 300 }), 40);
  }

  // Cast CRUD (renaming a character syncs all matching nodes automatically)
  function handleAddCharacter(newChar) {
    setCast((prev) => [...prev, newChar]);
    setSaveStatus("Unsaved changes");
  }

  function handleUpdateCharacter(charId, patch) {
    const oldChar = cast.find((c) => c.id === charId);
    setCast((prev) => prev.map((c) => (c.id === charId ? { ...c, ...patch } : c)));
    if (patch.name !== undefined && oldChar && patch.name !== oldChar.name) {
      setNodes((prev) =>
        prev.map((n) => {
          const updatedBeats = getNodeBeats(n.data).map((b) =>
            b.characterId === charId || b.speaker === oldChar.name
              ? { ...b, characterId: charId, speaker: patch.name }
              : b
          );
          return {
            ...n,
            data: {
              ...n.data,
              beats: updatedBeats,
              speaker: getNodeLeadSpeaker({ ...n.data, beats: updatedBeats }),
            },
          };
        })
      );
    }
    setSaveStatus("Unsaved changes");
  }

  function handleDeleteCharacter(charId) {
    setCast((prev) => prev.filter((c) => c.id !== charId));
    setSaveStatus("Unsaved changes");
  }

  // Wire Editing Handlers
  function handleUpdateSelectedEdge(patch) {
    setEdges((prev) =>
      prev.map((e) => (e.id === selectedEdgeId ? { ...e, ...patch } : e))
    );
    setSaveStatus("Unsaved changes");
  }

  function handleDeleteSelectedEdge() {
    if (!selectedEdgeId) return;
    pushHistory();
    setEdges((prev) => prev.filter((e) => e.id !== selectedEdgeId));
    setSelectedEdgeId(null);
    setSaveStatus("Unsaved changes");
  }

  const { hiddenNodeIds, hiddenEdgeIds, descendantCounts } = useMemo(
    () => computeGraphVisibility(nodes, edges),
    [nodes, edges]
  );

  // Inject live cast portraits, colors & collapse metadata without polluting saved JSON
  const displayNodes = useMemo(() => {
    const castById = new Map(cast.map((c) => [c.id, c]));
    const castByName = new Map(
      cast.map((c) => [(c.name || "").trim().toLowerCase(), c])
    );

    return nodes.map((n) => {
      const matchedChar =
        (n.data?.characterId && castById.get(n.data.characterId)) ||
        castByName.get((n.data?.speaker || "").trim().toLowerCase()) ||
        null;

      return {
        ...n,
        hidden: hiddenNodeIds.has(n.id),
        data: {
          ...n.data,
          _cast: cast,
          castColor: matchedChar?.color || "",
          castAvatar: matchedChar?.avatar || "",
          descendantCount: descendantCounts.get(n.id) || 0,
          onToggleCollapse: handleToggleCollapse,
        },
      };
    });
  }, [nodes, cast, hiddenNodeIds, descendantCounts, handleToggleCollapse]);

  const displayEdges = useMemo(
    () =>
      edges.map((e) => ({
        ...e,
        hidden: hiddenEdgeIds.has(e.id),
        labelStyle: {
          fill: "var(--text-main)",
          fontSize: 11,
          fontWeight: 600,
          fontFamily: "var(--font-mono)",
        },
        labelBgStyle: {
          fill: "var(--bg-panel)",
          stroke: "var(--border)",
          fillOpacity: 0.94,
        },
        labelBgPadding: [6, 4],
        labelBgBorderRadius: 6,
      })),
    [edges, hiddenEdgeIds]
  );

  const selectedNode =
    selectedNodeId && !hiddenNodeIds.has(selectedNodeId)
      ? nodes.find((n) => n.id === selectedNodeId)
      : null;

  const selectedEdge =
    selectedEdgeId && !hiddenEdgeIds.has(selectedEdgeId)
      ? edges.find((e) => e.id === selectedEdgeId)
      : null;

  const onConnect = useCallback(
    (connection) => {
      pushHistory();
      setEdges((eds) => addEdge({ ...connection, animated: true }, eds));
      setSaveStatus("Unsaved changes");
    },
    [pushHistory, setEdges]
  );

  function updateSelectedNodeData(updater) {
    setNodes((prev) =>
      prev.map((node) =>
        node.id === selectedNodeId ? { ...node, data: updater(node.data) } : node
      )
    );
    setSaveStatus("Unsaved changes");
  }

  // Spawn horizontally to the right of the selected node, fanning siblings up & down
  function handleAddNode() {
    pushHistory();
    const id = `node-${Date.now()}`;
    let x = 120 + nodes.length * 40;
    let y = 140 + (nodes.length % 3) * 140;

    if (selectedNode) {
      const siblingCount = edges.filter((e) => e.source === selectedNode.id).length;
      const offsetDirection = siblingCount % 2 === 0 ? -1 : 1;
      const tier = Math.ceil(siblingCount / 2);
      x = selectedNode.position.x + 360;
      y = selectedNode.position.y + (siblingCount === 0 ? 0 : offsetDirection * tier * 170);
    }

    const newNode = {
      id,
      type: "dialogue",
      position: { x, y },
      data: {
        kind: "dialogue",
        title: "",
        speaker: cast[0]?.name || "Character",
        characterId: cast[0]?.id || "",
        beats: [
          createBeat("dialogue", {
            speaker: cast[0]?.name || "Character",
            characterId: cast[0]?.id || "",
            text: "Write dialogue line here...",
          }),
        ],
        choices: [],
      },
    };
    setNodes((prev) => [...prev, newNode]);
    setSelectedNodeId(id);
    setSaveStatus("Unsaved changes");
  }

  function handleAddChoice() {
    const newChoice = { id: `choice-${Date.now()}`, text: "New player choice..." };
    updateSelectedNodeData((d) => ({
      ...d,
      choices: [...(d.choices || []), newChoice],
    }));
  }

  function handleChoiceTextChange(choiceId, text) {
    updateSelectedNodeData((d) => ({
      ...d,
      choices: d.choices.map((c) => (c.id === choiceId ? { ...c, text } : c)),
    }));
  }

  function handleChoiceConditionChange(choiceId, condition) {
    updateSelectedNodeData((d) => ({
      ...d,
      choices: d.choices.map((c) => (c.id === choiceId ? { ...c, condition } : c)),
    }));
  }

  async function handleImageUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageError("");
    try {
      const compressedDataUrl = await compressImageToDataUrl(file);
      updateSelectedNodeData((d) => ({ ...d, image: compressedDataUrl }));
    } catch (err) {
      setImageError(err.message);
    } finally {
      e.target.value = "";
    }
  }

  function handleDeleteChoice(choiceId) {
    updateSelectedNodeData((d) => ({
      ...d,
      choices: d.choices.filter((c) => c.id !== choiceId),
    }));
    setEdges((prev) =>
      prev.filter((e) => !(e.source === selectedNodeId && e.sourceHandle === choiceId))
    );
  }

  function handleDeleteNode() {
    pushHistory();
    setNodes((prev) => prev.filter((n) => n.id !== selectedNodeId));
    setEdges((prev) =>
      prev.filter((e) => e.source !== selectedNodeId && e.target !== selectedNodeId)
    );
    setSelectedNodeId(null);
    setSaveStatus("Unsaved changes");
  }

  async function handleSave() {
    const updatedGraph = { nodes, edges, cast };

    if (isGuest) {
      onProjectSaved({ ...project, graph_data: updatedGraph });
      setSaveStatus("Saved locally (Guest)");
      return;
    }

    setSaveStatus("Saving...");
    try {
      const updated = await apiRequest(
        `/projects/${project.id}`,
        {
          method: "PUT",
          body: JSON.stringify({
            title: project.title,
            graph_data: updatedGraph,
          }),
        },
        token
      );
      onProjectSaved(updated);
      setSaveStatus("Saved to cloud!");
    } catch (err) {
      setSaveStatus(`Save failed: ${err.message}`);
    }
  }

  // Keep latest state in a ref so global keyboard shortcuts never read stale closures
  latestRef.current = { nodes, edges, handleSave, handleUndo, handleRedo };

  useEffect(() => {
    function onKeyDown(e) {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;

      const key = e.key.toLowerCase();
      if (key === "s") {
        e.preventDefault();
        latestRef.current.handleSave();
        return;
      }

      // Let normal text Undo/Redo work when typing inside inputs or textareas
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        latestRef.current.handleUndo();
      } else if (key === "y" || (key === "z" && e.shiftKey)) {
        e.preventDefault();
        latestRef.current.handleRedo();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100vh", width: "100vw" }}>
      {/* Studio Top Bar */}
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "0.65rem 1.25rem",
          background: "var(--bg-panel)",
          borderBottom: "1px solid var(--border)",
          gap: "1rem",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.85rem" }}>
          <button onClick={onBack}>← Dashboard</button>
          <div>
            <strong style={{ fontSize: "0.95rem" }}>{project.title}</strong>
            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
              {saveStatus || (isGuest ? "Guest Sandbox" : `Cloud Project #${project.id}`)}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.past.length === 0}
            style={{ opacity: history.past.length === 0 ? 0.45 : 1, padding: "0.45rem 0.65rem" }}
            title="Undo (Ctrl+Z)"
          >
            ↶
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={history.future.length === 0}
            style={{ opacity: history.future.length === 0 ? 0.45 : 1, padding: "0.45rem 0.65rem" }}
            title="Redo (Ctrl+Y)"
          >
            ↷
          </button>

          <button type="button" onClick={() => setCastOpen(true)}>
            Cast ({cast.length})
          </button>

          <ThemePicker theme={theme} onChange={onThemeChange} />

          <button onClick={handleAddNode} className="btn-accent">
            + Add Node
          </button>
          <button onClick={handleSave} className="btn-primary" title="Save Story (Ctrl+S)">
            Save Story
          </button>
        </div>
      </header>

      {/* Workspace: Canvas + Right Inspector */}
      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
        <div style={{ flex: 1, height: "100%" }}>
          <ReactFlow
            nodes={displayNodes}
            edges={displayEdges}
            nodeTypes={nodeTypes}
            onInit={setRfInstance}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeDragStart={pushHistory}
            onConnect={onConnect}
            onNodeClick={(_, node) => {
              setSelectedNodeId(node.id);
              setSelectedEdgeId(null);
            }}
            onEdgeClick={(_, edge) => {
              setSelectedEdgeId(edge.id);
              setSelectedNodeId(null);
            }}
            onPaneClick={() => {
              setSelectedNodeId(null);
              setSelectedEdgeId(null);
            }}
            colorMode={activeThemeObj.mode}
            fitView
          >
            <Background
              id="grid-minor"
              variant={GRID_VARIANTS[activeThemeObj.grid] || BackgroundVariant.Dots}
              gap={activeThemeObj.grid === "lines" ? 24 : 22}
              size={activeThemeObj.grid === "lines" ? 1 : 1.5}
              color="var(--dot-color)"
            />
            {activeThemeObj.grid === "lines" && (
              <Background
                id="grid-major"
                variant={BackgroundVariant.Lines}
                gap={120}
                size={1.2}
                color="var(--grid-major)"
              />
            )}
            <CanvasDock />
            <MiniMap nodeColor="var(--accent)" maskColor="rgba(0, 0, 0, 0.35)" />

            {/* Floating Studio HUD + Tree Controls */}
            <Panel position="top-left">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.6rem",
                  background: "var(--bg-panel)",
                  border: "1px solid var(--border)",
                  borderRadius: "9px",
                  padding: "0.4rem 0.65rem",
                  fontSize: "0.78rem",
                  color: "var(--text-muted)",
                  boxShadow: "var(--shadow)",
                }}
              >
                <span>
                  <strong style={{ color: "var(--text-main)" }}>{nodes.length}</strong> nodes ·{" "}
                  <strong style={{ color: "var(--text-main)" }}>{edges.length}</strong> links
                </span>
                <span style={{ opacity: 0.35 }}>|</span>
                <button
                  type="button"
                  onClick={() => handleSetAllCollapsed(false)}
                  style={{ padding: "0.2rem 0.5rem", fontSize: "0.72rem" }}
                >
                  Expand All
                </button>
                <button
                  type="button"
                  onClick={() => handleSetAllCollapsed(true)}
                  style={{ padding: "0.2rem 0.5rem", fontSize: "0.72rem" }}
                >
                  Collapse All
                </button>
                <span style={{ opacity: 0.35 }}>|</span>
                <button
                  type="button"
                  onClick={handleAutoArrange}
                  className="btn-accent"
                  style={{ padding: "0.2rem 0.55rem", fontSize: "0.72rem" }}
                  title="Auto-arrange branches left to right"
                >
                  ⇄ Tidy Mindmap
                </button>
              </div>
            </Panel>
          </ReactFlow>
        </div>

        {/* Right-Hand Node Inspector */}
        <aside
          style={{
            width: "340px",
            background: "var(--bg-panel)",
            borderLeft: "1px solid var(--border)",
            padding: "1.25rem",
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            gap: "1.1rem",
          }}
        >
          {selectedEdge ? (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ fontSize: "1rem" }}>Wire Inspector</h3>
                <button
                  type="button"
                  onClick={handleDeleteSelectedEdge}
                  className="btn-danger"
                  style={{ padding: "0.3rem 0.6rem", fontSize: "0.78rem" }}
                >
                  Delete Wire
                </button>
              </div>

              <div
                style={{
                  padding: "0.65rem 0.75rem",
                  background: "var(--bg-app)",
                  border: "1px solid var(--border)",
                  borderRadius: "8px",
                  fontSize: "0.78rem",
                  color: "var(--text-muted)",
                  fontFamily: "var(--font-mono)",
                }}
              >
                <div>
                  FROM:{" "}
                  <strong style={{ color: "var(--text-main)" }}>
                    {(() => {
                      const src = nodes.find((n) => n.id === selectedEdge.source);
                      return src ? src.data?.title || getNodeLeadSpeaker(src.data) : selectedEdge.source;
                    })()}
                  </strong>
                </div>
                <div style={{ marginTop: "0.25rem" }}>
                  TO:{" "}
                  <strong style={{ color: "var(--text-main)" }}>
                    {(() => {
                      const tgt = nodes.find((n) => n.id === selectedEdge.target);
                      return tgt ? tgt.data?.title || getNodeLeadSpeaker(tgt.data) : selectedEdge.target;
                    })()}
                  </strong>
                </div>
              </div>

              <label style={{ display: "flex", flexDirection: "column", gap: "0.35rem", fontSize: "0.78rem", color: "var(--text-muted)" }}>
                Wire Label
                <input
                  type="text"
                  placeholder="e.g., +10 Trust, Secret Route..."
                  value={selectedEdge.label || ""}
                  onChange={(e) => handleUpdateSelectedEdge({ label: e.target.value })}
                />
              </label>

              <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>Wire Shape</span>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.35rem" }}>
                  {EDGE_TYPES.map((et) => {
                    const isActive = (selectedEdge.type || "default") === et.id;
                    return (
                      <button
                        key={et.id}
                        type="button"
                        onClick={() => handleUpdateSelectedEdge({ type: et.id })}
                        style={{
                          padding: "0.38rem 0.4rem",
                          fontSize: "0.76rem",
                          borderColor: isActive ? "var(--accent)" : "var(--border)",
                          color: isActive ? "var(--accent)" : "var(--text-muted)",
                          background: isActive ? "var(--bg-hover)" : "var(--bg-app)",
                        }}
                      >
                        {et.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label style={{ display: "flex", alignItems: "center", gap: "0.55rem", fontSize: "0.84rem", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={Boolean(selectedEdge.animated)}
                  onChange={(e) => handleUpdateSelectedEdge({ animated: e.target.checked })}
                />
                Animated flow dashes
              </label>
            </>
          ) : !selectedNode ? (
            <div style={{ color: "var(--text-muted)", fontSize: "0.9rem", marginTop: "2.5rem", textAlign: "center", lineHeight: 1.6 }}>
              <p style={{ color: "var(--text-main)", fontWeight: 600, marginBottom: "0.35rem" }}>
                Nothing Selected
              </p>
              <p>Click any <strong>card</strong> to edit dialogue & media, or click any <strong>wire</strong> to label, restyle, or delete it.</p>
              <p style={{ marginTop: "1rem", fontSize: "0.75rem", fontFamily: "var(--font-mono)" }}>
                Ctrl+S Save · Ctrl+Z Undo · Ctrl+Y Redo
              </p>
            </div>
          ) : (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ fontSize: "1rem" }}>Node Inspector</h3>
                <button
                  onClick={handleDeleteNode}
                  className="btn-danger"
                  style={{ padding: "0.3rem 0.6rem", fontSize: "0.78rem" }}
                >
                  Delete Node
                </button>
              </div>

              {/* Inspector Mode Tabs */}
              <div className="inspector-tabs">
                <button
                  type="button"
                  className={`inspector-tab ${inspectorTab === "scene" ? "active" : ""}`}
                  onClick={() => setInspectorTab("scene")}
                >
                  Script ({getNodeBeats(selectedNode.data).length})
                </button>
                <button
                  type="button"
                  className={`inspector-tab ${inspectorTab === "media" ? "active" : ""}`}
                  onClick={() => setInspectorTab("media")}
                >
                  World & Media
                </button>
                <button
                  type="button"
                  className={`inspector-tab ${inspectorTab === "choices" ? "active" : ""}`}
                  onClick={() => setInspectorTab("choices")}
                >
                  Choices ({(selectedNode.data.choices || []).length})
                </button>
              </div>

              {/* TAB 1: SCENE & DIALOGUE */}
              {inspectorTab === "scene" && (
                <>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                    <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>Node Type</span>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.4rem" }}>
                      {NODE_KINDS.map((k) => {
                        const isActive = (selectedNode.data.kind || "dialogue") === k.id;
                        return (
                          <button
                            key={k.id}
                            type="button"
                            onClick={() => updateSelectedNodeData((d) => ({ ...d, kind: k.id }))}
                            style={{
                              padding: "0.4rem 0.5rem",
                              fontSize: "0.78rem",
                              borderColor: isActive ? `var(--kind-${k.id})` : "var(--border)",
                              color: isActive ? `var(--kind-${k.id})` : "var(--text-muted)",
                              background: isActive ? "var(--bg-hover)" : "var(--bg-app)",
                            }}
                          >
                            {k.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <label style={{ display: "flex", flexDirection: "column", gap: "0.35rem", fontSize: "0.78rem", color: "var(--text-muted)" }}>
                    Scene Title / Beat ID
                    <input
                      type="text"
                      placeholder="e.g., Act I — Rainy Office"
                      value={selectedNode.data.title || ""}
                      onChange={(e) =>
                        updateSelectedNodeData((d) => ({ ...d, title: e.target.value }))
                      }
                    />
                  </label>

                  <label style={{ display: "flex", flexDirection: "column", gap: "0.35rem", fontSize: "0.78rem", color: "var(--text-muted)" }}>
                    Scene Mood / Tone
                    <select
                      value={selectedNode.data.mood || ""}
                      onChange={(e) =>
                        updateSelectedNodeData((d) => ({ ...d, mood: e.target.value }))
                      }
                    >
                      {MOOD_OPTIONS.map((m) => (
                        <option key={m || "none"} value={m}>
                          {m || "None"}
                        </option>
                      ))}
                    </select>
                  </label>

                  <BeatListEditor
                    beats={getNodeBeats(selectedNode.data)}
                    cast={cast}
                    onOpenCast={() => setCastOpen(true)}
                    onChangeBeats={(nextBeats) => {
                      const firstWithChar = nextBeats.find((b) => b.characterId);
                      updateSelectedNodeData((d) => ({
                        ...d,
                        beats: nextBeats,
                        speaker: getNodeLeadSpeaker({ ...d, beats: nextBeats }),
                        characterId: firstWithChar?.characterId || "",
                      }));
                    }}
                  />

                  <label style={{ display: "flex", flexDirection: "column", gap: "0.35rem", fontSize: "0.78rem", color: "var(--text-muted)" }}>
                    Director / Dev Notes
                    <textarea
                      rows={2}
                      placeholder="Camera angle, VFX cue, cutscene trigger..."
                      value={selectedNode.data.notes || ""}
                      onChange={(e) =>
                        updateSelectedNodeData((d) => ({ ...d, notes: e.target.value }))
                      }
                      style={{ resize: "vertical", fontSize: "0.82rem" }}
                    />
                  </label>
                </>
              )}

              {/* TAB 2: SCENE IMAGE & WORLD METADATA */}
              {inspectorTab === "media" && (
                <>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                    <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                      Scene Artwork / Game Screenshot
                    </span>

                    {selectedNode.data.image ? (
                      <div style={{ position: "relative", borderRadius: "8px", overflow: "hidden", border: "1px solid var(--border)" }}>
                        <img
                          src={selectedNode.data.image}
                          alt="Scene preview"
                          style={{ width: "100%", height: "130px", objectFit: "cover", display: "block" }}
                        />
                        <button
                          type="button"
                          onClick={() => updateSelectedNodeData((d) => ({ ...d, image: "" }))}
                          className="btn-danger"
                          style={{
                            position: "absolute",
                            top: "6px",
                            right: "6px",
                            padding: "0.2rem 0.5rem",
                            fontSize: "0.72rem",
                            background: "rgba(0,0,0,0.78)",
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    ) : (
                      <label
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          gap: "0.3rem",
                          padding: "1.1rem",
                          border: "1px dashed var(--border)",
                          borderRadius: "8px",
                          background: "var(--bg-app)",
                          cursor: "pointer",
                          textAlign: "center",
                          fontSize: "0.8rem",
                          color: "var(--text-muted)",
                        }}
                      >
                        <strong style={{ color: "var(--accent)" }}>↑ Upload Scene Image</strong>
                        <span style={{ fontSize: "0.72rem" }}>Auto-compressed for fast cloud saves</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleImageUpload}
                          style={{ display: "none" }}
                        />
                      </label>
                    )}

                    {imageError && (
                      <span style={{ color: "var(--danger)", fontSize: "0.76rem" }}>{imageError}</span>
                    )}

                    <input
                      type="url"
                      placeholder="Or paste an image URL (https://...)"
                      value={selectedNode.data.image?.startsWith("data:") ? "" : selectedNode.data.image || ""}
                      onChange={(e) =>
                        updateSelectedNodeData((d) => ({ ...d, image: e.target.value }))
                      }
                      style={{ fontSize: "0.8rem" }}
                    />
                  </div>

                  <label style={{ display: "flex", flexDirection: "column", gap: "0.35rem", fontSize: "0.78rem", color: "var(--text-muted)" }}>
                    Location / Setting
                    <input
                      type="text"
                      placeholder="e.g., Sector 4 Rooftop"
                      value={selectedNode.data.location || ""}
                      onChange={(e) =>
                        updateSelectedNodeData((d) => ({ ...d, location: e.target.value }))
                      }
                    />
                  </label>

                  <label style={{ display: "flex", flexDirection: "column", gap: "0.35rem", fontSize: "0.78rem", color: "var(--text-muted)" }}>
                    Audio / Music Cue
                    <input
                      type="text"
                      placeholder="e.g., rain_ambience_loop.wav"
                      value={selectedNode.data.audioCue || ""}
                      onChange={(e) =>
                        updateSelectedNodeData((d) => ({ ...d, audioCue: e.target.value }))
                      }
                    />
                  </label>

                  <label style={{ display: "flex", flexDirection: "column", gap: "0.35rem", fontSize: "0.78rem", color: "var(--text-muted)" }}>
                    Quest Tags (comma separated)
                    <input
                      type="text"
                      placeholder="main-quest, clue, boss-intro"
                      value={(selectedNode.data.tags || []).join(", ")}
                      onChange={(e) =>
                        updateSelectedNodeData((d) => ({
                          ...d,
                          tags: e.target.value
                            .split(",")
                            .map((t) => t.trim())
                            .filter(Boolean),
                        }))
                      }
                    />
                  </label>
                </>
              )}

              {/* TAB 3: BRANCHING CHOICES & CONDITIONS */}
              {inspectorTab === "choices" && (
                <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                      Branch Outputs
                    </span>
                    <button
                      type="button"
                      onClick={handleAddChoice}
                      style={{
                        padding: "0.28rem 0.65rem",
                        fontSize: "0.78rem",
                        color: "var(--choice)",
                        borderColor: "var(--choice-handle)",
                      }}
                    >
                      + Add Choice
                    </button>
                  </div>

                  {(selectedNode.data.choices || []).length === 0 ? (
                    <p style={{ fontSize: "0.78rem", color: "var(--text-muted)", lineHeight: 1.45 }}>
                      0 choices = linear flow from the right handle. Add choices to branch out horizontally.
                    </p>
                  ) : (
                    selectedNode.data.choices.map((choice) => (
                      <div
                        key={choice.id}
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "0.35rem",
                          padding: "0.55rem",
                          background: "var(--bg-app)",
                          border: "1px solid var(--border)",
                          borderRadius: "8px",
                        }}
                      >
                        <div style={{ display: "flex", gap: "0.4rem" }}>
                          <input
                            type="text"
                            placeholder="Choice dialogue..."
                            value={choice.text}
                            onChange={(e) => handleChoiceTextChange(choice.id, e.target.value)}
                            style={{ flex: 1, fontSize: "0.84rem" }}
                          />
                          <button
                            type="button"
                            onClick={() => handleDeleteChoice(choice.id)}
                            className="btn-danger"
                            style={{ padding: "0.3rem 0.55rem" }}
                            title="Remove choice"
                          >
                            ×
                          </button>
                        </div>
                        <input
                          type="text"
                          placeholder="Optional condition (e.g., Has Keycard, Speech 12)"
                          value={choice.condition || ""}
                          onChange={(e) => handleChoiceConditionChange(choice.id, e.target.value)}
                          style={{ fontSize: "0.76rem", fontFamily: "var(--font-mono)" }}
                        />
                      </div>
                    ))
                  )}
                </div>
              )}
            </>
          )}
        </aside>
      </div>

      {castOpen && (
        <CastModal
          cast={cast}
          onClose={() => setCastOpen(false)}
          onAddCharacter={handleAddCharacter}
          onUpdateCharacter={handleUpdateCharacter}
          onDeleteCharacter={handleDeleteCharacter}
        />
      )}
    </div>
  );
}