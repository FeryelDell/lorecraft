import os
from pathlib import Path
import psycopg2
from psycopg2.extras import Json
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from database import get_db_connection
from auth import hash_password, verify_password, create_access_token, get_current_user_id

# Load .env from project root
env_path = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(dotenv_path=env_path)

app = FastAPI(title="Sceneplot API")

frontend_url = os.getenv("FRONTEND_URL", "http://localhost:5173")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[frontend_url, "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Blueprint for incoming register/login JSON data
class AuthRequest(BaseModel):
    email: str
    password: str

@app.get("/health")
def health_check():
    try:
        with get_db_connection() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT 1;")
                cur.fetchone()
        return {"status": "ok", "database": "connected"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error: {str(e)}")

@app.post("/register")
def register(data: AuthRequest):
    hashed_pw = hash_password(data.password)
    try:
        with get_db_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "INSERT INTO users (email, password_hash) VALUES (%s, %s) RETURNING id;",
                    (data.email, hashed_pw),
                )
                user_id = cur.fetchone()[0]
            conn.commit()
        token = create_access_token(user_id, data.email)
        return {"access_token": token, "user": {"id": user_id, "email": data.email}}
    except psycopg2.errors.UniqueViolation:
        raise HTTPException(status_code=400, detail="Email already registered")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/login")
def login(data: AuthRequest):
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, password_hash FROM users WHERE email = %s;",
                (data.email,),
            )
            row = cur.fetchone()

    if not row or not verify_password(data.password, row[1]):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    user_id = row[0]
    token = create_access_token(user_id, data.email)
    return {"access_token": token, "user": {"id": user_id, "email": data.email}}

# Blueprint for creating/saving a story project
class ProjectPayload(BaseModel):
    title: str
    graph_data: dict = {"nodes": [], "edges": []}

# 1. READ ALL: Get all projects owned by the logged-in user
@app.get("/projects")
def get_projects(user_id: int = Depends(get_current_user_id)):
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, title, updated_at FROM projects WHERE user_id = %s ORDER BY updated_at DESC;",
                (user_id,),
            )
            rows = cur.fetchall()
    return [{"id": r[0], "title": r[1], "updated_at": r[2]} for r in rows]

# 2. CREATE: Start a new story project
@app.post("/projects")
def create_project(data: ProjectPayload, user_id: int = Depends(get_current_user_id)):
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO projects (user_id, title, graph_data)
                VALUES (%s, %s, %s)
                RETURNING id, title, graph_data, updated_at;
                """,
                (user_id, data.title, Json(data.graph_data)),
            )
            r = cur.fetchone()
        conn.commit()
    return {"id": r[0], "title": r[1], "graph_data": r[2], "updated_at": r[3]}

# 3. READ ONE: Load a specific story's full node graph
@app.get("/projects/{project_id}")
def get_project(project_id: int, user_id: int = Depends(get_current_user_id)):
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, title, graph_data, updated_at FROM projects WHERE id = %s AND user_id = %s;",
                (project_id, user_id),
            )
            r = cur.fetchone()
    if not r:
        raise HTTPException(status_code=404, detail="Project not found")
    return {"id": r[0], "title": r[1], "graph_data": r[2], "updated_at": r[3]}

# 4. UPDATE: Save changes to a story's title or node graph
@app.put("/projects/{project_id}")
def update_project(project_id: int, data: ProjectPayload, user_id: int = Depends(get_current_user_id)):
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE projects
                SET title = %s, graph_data = %s, updated_at = CURRENT_TIMESTAMP
                WHERE id = %s AND user_id = %s
                RETURNING id, title, graph_data, updated_at;
                """,
                (data.title, Json(data.graph_data), project_id, user_id),
            )
            r = cur.fetchone()
        conn.commit()
    if not r:
        raise HTTPException(status_code=404, detail="Project not found")
    return {"id": r[0], "title": r[1], "graph_data": r[2], "updated_at": r[3]}

# 5. DELETE: Remove a project
@app.delete("/projects/{project_id}")
def delete_project(project_id: int, user_id: int = Depends(get_current_user_id)):
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "DELETE FROM projects WHERE id = %s AND user_id = %s RETURNING id;",
                (project_id, user_id),
            )
            r = cur.fetchone()
        conn.commit()
    if not r:
        raise HTTPException(status_code=404, detail="Project not found")
    return {"deleted_id": r[0]}