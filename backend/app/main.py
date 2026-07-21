from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.database import init_db


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    from app.seed_data.seed import run_seed
    await run_seed()
    yield


app = FastAPI(
    title="OpsMind AI",
    description="Industrial Knowledge Intelligence Platform — Unified Asset & Operations Brain",
    version=settings.app_version,
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from app.api.auth import router as auth_router
from app.api.documents import router as documents_router
from app.api.knowledge_graph import router as kg_router
from app.api.copilot import router as copilot_router
from app.api.compliance import router as compliance_router
from app.api.incidents import router as incidents_router
from app.api.memory import router as memory_router
from app.api.analytics import router as analytics_router

app.include_router(auth_router)
app.include_router(documents_router)
app.include_router(kg_router)
app.include_router(copilot_router)
app.include_router(compliance_router)
app.include_router(incidents_router)
app.include_router(memory_router)
app.include_router(analytics_router)


@app.get("/")
async def root():
    return {
        "status": "online",
        "message": "OpsMind AI Industrial Intelligence Platform Backend",
        "api_docs": "http://localhost:8000/docs",
        "health_check": "http://localhost:8000/api/health",
        "frontend_app": "http://localhost:5173/"
    }


@app.get("/api/health")
async def health_check():
    return {
        "status": "healthy",
        "app": settings.app_name,
        "version": settings.app_version
    }
