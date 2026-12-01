## Desarrollo

Activar entorno:
.\.venv\Scripts\Activate.ps1
Salir del entorno: 
deactivate

Levantar API:
uvicorn main:app --reload

Swagger:
http://127.0.0.1:8000/docs
npm run dev

Migraciones:
alembic revision --autogenerate -m "descripcion"
alembic upgrade head

Entrar a psql: psql -U odontobot_app -d odontobot -h localhost
## Recordatorios de turnos

La bandeja de administración y secretaría está en `/confirmaciones`. Preparar el texto asigna el contacto durante 15 minutos. El operador marca «Ya lo envié» después del envío manual. Abrir el enlace del paciente es de solo lectura. Un pedido de cambio mantiene el turno hasta que recepción acuerda el nuevo horario. El historial registra los movimientos desde la migración f2a10c401ddd.

Para uso externo, configurá `PATIENT_SITE_URL` con el origen HTTPS del frontend y `CORS_ORIGINS` con ese origen en el backend. Compilá el frontend con `NEXT_PUBLIC_API_URL` apuntando a la API HTTPS accesible desde el teléfono. Conservá `AUTH_SECRET_KEY` en un gestor de secretos. La rotación de esa clave invalida los enlaces emitidos. Los enlaces son personales y vencen al empezar el turno o a los siete días, lo que ocurra antes. Excluí el encabezado `X-Reminder` de los registros de solicitudes de proxies y herramientas de monitoreo. Para aplicar las tablas al desplegar, ejecutá `python -m alembic upgrade head` desde el backend.
