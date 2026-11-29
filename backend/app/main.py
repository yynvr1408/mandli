from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.core.database import Base, SessionLocal, engine
from app.services.seed_service import seed_demo_data


def init_database() -> None:
    """Create tables and populate initial demo Kirana data if configured."""
    Base.metadata.create_all(bind=engine)
    settings = get_settings()
    if settings.auto_seed_demo:
        with SessionLocal() as db:
            seed_demo_data(db, reset=False)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_database()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description="Voice-first hybrid online/offline business management prototype for Indian SMBs.",
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_origin_regex=settings.cors_origin_regex or None,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(api_router, prefix=settings.api_prefix)

    @app.get("/", tags=["system"])
    def root_status() -> dict[str, str]:
        return {
            "service": settings.app_name,
            "version": settings.app_version,
            "status": "ok",
            "health": f"{settings.api_prefix}/health",
        }

    return app


app = create_app()
