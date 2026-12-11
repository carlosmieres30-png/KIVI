# KIVI

Asistente personal en español con memoria propia y apoyo para proyectos legislativos y desarrollo de aplicaciones.

## Sitio publicado

Abrir Kivi: https://carlosmieres30-png.github.io/KIVI/

## Prototipo web disponible

Este repositorio incluye el primer MVP funcional de Kivi:

- Chat en español con interfaz adaptable para escritorio y móvil.
- Lectura en voz alta de las respuestas con la voz española disponible en el navegador.
- Memoria local persistente en el navegador.
- Comandos básicos para recordar datos y consultarlos.
- Conversaciones persistidas en el navegador.
- Diseño preparado para reemplazar el motor local por un proveedor de IA real.

El chat todavía no tiene un modelo de IA conectado: responde a saludos y a comandos básicos de memoria. Las respuestas restantes explican esta limitación.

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

Las conversaciones y recuerdos se almacenan en `localStorage` del navegador. No se envían a un servidor.
La lectura en voz alta usa la función de síntesis de voz del navegador; se puede activar o silenciar con el botón del parlante.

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
kivi podrá hablarme en el momento que ella quiera sin necesidad de haberla llamado

## Etapas futuras

1. Probar y mejorar el prototipo.
2. Organizar tareas y ayudar como secretaria.
3. Amplio conocimiento  en desarrollo y
   programación de apps experta en aportar ideas.
4. Amplio conocimiento en Armado y desarrollo
   de proyectos de ley con el fin de ayudar al              
   al pueblo Argentino. 