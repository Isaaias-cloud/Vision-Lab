# Autorizaciones y restricciones

## Autorizado en esta continuación

- Continuar CV-06.1 exclusivamente dentro de `IoT_Vision_Lab`.
- Instalar dependencias fijadas con `npm ci` únicamente si fueran necesarias.
- Iniciar el servidor local en `localhost:5500`.
- Realizar pruebas de cámara y responsividad con participación del usuario.
- Corregir defectos dentro de este repositorio y añadir regresiones.
- Reconciliar documentación, actualizar evidencias, regenerar el PDF y crear un commit local cuando las pruebas estén verificadas.
- Mantener la sesión de autenticación únicamente simulada en pruebas; no introducir credenciales, JWT ni sesiones autenticadas reales.

## No autorizado

- Cambios en CONTROL, FastAPI, RDS, firmware, EC2, Caddy o CORS.
- Acceso a puertos COM o conexión de hardware.
- Sesiones autenticadas en producción, comandos REST/WSS remotos o exposición de credenciales.
- Almacenamiento o transmisión de video, imágenes o landmarks.
- Publicación, push, GitHub o Vercel hasta autorización independiente para CV-07.1.
- Operaciones destructivas de Git o descarte de modificaciones existentes.

## Criterio de evidencia

Las pruebas reales de cámara, manos, landmarks, lateralidad, calibración, gestos y rendimiento solo se marcarán como aprobadas con evidencia observable o confirmación explícita del usuario. Las pruebas no realizadas permanecerán como pendientes.
