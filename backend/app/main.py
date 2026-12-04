from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import settings
from app.database import Base, SessionLocal, engine
from app.rate_limit import ApiRateLimit
from app.routers import auth, chat, directory, reports, schedule, settings as settings_router, tickets
from app.seed import seed_demo_data


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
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


@app.get("/health", tags=["health"])
def health():
    return {"status": "ok"}
