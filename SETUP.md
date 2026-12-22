# Puesta en marcha: Google Sheets + Apps Script

Los datos viven en una hoja de cálculo de Google. El servidor (Apps Script) califica las respuestas
y el navegador solo recibe las preguntas sin la clave.

## 1. Crear la hoja y el script

1. Crea una hoja nueva en Google Sheets, por ejemplo "Peregrino".
2. Menú **Extensiones › Apps Script**. Borra el código de ejemplo.
3. Pega el contenido de `backend/Code.gs` y guarda (ícono de disco).

## 2. Instalar las hojas

1. En el editor, elige la función **setup** y presiona **Ejecutar**.
2. Acepta los permisos que pida Google.
3. Vuelve a la hoja: deben aparecer las pestañas `config`, `jugadores`, `sesiones`, `preguntas`, `intentos` y `cortes`.
   La pestaña `preguntas` ya trae el nivel 1 de ejemplo.

## 3. Definir el PIN del administrador

1. En el editor: **Configuración del proyecto** (engranaje) › **Propiedades del script** › **Agregar propiedad**.
2. Nombre: `ADMIN_PIN`. Valor: el PIN que usarás (no lo escribas en el código).

## 4. Publicar la aplicación web

1. **Implementar › Nueva implementación › Tipo: Aplicación web**.
2. *Ejecutar como*: **Yo**. *Quién tiene acceso*: **Cualquier usuario**.
3. Copia la URL que termina en `/exec`.
4. En `index.html`, reemplaza `PEGAR_URL_DE_APPS_SCRIPT` por esa URL.

Cada vez que cambies `Code.gs`, debes **Administrar implementaciones › Editar › Nueva versión**;
si no, la app sigue usando el código anterior.

Para comprobar, abre la URL `/exec` en el navegador: debe mostrar `{"ok":true,"servicio":"peregrino"}`.

## 5. Opcional: cortes automáticos cada hora

Ejecuta **instalarDisparador** una vez. Así los cortes de cada semana se crean aunque nadie entre a la app.

## 6. Cargar el banco de preguntas

1. Abre la app (GitHub Pages o el archivo `index.html` desde un servidor) y entra con **Administrador** y tu PIN.
2. **Banco de preguntas**: pega el JSON de los niveles 2 a 7 y presiona **Validar**.
3. Si no hay errores, **Guardar banco**. Un nivel solo se activa si tiene 7 preguntas válidas.

## 7. Fecha de inicio

**Administrador › Configuración › Inicio del Nivel 1**. Cada nivel abre 7 días después, sábados a las 10:00 a. m.
Si cambias la fecha, los cortes se recalculan con los datos actuales.

## 8. Prueba antes de abrirlo

Haz un piloto con 5 a 10 personas: registro, un nivel completo, un abandono y revisión de la semana en el admin.

## Respaldo

En Google Sheets: **Archivo › Crear una copia**. Hazla antes de cualquier cambio importante o borrado.

## Límites conocidos

- Un solo PIN de administrador, sin usuarios separados.
- Entrar requiere teléfono y nombre, sin código por SMS. Quien conozca ambos puede entrar a esa cuenta.
- La URL `/exec` es pública (así lo exige el juego), pero el administrador requiere el PIN.
- Apps Script tiene cuotas diarias de Google; para unos cientos de participantes basta.
- Las respuestas de cada nivel se pierden al recargar la página, pero el tiempo sigue contando desde el inicio original.
