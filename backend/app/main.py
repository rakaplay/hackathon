from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app.config import settings
from app.database import Base, SessionLocal, engine
from app.rate_limit import ApiRateLimit
from app.routers import auth, chat, directory, reports, schedule, settings as settings_router, tickets
from app.seed import seed_demo_data


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    with engine.begin() as conn:
        ticket_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(tickets)"))}
        if "share_token" not in ticket_cols:
            conn.execute(text("ALTER TABLE tickets ADD COLUMN share_token VARCHAR(64)"))
        user_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(users)"))}
        if "is_active" not in user_cols:
            conn.execute(text("ALTER TABLE users ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT 1"))
        if "academic_year" not in user_cols:
            conn.execute(text("ALTER TABLE users ADD COLUMN academic_year VARCHAR(16)"))
        room_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(rooms)"))}
        if "is_active" not in room_cols:
            conn.execute(text("ALTER TABLE rooms ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT 1"))
    with SessionLocal() as db:
        seed_demo_data(db)
    yield


app = FastAPI(title=settings.APP_NAME, lifespan=lifespan)

app.add_middleware(ApiRateLimit)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=settings.UPLOAD_DIR), name="uploads")

app.include_router(auth.router)
app.include_router(directory.router)
app.include_router(tickets.router)
app.include_router(chat.router)
app.include_router(settings_router.router)
app.include_router(schedule.router)
app.include_router(reports.public)
app.include_router(reports.admin)


frontend = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if (frontend / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=frontend / "assets"), name="frontend-assets")


@app.get("/", include_in_schema=False)
def test_ui():
    index = frontend / "index.html"
    return FileResponse(index if index.is_file() else Path(__file__).parent / "static" / "index.html")


@app.get("/manifest.webmanifest", include_in_schema=False)
def pwa_manifest():
    return FileResponse(frontend / "manifest.webmanifest", media_type="application/manifest+json")


@app.get("/sw.js", include_in_schema=False)
def pwa_sw():
    return FileResponse(frontend / "sw.js", media_type="application/javascript")


@app.get("/icon-192.png", include_in_schema=False)
def pwa_icon_192():
    return FileResponse(frontend / "icon-192.png", media_type="image/png")


@app.get("/icon-512.png", include_in_schema=False)
def pwa_icon_512():
    return FileResponse(frontend / "icon-512.png", media_type="image/png")


@app.get("/llms.txt", include_in_schema=False)
def llms_txt():
    return FileResponse(frontend / "llms.txt", media_type="text/plain; charset=utf-8")


@app.get("/health", tags=["health"])
def health():
    return {"status": "ok"}
