from __future__ import annotations

import os
from pathlib import Path
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

# Isolate tests from developer .env (Neon PostgreSQL / cloud API keys) so
# pytest always runs deterministically against ephemeral SQLite.
os.environ["DATABASE_URL"] = "sqlite:///:memory:"
os.environ["AUTO_SEED_DEMO"] = "false"
os.environ["LLM_PROVIDER"] = "none"
os.environ["LLM_API_KEY"] = ""
os.environ["GROQ_API_KEY"] = ""
os.environ["GEMINI_API_KEY"] = ""
os.environ["ELEVENLABS_API_KEY"] = ""

from app.core.config import get_settings  # noqa: E402
from app.core.database import Base, create_app_engine, get_db  # noqa: E402
from app.main import create_app  # noqa: E402
from app.services.seed_service import seed_demo_data  # noqa: E402

get_settings.cache_clear()


@pytest.fixture()
def client(tmp_path: Path) -> Generator[TestClient, None, None]:
    db_file = tmp_path / "mandli_test.db"
    test_engine = create_app_engine(f"sqlite:///{db_file}")
    TestingSession = sessionmaker(
        bind=test_engine, autoflush=False, autocommit=False, expire_on_commit=False
    )
    Base.metadata.create_all(bind=test_engine)
    with TestingSession() as db:
        seed_demo_data(db, reset=False)

    app = create_app()

    def override_get_db() -> Generator[Session, None, None]:
        with TestingSession() as db:
            yield db

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    test_engine.dispose()
