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

## Piloto de WhatsApp Cloud API

Cada instalación atiende un número de un consultorio. Configurá el identificador de número de prueba en WHATSAPP_PHONE_ID, el secreto de la aplicación en WHATSAPP_APP_SECRET, el token con permiso whatsapp_business_messaging en WHATSAPP_ACCESS_TOKEN y un secreto propio de verificación en WHATSAPP_VERIFY_TOKEN. Usá el gestor de secretos del entorno o el .env privado del backend. WHATSAPP_GRAPH_VERSION debe corresponder a una versión admitida por la aplicación de Meta.

Aplicá las migraciones con alembic upgrade head y reiniciá la API. El envío en segundo plano se inicia con la API cuando hay un número y un token configurados. Publicá el callback /webhooks/whatsapp en una dirección HTTPS accesible para Meta. Evitá registrar el parámetro hub.verify_token en logs de acceso. En el panel de Meta, vinculá el número de prueba, autorizá el celular de prueba y suscribí la aplicación al campo messages de la cuenta de WhatsApp Business. La configuración en recepción indica presencia de credenciales. La entrega se comprueba con un mensaje real y sus estados en la bandeja.

Para probar, activá AI Reception en el simulador y prepará en la agenda de prueba un paciente con teléfono internacional, una prestación y un profesional con disponibilidad futura. Desde ese celular pedí un turno, elegí el número de una opción, indicá el nombre y apellido del paciente y respondé «confirmo». Verificá el turno en la agenda y la entrega en WhatsApp. Un teléfono sin ficha única, una solicitud para otra persona y los mensajes multimedia pasan a la bandeja WhatsApp. Allí recepción puede tomar el chat, responder y devolverlo a la IA. Las respuestas de texto vencen al cerrar la ventana de 24 horas desde el último mensaje del paciente. Una entrega incierta se muestra para revisión.

[Configuración de webhooks de Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/overview)
