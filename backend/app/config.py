"""Settings, read from environment variables or a local .env file. See .env.example."""
from functools import lru_cache

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    openai_api_key: SecretStr = SecretStr("")
    openai_model: str = "gpt-6.2-sol"
    tutor_max_tokens: int = 4000

    # Comma-separated web addresses that may call this API.
    allowed_origins: str = "http://localhost:3000"

    supabase_url: str = ""
    # Only for projects that still sign tokens with the legacy shared secret.
    supabase_jwt_secret: SecretStr = SecretStr("")
    # When true, only signed-in users can use the tutor.
    require_auth: bool = False

    tutor_per_minute: int = 8
    # Stops a runaway bill: total tutor answers per day over all users.
    tutor_per_day: int = 500
    compute_per_minute: int = 40
    compute_timeout: float = 10.0
    compute_workers: int = 2

    @property
    def origins(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.allowed_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
