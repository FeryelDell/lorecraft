import { useEffect, useState } from "react";
import { apiRequest } from "./api";
import StoryEditor from "./StoryEditor";
import { applyTheme, getSavedTheme } from "./themes";
import ThemePicker from "./ThemePicker";

function formatUpdatedAt(isoString) {
  if (!isoString) return "Local session";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "Recently updated";
  return `Edited ${date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  })}`;
}

function App() {
  const [theme, setTheme] = useState(getSavedTheme);

  const [token, setToken] = useState(() => localStorage.getItem("sceneplot_token"));
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem("sceneplot_user");
    return saved ? JSON.parse(saved) : null;
  });
  const [isGuest, setIsGuest] = useState(false);

  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const [projects, setProjects] = useState([]);
  const [newTitle, setNewTitle] = useState("");
  const [activeProject, setActiveProject] = useState(null);

  // Sync HTML data-theme attribute whenever theme changes
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (!token) return;
    apiRequest("/projects", {}, token)
      .then((data) => setProjects(data))
      .catch(() => handleLogout());
  }, [token]);

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setError("");
    const endpoint = isRegister ? "/register" : "/login";

    try {
      const data = await apiRequest(endpoint, {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      localStorage.setItem("sceneplot_token", data.access_token);
      localStorage.setItem("sceneplot_user", JSON.stringify(data.user));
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
    localStorage.removeItem("sceneplot_token");
    localStorage.removeItem("sceneplot_user");
    setToken(null);
    setUser(null);
    setIsGuest(false);
    setProjects([]);
    setActiveProject(null);
  }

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
      <div className="auth-shell">
        <div className="auth-topbar">
          <div className="brand-lockup">
            <span className="brand-mark" aria-hidden="true">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <circle cx="5" cy="12" r="3" />
                <circle cx="19" cy="6" r="3" />
                <circle cx="19" cy="18" r="3" />
                <path d="M8 12h4c2 0 2-6 4-6M8 12h4c2 0 2 6 4 6" />
              </svg>
            </span>
            <span className="brand-wordmark" style={{ fontSize: "1.25rem" }}>Sceneplot</span>
          </div>
          <ThemePicker theme={theme} onChange={setTheme} />
        </div>

        <div className="auth-card">
          <h1 style={{ fontSize: "1.5rem", marginBottom: "0.35rem" }}>
            {isRegister ? "Create your workspace" : "Welcome back"}
          </h1>
          <p style={{ color: "var(--text-muted)", marginBottom: "1.6rem", fontSize: "0.88rem", lineHeight: 1.5 }}>
            {isRegister
              ? "Design branching narratives, character casts, and interactive dialogue synced to the cloud."
              : "Sign in to continue building your interactive stories."}
          </p>

          <form onSubmit={handleAuthSubmit} style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
            <label style={{ display: "flex", flexDirection: "column", gap: "0.35rem", fontSize: "0.8rem", color: "var(--text-muted)" }}>
              Email
              <input
                type="email"
                placeholder="you@studio.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: "0.35rem", fontSize: "0.8rem", color: "var(--text-muted)" }}>
              Password
              <input
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </label>
            {error && <p style={{ color: "var(--danger)", fontSize: "0.83rem" }}>{error}</p>}
            <button type="submit" className="btn-primary" style={{ marginTop: "0.25rem", padding: "0.62rem" }}>
              {isRegister ? "Create Account" : "Sign In"}
            </button>
          </form>

          <div className="auth-divider">or</div>

          <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem" }}>
            <button onClick={handleGuestMode} className="btn-accent" style={{ padding: "0.58rem" }}>
              Continue in Guest Sandbox
            </button>
            <button
              onClick={() => {
                setIsRegister(!isRegister);
                setError("");
              }}
              className="btn-ghost"
              style={{ fontSize: "0.82rem" }}
            >
              {isRegister ? "Already have an account? Sign in" : "New to Sceneplot? Create an account"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- SCREEN 2: STORY EDITOR CANVAS ---
  if (activeProject) {
    return (
      <StoryEditor
        project={activeProject}
        isGuest={isGuest}
        token={token}
        theme={theme}
        onThemeChange={setTheme}
        onBack={() => setActiveProject(null)}
        onProjectSaved={(updatedProject) => {
          setActiveProject(updatedProject);
          setProjects((prev) =>
            prev.map((p) => (p.id === updatedProject.id ? updatedProject : p))
          );
        }}
      />
    );
  }

  // --- SCREEN 3: PROJECTS DASHBOARD ---
  return (
    <div>
      {/* Full-Width Glass Studio Navigation */}
      <nav className="studio-nav">
        <div className="brand-lockup">
          <span className="brand-mark" aria-hidden="true">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <circle cx="5" cy="12" r="3" />
              <circle cx="19" cy="6" r="3" />
              <circle cx="19" cy="18" r="3" />
              <path d="M8 12h4c2 0 2-6 4-6M8 12h4c2 0 2 6 4 6" />
            </svg>
          </span>
          <span className="brand-wordmark" style={{ fontSize: "1.25rem" }}>Sceneplot</span>
        </div>

        <div className="studio-nav-right">
          <ThemePicker theme={theme} onChange={setTheme} />

          <div className="account-pill" title={isGuest ? "Guest Sandbox" : user?.email}>
            <span className="account-avatar">
              {isGuest ? "G" : (user?.email || "U").charAt(0).toUpperCase()}
            </span>
            <span>{isGuest ? "Guest Sandbox" : user?.email}</span>
          </div>

          <button onClick={handleLogout} className="btn-ghost">
            {isGuest ? "Exit" : "Sign out"}
          </button>
        </div>
      </nav>

      {/* Main Workspace */}
      <main className="workspace-main">
        <div className="workspace-header">
          <div>
            <h1 className="workspace-title">Stories</h1>
            <p className="workspace-subtitle">
              {projects.length === 1
                ? "1 narrative workspace"
                : `${projects.length} narrative workspaces`}
              {isGuest ? " · Local sandbox" : " · Synced to cloud"}
            </p>
          </div>

          <form onSubmit={handleCreateProject} className="create-bar">
            <input
              type="text"
              placeholder="New story title..."
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              required
            />
            <button type="submit" className="btn-primary" style={{ whiteSpace: "nowrap" }}>
              + New Story
            </button>
          </form>
        </div>

        {error && <p style={{ color: "var(--danger)", marginBottom: "1.25rem", fontSize: "0.88rem" }}>{error}</p>}

        {projects.length === 0 ? (
          <div
            style={{
              padding: "4rem 2rem",
              textAlign: "center",
              color: "var(--text-muted)",
              background: "var(--bg-panel)",
              border: "1px dashed var(--border)",
              borderRadius: "14px",
            }}
          >
            <p style={{ color: "var(--text-main)", fontWeight: 600, marginBottom: "0.35rem" }}>
              Your studio is empty
            </p>
            <p style={{ fontSize: "0.88rem" }}>
              Enter a title above to spin up your first branching RPG story.
            </p>
          </div>
        ) : (
          <div className="project-grid">
            {projects.map((proj) => (
              <article key={proj.id} className="project-card">
                {/* Clickable Visual Graph Preview Header */}
                <div className="project-card-art" onClick={() => handleOpenProject(proj)}>
                  <span className="project-card-badge">
                    {isGuest ? "Sandbox" : `Project #${proj.id}`}
                  </span>
                  <svg width="210" height="72" viewBox="0 0 210 72" fill="none">
                    <path
                      d="M54 36 C78 36, 78 18, 102 18 M54 36 C78 36, 78 54, 102 54 M156 18 L178 18"
                      stroke="var(--accent)"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                    <rect x="8" y="24" width="46" height="24" rx="5" fill="var(--bg-surface)" stroke="var(--kind-narration)" strokeWidth="1.4" />
                    <rect x="102" y="6" width="54" height="24" rx="5" fill="var(--bg-surface)" stroke="var(--kind-dialogue)" strokeWidth="1.4" />
                    <rect x="102" y="42" width="54" height="24" rx="5" fill="var(--bg-surface)" stroke="var(--kind-action)" strokeWidth="1.4" />
                    <circle cx="186" cy="18" r="8" fill="var(--bg-surface)" stroke="var(--kind-ending)" strokeWidth="1.4" />
                  </svg>
                </div>

                <div className="project-card-body">
                  <div>
                    <h2 className="project-card-title">{proj.title}</h2>
                    <p className="project-card-meta">{formatUpdatedAt(proj.updated_at)}</p>
                  </div>

                  <div className="project-card-actions">
                    <button onClick={() => handleOpenProject(proj)} className="btn-accent">
                      Open Studio →
                    </button>
                    <button
                      onClick={() => handleDeleteProject(proj.id)}
                      className="btn-ghost btn-danger"
                      style={{ fontSize: "0.8rem" }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

export default App;