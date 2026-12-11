import { useEffect, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function App() {
  const [status, setStatus] = useState("Checking backend...");

  useEffect(() => {
    fetch(`${API_URL}/health`)
      .then((res) => res.json())
      .then((data) => {
        setStatus(`Backend: ${data.status} | Database: ${data.database}`);
      })
      .catch(() => {
        setStatus("Error: Could not reach backend");
      });
  }, []);

  return (
    <div style={{ padding: "2rem", fontFamily: "sans-serif" }}>
      <h1>Lorecraft</h1>
      <p>{status}</p>
    </div>
  );
}

export default App;