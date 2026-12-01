from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_host: str
    database_port: int
    database_name: str
    database_user: str
    database_password: str

    cors_origins: list[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]
    patient_site_url: str = "http://127.0.0.1:3000"
    clinic_timezone: str = "America/Argentina/Buenos_Aires"
    
    whatsapp_phone_id: str = ""
    whatsapp_verify_token: str = ""
    whatsapp_app_secret: str = ""
    whatsapp_access_token: str = ""
    whatsapp_graph_version: str = "v23.0"

    auth_secret_key: str
    access_token_expire_minutes: int = 60

    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore"
    )


settings = Settings()