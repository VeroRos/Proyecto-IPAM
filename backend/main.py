from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from core.database import connect_to_postgres, close_postgres_connection
from modules.system import router as system_router
from modules.ipam import router as ipam_router

@asynccontextmanager
async def lifespan(app: FastAPI):
    print("Connecting to PostgreSQL on startup...")
    await connect_to_postgres()
    yield
    print("Closing PostgreSQL connection on shutdown...")
    await close_postgres_connection()

app = FastAPI(title="Modular IPAM Backend API", version="1.0.0", lifespan=lifespan)

# Configuración de CORS para permitir la comunicación con el Frontend (React)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Inclusión unificada de Routers modulares con prefijos limpios
app.include_router(system_router.router, prefix="/api/system", tags=["System"])
app.include_router(ipam_router.router, prefix="/api/ipam", tags=["IPAM"])

@app.get("/")
def read_root():
    return {"message": "Welcome to the Modular IPAM Backend API"}