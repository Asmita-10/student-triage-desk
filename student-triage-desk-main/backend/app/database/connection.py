import os
import ssl
from urllib.parse import parse_qs, urlencode, urlparse, urlunparse
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

load_dotenv()


def _resolve_database_config() -> tuple[str, dict]:
    raw_url = os.getenv("DATABASE_URL", "").strip()
    connect_args: dict = {}

    if raw_url:
        # Normalize Postgres URLs (e.g. Supabase / Neon) to pure-Python pg8000 for Vercel
        if raw_url.startswith("postgres://"):
            raw_url = "postgresql+pg8000://" + raw_url[len("postgres://") :]
        elif raw_url.startswith("postgresql://"):
            raw_url = "postgresql+pg8000://" + raw_url[len("postgresql://") :]

        if raw_url.startswith("postgresql+pg8000://"):
            parsed = urlparse(raw_url)
            query_params = parse_qs(parsed.query)
            sslmode = query_params.pop("sslmode", [None])[0]
            clean_query = urlencode(query_params, doseq=True)
            raw_url = urlunparse(parsed._replace(query=clean_query))

            # Supabase requires SSL; pg8000 uses ssl_context instead of ?sslmode=require
            if sslmode in ("require", "verify-ca", "verify-full") or "supabase" in (parsed.hostname or ""):
                ctx = ssl.create_default_context()
                if sslmode == "require" or "supabase" in (parsed.hostname or ""):
                    ctx.check_hostname = False
                    ctx.verify_mode = ssl.CERT_NONE
                connect_args["ssl_context"] = ctx

        return raw_url, connect_args

    # Backward-compatible MySQL env vars if explicitly configured
    if os.getenv("DB_HOST") and os.getenv("DB_NAME"):
        db_user = os.getenv("DB_USER", "root")
        db_password = os.getenv("DB_PASSWORD", "")
        db_host = os.getenv("DB_HOST", "localhost")
        db_port = os.getenv("DB_PORT", "3306")
        db_name = os.getenv("DB_NAME", "student_triage_db")
        return f"mysql+pymysql://{db_user}:{db_password}@{db_host}:{db_port}/{db_name}", {}

    # Local/serverless SQLite fallback so the app boots even before DATABASE_URL is added
    if os.getenv("VERCEL"):
        return "sqlite:////tmp/student_triage.db", {"check_same_thread": False}
    return "sqlite:///./student_triage.db", {"check_same_thread": False}


DATABASE_URL, CONNECT_ARGS = _resolve_database_config()
IS_SQLITE = DATABASE_URL.startswith("sqlite")

engine_kwargs = {
    "echo": os.getenv("SQL_ECHO", "false").lower() == "true",
    "connect_args": CONNECT_ARGS,
}

if not IS_SQLITE:
    engine_kwargs["pool_pre_ping"] = True

engine = create_engine(DATABASE_URL, **engine_kwargs)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
)

Base = declarative_base()