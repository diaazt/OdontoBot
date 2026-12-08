# OdontoBot

API REST para que un consultorio odontológico gestione turnos, pacientes, profesionales y servicios. Calcula los horarios libres de cada profesional y no permite reservar turnos que se superpongan.

Hecha con Python, FastAPI y PostgreSQL.

| | |
|---|---|
| Endpoints | 36 |
| Tablas | 8 (versionadas con 8 migraciones de Alembic) |
| Tests automatizados | 47 (pytest) |
| Autenticación | JWT, contraseñas con Argon2, permisos por rol |

## Qué hace

- **Turnos:** reservar, modificar, cancelar y restaurar. Antes de guardar, valida que el profesional no tenga otro turno en ese horario.
- **Disponibilidad:** cada profesional carga sus horarios laborales por día de la semana y sus francos (vacaciones, ausencias). La API devuelve los turnos libres restando los francos y los turnos ya tomados.
- **Pacientes y profesionales:** alta, búsqueda paginada, edición y baja lógica (los registros no se borran, se marcan como eliminados y se pueden restaurar).
- **Servicios:** prestaciones del consultorio con historial de precios.
- **Usuarios y roles:** `admin`, `secretary` y `professional`, cada uno con sus permisos.

Un turno pasa por estos estados: `scheduled` → `confirmed` → `completed`, o termina en `cancelled` o `no_show`.

## Arquitectura

El código está separado en capas, y cada una tiene una sola responsabilidad:

```
backend/
├── routers/      # Endpoints: reciben el pedido, validan con Pydantic y chequean permisos
├── services/     # Lógica de negocio: superposiciones, estados, cálculo de disponibilidad
├── crud.py       # Acceso a datos con SQLAlchemy 2.0, sin reglas de negocio
├── models.py     # Tablas y constraints de PostgreSQL
├── schemas.py    # Modelos de entrada y salida (Pydantic)
├── alembic/      # Migraciones de la base de datos
├── scripts/      # bootstrap_admin.py: crea el primer usuario admin
└── tests/        # Tests de API, esquemas y reglas de negocio
```

Además de las validaciones en Python, la base de datos tiene 15 constraints (checks y unicidad) para que un dato inválido no pueda guardarse aunque falle otra capa.

## Endpoints

| Módulo | Endpoints principales |
|---|---|
| Autenticación | `POST /auth/login`, `GET /auth/me` |
| Usuarios | `POST /users/` |
| Pacientes | `POST/GET /patients/`, `GET/PATCH/DELETE /patients/{id}`, `POST /patients/{id}/restore` |
| Profesionales | `POST/GET /professionals/`, `GET/PATCH/DELETE /professionals/{id}`, `POST /professionals/{id}/restore` |
| Servicios | `POST/GET /services/`, `GET/PATCH/DELETE /services/{id}`, `POST /services/{id}/restore`, `POST /services/{id}/prices` |
| Disponibilidad | Horarios laborales, francos y `GET /availability/professionals/{id}/slots` |
| Turnos | `POST/GET /appointments/`, `GET/PATCH/DELETE /appointments/{id}`, `POST /appointments/{id}/restore` |

Con la API levantada, la documentación interactiva completa está en `http://127.0.0.1:8000/docs`.

## Cómo correrlo

Requisitos: Python 3.12+ y PostgreSQL.

```bash
git clone https://github.com/diaazt/OdontoBot.git
cd OdontoBot/backend

python -m venv .venv
source .venv/bin/activate        # Windows: .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Creá un archivo `.env` a partir de `.env.example` y completá los datos de tu base:

```env
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_NAME=odontobot
DATABASE_USER=odontobot_app
DATABASE_PASSWORD=tu_password
AUTH_SECRET_KEY=una_clave_secreta_larga
ACCESS_TOKEN_EXPIRE_MINUTES=60
```

Aplicá las migraciones, creá el usuario admin y levantá la API:

```bash
alembic upgrade head
python -m scripts.bootstrap_admin
uvicorn main:app --reload
```

## Tests

Los tests usan una base de PostgreSQL separada llamada `odontobot_test`, con el mismo usuario y contraseña del `.env`. Cada test corre dentro de una transacción que se descarta al terminar, así que no ensucia los datos.

```bash
pytest
```

| Módulo | Tests |
|---|---|
| Turnos | 9 |
| Servicios | 9 |
| Disponibilidad | 7 |
| Pacientes (API) | 7 |
| Autenticación | 6 |
| Profesionales | 5 |
| Esquemas de pacientes | 4 |

## Próximos pasos

- Docker y CI con GitHub Actions para correr los tests en cada push.
- Deploy en AWS con una demo pública.
- Un asistente con IA que responda dudas de pacientes y proponga turnos libres.

## Autor

**Tomás Díaz**, desarrollador backend Python y estudiante de Ingeniería en Sistemas de Información (UTN).

- LinkedIn: [tomas-diaz-708422441](https://www.linkedin.com/in/tomas-diaz-708422441/)
- GitHub: [diaazt](https://github.com/diaazt)
