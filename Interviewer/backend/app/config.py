from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    # ─── OpenAI ────────────────────────────────────────────
    openai_api_key: str = ""
    openai_model: str = "gpt-4o"
    openai_base_url: str = ""

    # ─── GCP (still used for Cloud Storage, Secret Manager) ─
    gcp_project_id: str = "your-gcp-project-id"
    gcp_location: str = "us-central1"

    # ─── Cloud Storage ──────────────────────────────────────
    gcs_bucket_name: str = "hiring-agent-resumes"

    # ─── Database (Cloud SQL PostgreSQL) ───────────────────
    database_url: str = "postgresql+asyncpg://postgres:password@localhost:5432/hiring_agent"

    # ─── Auth ───────────────────────────────────────────────
    secret_key: str = "change-me"
    api_token_secret: str = ""
    access_token_expire_minutes: int = 60

    # ─── CORS ───────────────────────────────────────────────
    frontend_url: str = "http://localhost:5173"
    allowed_origins: str = "http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173"

    # ─── App ────────────────────────────────────────────────
    app_env: str = "development"
    log_level: str = "INFO"

    # ─── LiveKit (native WebRTC video) ─────────────────────
    livekit_url: str = ""
    livekit_api_key: str = ""
    livekit_api_secret: str = ""

    class Config:
        env_file = ".env"
        case_sensitive = False
        extra = "ignore"


@lru_cache
def get_settings() -> Settings:
    return Settings()
