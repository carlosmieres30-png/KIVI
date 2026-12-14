# KIVI

Asistente personal en español con memoria propia y apoyo para proyectos legislativos y desarrollo de aplicaciones.

## Sitio publicado

Abrir Kivi: https://carlosmieres30-png.github.io/KIVI/

## Prototipo web disponible

Este repositorio incluye la interfaz web y el servidor de Kivi:

- Chat en español con interfaz adaptable para escritorio y móvil.
- Lectura en voz alta con selector de las voces disponibles en español en el navegador.
- Escucha manos libres en español tras activarla con el micrófono y decir «Kivi» para hablar.
- Memoria local persistente en el navegador.
- Comandos básicos para recordar datos y consultarlos.
- Conversaciones persistidas en el navegador.
- Respuestas generadas por Google Gemini a través de un Cloudflare Worker.

El código está preparado, pero todavía hay que crear las cuentas, guardar las claves privadas y desplegar el Worker para activar las respuestas de IA. Los saludos y comandos de memoria siguen funcionando localmente.

### Ejecutar

No requiere instalación de dependencias:

```bash
cd KIVI
python3 -m http.server 4173
```

Abrir `http://localhost:4173`.

### Usar la memoria

- `Kivi, recordá que mi proyecto se llama Banco Digital Ciudadano`
- `¿Qué recordás?`
- `Olvidá proyecto`

Las conversaciones y recuerdos se almacenan en `localStorage` del navegador. Al solicitar una respuesta de IA, los últimos mensajes no locales se envían a Google Gemini para generar contexto. Los comandos de memoria se procesan localmente y se excluyen del historial enviado. La lectura en voz alta y sus voces disponibles dependen del navegador y del dispositivo. La escucha manos libres requiere permiso del micrófono; el navegador puede procesar el audio para reconocer voz. Solo se envía la frase reconocida a Kivi al decir «Kivi» y luego el mensaje. La escucha puede pausarse cuando el teléfono suspende la pestaña.

### Activar la IA

1. Crear una clave de Gemini en [Google AI Studio](https://aistudio.google.com/app/apikey) y una cuenta en [Cloudflare](https://dash.cloudflare.com/sign-up).
2. Instalar Node.js y, desde la carpeta `worker`, ejecutar `npx wrangler login`.
3. Guardar los secretos (Wrangler los pide en la terminal y no se suben a Git):

   ```bash
   npx wrangler secret put GEMINI_API_KEY
   npx wrangler secret put KIVI_ACCESS_PASSWORD
   ```

   Usar una contraseña propia, larga y distinta de la clave de Google.
4. Desde `worker`, desplegar el servidor:

   ```bash
   npx wrangler deploy
   ```

5. Copiar la dirección `workers.dev` que informa Wrangler en `config.js`, como `window.KIVI_API_URL = "https://kivi-ai.tu-cuenta.workers.dev";`.
6. Publicar ese cambio en GitHub. Al enviar el primer mensaje que requiera IA, Kivi pedirá la contraseña configurada en el paso 3.

La clave de Gemini solo existe como secreto en Cloudflare; nunca debe escribirse en `config.js`, el navegador ni el repositorio. La web es pública y el servidor protege el uso del modelo con una contraseña. No compartas esa contraseña. Las respuestas pueden tener costos o límites según la cuenta y las condiciones vigentes de Google.

## Visión

KIVI será una asistente personal en español, como una secretaria digital, creada por etapas con apoyo de varias inteligencias artificiales.

## Prototipo inicial

- KIVI estará destinada únicamente a Carlos Ariel Mieres.
- Reconocerá su rostro y su voz.
- Solo responderá a él, no a otras personas.
- Cuando Carlos diga «Kivi, ¿estás?», responderá:
  «Hola, gordo, sí, acá estoy. En Qué te puedo ayudar?».

## Privacidad y control

- El acceso a aplicaciones y dispositivos será solo por órdenes autorizadas únicamente por la voz y reconocimiento facial de Carlos Ariel Mieres.
- WhatsApp, cámara y otras funciones no se abrirán por cuenta propiade Kivi.
- El bloqueo y desbloqueo del teléfono pasará a control de Kivi solo con órdenes de Carlos Ariel Mieres.
Si otra persona que no sea Carlos Ariel Mieres kivi le dirá que no tiene autorización de tocar el teléfono.
kivi podrá hablarme en el momento que ella quiera sin necesidad de haberla llamado.

## Etapas futuras

1. Probar y mejorar el prototipo.
2. Organizar tareas y ayudar como secretaria.
3. Amplio conocimiento  en desarrollo y
   programación de apps experta en aportar ideas.
4. Amplio conocimiento en Armado y desarrollo
   de proyectos de ley con el fin de ayudar al              
   al pueblo Argentino. 