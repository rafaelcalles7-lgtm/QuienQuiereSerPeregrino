# ¿Quién quiere ser peregrino? (prototipo)

Juego de preguntas bíblicas y de Tierra Santa para el **Club Shalom · ICT**, organizado en siete niveles semanales. Cada participante se registra, juega el nivel que está abierto, y el administrador ve el puntaje, los tiempos y los cortes semanales.

La página (`index.html`) se conecta a un servidor en Google Apps Script (`backend/Code.gs`) que guarda todo en Google Sheets. Las respuestas correctas solo viven en el servidor. Para instalarlo, ver [SETUP.md](SETUP.md).

Los datos del prototipo anterior, que se guardaban en el navegador de cada persona, ya no se usan.

## Cómo funciona

### Participantes

1. **Registro:** nombre completo, teléfono celular, ministerio (o "Otro") y autorización de datos (Ley 1581 de 2012).
2. **Ingreso:** con teléfono y nombre completo, en la pestaña "Ingresar".
3. **Niveles:** el nivel 1 abre el sábado 12 de diciembre de 2026 a las 10:00 a. m. (hora de Colombia). Cada nivel siguiente abre 7 días después.
4. **Juego:** 7 preguntas por nivel, ordenadas por dificultad (1 a 7). Puntos por respuesta correcta: preguntas 1 a 3 valen 10 pts, preguntas 4 a 6 valen 20 pts y la pregunta 7 vale 30 pts. Un nivel completo puede valer hasta 120 puntos.
5. **Envío:** una vez enviado el nivel, las respuestas no se pueden cambiar. Salir del juego a mitad de nivel cuenta como abandono (0 puntos).

La pantalla de resultado dice que las respuestas correctas se publicarán al cierre del nivel 7, pero el prototipo todavía no tiene esa publicación.

### Ranking

- Orden: más puntos primero; en empate, menor tiempo activo total; y luego nombre.
- El tiempo activo es el que se cuenta desde que se inicia el nivel hasta que se envía.

### Administrador

Se entra con el PIN desde la pestaña **Administrador**. Las secciones son:

| Sección | Qué muestra |
|---|---|
| Configuración | Fecha de inicio, hora simulada (solo pruebas), ministerios, copia de seguridad y borrado de datos de prueba |
| Banco de preguntas | Validación de las preguntas por nivel (7 por nivel, dificultades 1 a 7 sin repetir, máximo 2 externas) |
| Participación | Cuántos jugaron, enviaron, abandonaron o no participaron, por nivel |
| Tablero en vivo | Ranking acumulado hasta ahora, con filtro por ministerio y CSV |
| Cortes semanales | Una tabla por **semana** (Semana 1, Semana 2, …), congelada al cierre de cada una, con CSV |
| Tablero final | Podio, ranking total y serie de las semanas cerradas |

Cada semana se congela automáticamente al cerrar: la Semana 1 se genera el sábado 19 de diciembre de 2026 a las 10:00 a. m., cuando abre el nivel 2. Las semanas siguientes siguen el mismo patrón.

## Dónde se guardan los datos

**Importante:** el prototipo guarda los datos en el `localStorage` del navegador (clave `peregrino_v1`). Eso significa:

- Cada teléfono guarda solo sus propios datos. El tablero de un administrador **solo muestra lo registrado en ese navegador**.
- Si se borran los datos del navegador, se pierde la información.
- No hay sincronización entre dispositivos.

Para que varios participantes jueguen desde sus celulares y el administrador vea a todos en vivo se necesita un backend (por ejemplo Google Apps Script, Firebase o Supabase). Esto está fuera del alcance del prototipo.

### Copia de seguridad

En **Administrador → Configuración → Copia de seguridad**:

- **Descargar copia (JSON):** guarda participantes, intentos, cortes, configuración y banco de preguntas.
- **Combinar una copia guardada:** agrega a este navegador los participantes e intentos de otra copia. Nunca borra datos existentes, nunca reemplaza un intento enviado por un abandono, y recalcula los cortes ya cerrados con los datos combinados. La configuración y el banco de preguntas de este navegador no cambian.

Descarga una copia antes de cualquier cambio importante o borrado.

## Cambios recientes

- **Login: los datos ya no se borran al escribir.** El intervalo de 30 segundos volvía a dibujar toda la pantalla, incluido el formulario de registro, así que el nombre, el teléfono y el ministerio se vaciaban si la persona tardaba más de ese tiempo. Ahora ese refresco solo actualiza la pantalla del participante ya ingresado, y nunca mientras se escribe o se elige un campo. Elegir el ministerio primero no era una solución: solo cambiaba el momento del borrado.
- **Cortes con reloj real:** la hora simulada ya no crea cortes. Antes, una prueba con una fecha futura podía congelar una semana con datos incompletos.
- **Copia de seguridad:** descarga y combinación de copias, como se describe arriba.
- **Etiquetas:** "Corte 1" pasa a llamarse "Semana 1".
- **Borrado:** la confirmación recuerda descargar una copia antes.

## Pendientes

- **PIN de administrador:** está escrito en el código fuente, que es público. Es solo para pruebas. Cámbialo antes de usar el juego en producción, y en producción la autenticación debe ir en el backend.
- **Backend:** para datos compartidos entre dispositivos, ver la sección "Dónde se guardan los datos".
- **Abandonos al cerrar la app:** si un participante cierra la página y vuelve después del cierre de su semana, el abandono se registra con la hora de regreso y cuenta en la semana siguiente.

## Cómo probar en el navegador

1. Abre `index.html` en Chrome o Edge.
2. Regístrate con un teléfono y un nombre de prueba.
3. Usa **Administrador → Configuración → Hora simulada** para avanzar de semana. Recuerda volver a la hora real después.
4. Revisa **Cortes semanales** y **Tablero final**.

Para borrar los datos de prueba: **Administrador → Configuración → Datos de prueba** (descarga antes una copia).
