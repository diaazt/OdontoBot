from fastapi import FastAPI
from routers import appointments, auth, availability, patients, professionals, services, users
from fastapi.middleware.cors import CORSMiddleware
from routers import ai_reception

app = FastAPI(
    title="OdontoBot API",
    version="0.1.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(patients.router)
app.include_router(professionals.router)
app.include_router(services.router)
app.include_router(appointments.router)
app.include_router(availability.router)
app.include_router(auth.router)
app.include_router(users.router)
app.include_router(ai_reception.router)

@app.get("/")   # devuelve informacion basica de la API
def root():
    return {
        "message": "OdontoBot API running",
        "version": "0.1.0"
    }


@app.get("/health")   # health endpoint para verificar si la API esta funcionando (si el backend esta funcionando)                
def health():
    return {
        "status": "ok"
    }