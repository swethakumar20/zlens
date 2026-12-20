"""
main.py - the entry point. Run with:  uvicorn app.main:app --reload

It creates the FastAPI app, allows browsers on other sites to call it (CORS),
creates the database tables on start-up, plugs in every router,
and serves the tracking script at /zlens.js.
"""
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from .config import BASE_DIR
from .database import Base, engine
from .routers import analytics_routes, auth_routes, collect, websites


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Creates any missing tables (safe to run every start). Production teams would use
    # Alembic migrations here; for this project the schema is created from models.py.
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="zLens API",
    version="1.0.0",
    description="Centralized website analytics with AI insights for zPROx products.",
    lifespan=lifespan,
)

# CORS: tracked websites live on other domains, so browsers must be allowed to send to us.
# Safe here because the dashboard uses a Bearer token (not cookies), and /api/collect
# checks each website's registered domain itself.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(auth_routes.router)
app.include_router(websites.router)
app.include_router(collect.router)
app.include_router(analytics_routes.router)


@app.get("/", tags=["Health"])
def health_check():
    return {"status": "ok", "service": "zLens API", "docs": "/docs"}


@app.get("/zlens.js", include_in_schema=False)
def tracking_script():
    # Short cache so websites pick up tracker updates quickly.
    return FileResponse(BASE_DIR / "static" / "zlens.js", media_type="application/javascript",
                        headers={"Cache-Control": "public, max-age=300"})
