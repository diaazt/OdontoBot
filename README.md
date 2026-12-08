# OdontoBot

Software de gestión para consultorios odontológicos: agenda, pacientes, profesionales, prestaciones y ficha clínica, con una recepción automatizada que atiende pedidos de turno por WhatsApp y un portal para que cada paciente gestione sus turnos.

El backend es una API REST en Python con FastAPI y PostgreSQL. El frontend es una aplicación web en Next.js 16 con React 19 y Tailwind CSS.

| | |
|---|---|
| Endpoints | 80 (en 58 rutas) |
| Tablas | 20, versionadas con 14 migraciones de Alembic |
| Tests automatizados | 98 (pytest) |
| Autenticación | JWT, contraseñas con Argon2, permisos por rol |
| CI | GitHub Actions: migraciones y tests del backend, auditoría y build del frontend |

## Qué hace

### Operación del consultorio

- **Agenda:** reservar, reprogramar, cancelar y restaurar turnos. Antes de guardar, valida que el profesional no tenga otro turno en ese horario. Cada cambio queda en el historial del turno.
- **Disponibilidad:** cada profesional carga sus horarios por día de la semana y sus francos. La API calcula los turnos libres restando los francos y los turnos ya tomados.
- **Pacientes y profesionales:** alta, búsqueda paginada, edición y baja lógica (los registros no se borran: se marcan como eliminados y se pueden restaurar).
- **Prestaciones:** servicios del consultorio con duración estimada e historial de precios.
- **Usuarios y roles:** `admin`, `secretary`, `professional` y `patient`, cada uno con su menú y sus permisos.
- **Dashboard e informes:** resumen del día e informe de actividad del consultorio para administración.

Un turno pasa por estos estados: `scheduled` → `confirmed` → `completed`, o termina en `cancelled` o `no_show`.

### Recepción

- **Confirmaciones:** bandeja para preparar el recordatorio de cada turno. El paciente recibe un enlace personal desde el que confirma, cancela o pide un cambio, y el historial registra cada paso.
- **Lista de espera:** cuando se cancela un turno, recepción puede ofrecer ese horario a los pacientes que esperan uno.
- **AI Reception:** interpreta los mensajes de los pacientes (qué prestación quieren, con quién y cuándo) y propone horarios libres, siempre a partir de los datos reales del consultorio. Funciona con reglas propias, sin un modelo de lenguaje externo.
- **Simulador:** antes de activar AI Reception, un administrador corre 20 escenarios contra tablas temporales. La activación solo se habilita si la versión actual del código pasa todos sin fallas.
- **Bandeja de WhatsApp:** integración con WhatsApp Cloud API. Los pedidos simples se reservan solos. Los casos que necesitan una persona (un teléfono que no coincide con una única ficha, un turno para otra persona, mensajes multimedia) pasan a la bandeja, donde recepción toma el chat, responde y lo devuelve a la IA.

### Ficha clínica y portal del paciente

- **Ficha odontológica:** el profesional registra evoluciones y correcciones como entradas fechadas, atribuidas a su identidad profesional. Puede adjuntar imágenes PNG o JPEG de hasta 8 MB y compartirlas una por una con el paciente.
- **Accesos:** administración vincula cada cuenta con su ficha de profesional o de paciente y arma el equipo tratante de cada paciente. Para leer una historia clínica hay que pertenecer a ese equipo; tener un turno con el paciente no alcanza.
- **Portal del paciente:** en *Mi consultorio* el paciente ve sus turnos y los estudios que le compartieron, confirma, cancela, pide un cambio o solicita un turno nuevo. En `/mi-turno` responde al recordatorio sin iniciar sesión.

Los detalles de configuración de recordatorios, del piloto de WhatsApp y de la ficha clínica están en [`backend/readme.md`](backend/readme.md).

## Arquitectura

```
backend/
├── routers/          # Endpoints: reciben el pedido, validan con Pydantic y chequean permisos
├── services/         # Lógica de negocio: superposiciones, disponibilidad, recepción, WhatsApp
├── crud.py           # Acceso a datos con SQLAlchemy 2.0, sin reglas de negocio
├── models.py         # Tablas y constraints de PostgreSQL (más clinic_models.py y whatsapp_models.py)
├── schemas.py        # Modelos de entrada y salida (Pydantic)
├── alembic/          # Migraciones de la base de datos
├── scripts/          # bootstrap_admin.py: crea el primer usuario admin
└── tests/            # Tests de API, esquemas, permisos y reglas de negocio

frontend/
└── src/
    ├── app/          # Una carpeta por pantalla (App Router de Next.js)
    ├── components/   # Shell de la aplicación, diálogos y componentes de UI
    └── lib/          # Cliente de la API
```

Además de las validaciones en Python, los modelos declaran 21 constraints de PostgreSQL (checks y unicidad) para que un dato inválido no pueda guardarse aunque falle otra capa.

## Endpoints

| Módulo | Endpoints |
|---|---|
| Autenticación | `POST /auth/login`, `GET /auth/me` |
| Usuarios | `POST/GET /users/`, `PATCH /users/{id}` |
| Pacientes | `POST/GET /patients/`, `GET/PATCH/DELETE /patients/{id}`, `POST /patients/{id}/restore` |
| Profesionales | `POST/GET /professionals/`, `GET/PATCH/DELETE /professionals/{id}`, `POST /professionals/{id}/restore` |
| Servicios | `POST/GET /services/`, `GET/PATCH/DELETE /services/{id}`, `POST /services/{id}/restore`, `POST /services/{id}/prices` |
| Disponibilidad | Horarios laborales, francos y `GET /availability/professionals/{id}/slots` |
| Turnos | `POST/GET /appointments/`, `GET/PATCH/DELETE /appointments/{id}`, `POST /appointments/{id}/restore` |
| Recepción | Confirmaciones (`/reception/reminders`), lista de espera (`/reception/waitlist`, `/reception/offers`), casos (`/reception/cases`) y bandeja de WhatsApp (`/reception/whatsapp`) |
| AI Reception | `POST /ai-reception/interpret`, `/reserve`, `/handoff` y el simulador en `/ai-reception/simulator` |
| WhatsApp | `GET/POST /webhooks/whatsapp` (verificación y recepción de mensajes de Meta) |
| Recordatorios | `GET/POST /patient-reminder` (enlace personal del paciente) |
| Ficha clínica | `/clinic/me`, `/clinic/access`, `/clinic/team`, `/clinic/patients/{id}` con notas y archivos, `/clinic/visits/{id}`, `/clinic/requests`, `/clinic/contact` |
| Informes | `GET /reports/activity` |
| Estado | `GET /health`, `GET /ready` (este último chequea la base) |

Con la API levantada, la documentación interactiva completa está en `http://127.0.0.1:8000/docs`.

## Cómo correrlo

Requisitos: Python 3.13, Node.js 24 y PostgreSQL (el CI usa esas versiones, con PostgreSQL 18).

### Backend

```bash
git clone https://github.com/diaazt/OdontoBot.git
cd OdontoBot/backend

python -m venv .venv
source .venv/bin/activate        # Windows: .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Creá un archivo `.env` a partir de `.env.example` y completá los datos de tu base y una clave secreta larga en `AUTH_SECRET_KEY`. Las variables de WhatsApp pueden quedar vacías mientras no uses la integración.

```env
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_NAME=odontobot
DATABASE_USER=odontobot_app
DATABASE_PASSWORD=tu_password
AUTH_SECRET_KEY=una_clave_secreta_larga
ACCESS_TOKEN_EXPIRE_MINUTES=60
CORS_ORIGINS=["http://localhost:3000","http://127.0.0.1:3000"]
PATIENT_SITE_URL=http://127.0.0.1:3000
```

Aplicá las migraciones, creá el primer usuario admin (el script pide email y contraseña, y no hace nada si ya existe un admin) y levantá la API:

```bash
python -m alembic upgrade head
python -m scripts.bootstrap_admin
uvicorn main:app --reload
```

La API queda en `http://127.0.0.1:8000`.

### Frontend

En otra terminal:

```bash
cd OdontoBot/frontend
npm install
npm run dev
```

El frontend queda en `http://localhost:3000` y busca la API en `http://127.0.0.1:8000`. Si la API está en otra dirección, definí `NEXT_PUBLIC_API_URL` antes de levantarlo o de compilarlo:

```bash
NEXT_PUBLIC_API_URL=https://api.tu-consultorio.com npm run build   # PowerShell: $env:NEXT_PUBLIC_API_URL="..."
```

Entrá con el usuario admin y creá desde *Usuarios* las cuentas de secretaría, profesionales y pacientes.

## Tests

Los tests usan una base de PostgreSQL separada llamada `odontobot_test`, con el mismo usuario y contraseña del `.env`. Crean sus tablas como temporales y cada test corre dentro de una transacción que se descarta al terminar, así que no ensucian los datos.

```bash
cd backend
python -m pytest
```

| Módulo | Tests |
|---|---|
| AI Reception | 17 |
| Turnos | 10 |
| Recordatorios | 10 |
| Servicios | 9 |
| Disponibilidad | 7 |
| Pacientes (API) | 7 |
| Autenticación | 6 |
| Cola de recepción y lista de espera | 6 |
| Profesionales | 5 |
| Acceso a la ficha clínica | 5 |
| WhatsApp | 5 |
| Esquemas de pacientes | 4 |
| Permisos por rol | 3 |
| Simulador de recepción | 2 |
| Informes | 2 |

El workflow [`verify.yml`](.github/workflows/verify.yml) corre en cada push y pull request: levanta PostgreSQL, aplica las migraciones y corre los tests del backend; en el frontend instala las dependencias, audita las de producción y compila la aplicación.

## Próximos pasos

- Imagen de Docker para instalar el backend y el frontend juntos.
- Deploy con HTTPS, necesario para los enlaces de recordatorio y el webhook de WhatsApp.
- Varios consultorios en una misma instalación (hoy cada instalación atiende uno solo).

## Autor

**Tomás Díaz**, desarrollador backend Python y estudiante de Ingeniería en Sistemas de Información (UTN).

- LinkedIn: [tomas-diaz-708422441](https://www.linkedin.com/in/tomas-diaz-708422441/)
- GitHub: [diaazt](https://github.com/diaazt)
