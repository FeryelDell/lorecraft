import { useEffect, useState } from "react";
import { apiRequest } from "./api";

function App() {
  // 1. Auth & Mode State (persisted in localStorage so refresh keeps you logged in)
  const [token, setToken] = useState(() => localStorage.getItem("lorecraft_token"));
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem("lorecraft_user");
    return saved ? JSON.parse(saved) : null;
  });
  const [isGuest, setIsGuest] = useState(false);

  // 2. Auth Form State
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  // 3. Projects State
  const [projects, setProjects] = useState([]);
  const [newTitle, setNewTitle] = useState("");
  const [activeProject, setActiveProject] = useState(null);

  // Load cloud projects automatically whenever a user logs in
  useEffect(() => {
    if (!token) return;
    apiRequest("/projects", {}, token)
      .then((data) => setProjects(data))
      .catch(() => handleLogout());
  }, [token]);

  // --- AUTH HANDLERS ---
  async function handleAuthSubmit(e) {
    e.preventDefault();
    setError("");
    const endpoint = isRegister ? "/register" : "/login";

    try {
      const data = await apiRequest(endpoint, {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      localStorage.setItem("lorecraft_token", data.access_token);
      localStorage.setItem("lorecraft_user", JSON.stringify(data.user));
      setToken(data.access_token);
      setUser(data.user);
      setIsGuest(false);
      setEmail("");
      setPassword("");
    } catch (err) {
      setError(err.message);
    }
  }

  function handleGuestMode() {
    setIsGuest(true);
    setProjects([
      {
        id: Date.now(),
        title: "Demo Quest (Guest Sandbox)",
        graph_data: { nodes: [], edges: [] },
      },
    ]);
  }

  function handleLogout() {
    localStorage.removeItem("lorecraft_token");
    localStorage.removeItem("lorecraft_user");
    setToken(null);
    setUser(null);
    setIsGuest(false);
    setProjects([]);
    setActiveProject(null);
  }

  // --- PROJECT CRUD HANDLERS ---
  async function handleCreateProject(e) {
    e.preventDefault();
    setError("");
    if (!newTitle.trim()) {
      setError("Enter a story title first.");
      return;
    }

    if (isGuest) {
      const localProj = {
        id: Date.now(),
        title: newTitle.trim(),
        graph_data: { nodes: [], edges: [] },
      };
      setProjects((prev) => [localProj, ...prev]);
      setNewTitle("");
      return;
    }

    try {
      const created = await apiRequest(
        "/projects",
        {
          method: "POST",
          body: JSON.stringify({
            title: newTitle.trim(),
            graph_data: { nodes: [], edges: [] },
          }),
        },
        token
      );
      setProjects((prev) => [created, ...prev]);
      setNewTitle("");
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleOpenProject(proj) {
    if (isGuest) {
      setActiveProject(proj);
      return;
    }

    try {
      const fullProject = await apiRequest(`/projects/${proj.id}`, {}, token);
      setActiveProject(fullProject);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteProject(projectId) {
    if (isGuest) {
      setProjects((prev) => prev.filter((p) => p.id !== projectId));
      return;
    }

    try {
      await apiRequest(`/projects/${projectId}`, { method: "DELETE" }, token);
      setProjects((prev) => prev.filter((p) => p.id !== projectId));
    } catch (err) {
      setError(err.message);
    }
  }

  // --- SCREEN 1: AUTH / GUEST GATE ---
  if (!token && !isGuest) {
    return (
      <div style={{ maxWidth: "380px", margin: "6rem auto", padding: "2rem", background: "#161b22", borderRadius: "10px", border: "1px solid #30363d" }}>
        <h1 style={{ marginBottom: "0.25rem" }}>Lorecraft</h1>
        <p style={{ color: "#8b949e", marginBottom: "1.5rem", fontSize: "0.9rem" }}>
          {isRegister ? "Create an account to save stories in the cloud." : "Sign in to access your RPG stories."}
        </p>

        <form onSubmit={handleAuthSubmit} style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          {error && <p style={{ color: "#f85149", fontSize: "0.85rem" }}>{error}</p>}
          <button type="submit" style={{ background: "#238636", borderColor: "#2ea043" }}>
            {isRegister ? "Register" : "Login"}
          </button>
        </form>

        <div style={{ marginTop: "1rem", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
          <button onClick={() => { setIsRegister(!isRegister); setError(""); }}>
            {isRegister ? "Already have an account? Login" : "Need an account? Register"}
          </button>
          <button onClick={handleGuestMode} style={{ borderColor: "#58a6ff", color: "#58a6ff" }}>
            Try as Guest (No Login)
          </button>
        </div>
      </div>
    );
  }

  // --- SCREEN 2: STORY EDITOR PLACEHOLDER (Phase 3 Canvas goes here) ---
  if (activeProject) {
    return (
      <div style={{ padding: "2rem", maxWidth: "900px", margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
          <div>
            <h2>{activeProject.title}</h2>
            <span style={{ fontSize: "0.85rem", color: "#8b949e" }}>
              {isGuest ? "Guest Mode (Not saved to cloud)" : `Cloud Project #${activeProject.id}`}
            </span>
          </div>
          <button onClick={() => setActiveProject(null)}>← Back to Dashboard</button>
        </div>

        <div style={{ padding: "3rem", border: "1px dashed #30363d", borderRadius: "10px", textAlign: "center", color: "#8b949e" }}>
          <p>Loaded graph data: {activeProject.graph_data?.nodes?.length || 0} nodes</p>
          <p style={{ marginTop: "0.5rem" }}>Phase 3 React Flow Node Canvas will mount right here.</p>
        </div>
      </div>
    );
  }

  // --- SCREEN 3: PROJECTS DASHBOARD ---
  return (
    <div style={{ padding: "2rem", maxWidth: "800px", margin: "0 auto" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "2rem", borderBottom: "1px solid #30363d", paddingBottom: "1rem" }}>
        <div>
          <h1>Lorecraft</h1>
          <span style={{ fontSize: "0.85rem", color: "#8b949e" }}>
            {isGuest ? "Guest Mode (Local Session)" : `Logged in as ${user?.email}`}
          </span>
        </div>
        <button onClick={handleLogout}>{isGuest ? "Exit Guest Mode" : "Logout"}</button>
      </header>

      <form onSubmit={handleCreateProject} style={{ display: "flex", gap: "0.5rem", marginBottom: "2rem" }}>
        <input
          type="text"
          placeholder="New story title (e.g., Cyber Noir Act 1)..."
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          style={{ flex: 1 }}
          required
        />
        <button type="submit" style={{ background: "#238636", borderColor: "#2ea043" }}>
          + Create Story
        </button>
      </form>

      {error && <p style={{ color: "#f85149", marginBottom: "1rem" }}>{error}</p>}

      {projects.length === 0 ? (
        <p style={{ color: "#8b949e" }}>No stories yet. Create your first one above.</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          {projects.map((proj) => (
            <div
              key={proj.id}
              style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "1rem", background: "#161b22", border: "1px solid #30363d", borderRadius: "8px" }}
            >
              <strong>{proj.title}</strong>
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <button onClick={() => handleOpenProject(proj)}>Open</button>
                <button onClick={() => handleDeleteProject(proj.id)} style={{ color: "#f85149" }}>
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default App;