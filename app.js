const STORAGE_KEYS = {
  messages: "kivi.messages.v1",
  memory: "kivi.memory.v1",
  voiceEnabled: "kivi.voice-enabled.v1",
  voiceURI: "kivi.voice-uri.v1",
  handsFreeEnabled: "kivi.hands-free-enabled.v1",
};

const elements = {
  form: document.querySelector("#chat-form"),
  appStatus: document.querySelector("#app-status"),
  input: document.querySelector("#message-input"),
  messages: document.querySelector("#messages"),
  sendButton: document.querySelector("#send-button"),
  micButton: document.querySelector("#mic-button"),
  micStatus: document.querySelector("#mic-status"),
  newChat: document.querySelector("#new-chat"),
  clearChat: document.querySelector("#clear-chat"),
  memoryCount: document.querySelector("#memory-count"),
  memoryDialog: document.querySelector("#memory-dialog"),
  openMemory: document.querySelector("#open-memory"),
  closeMemory: document.querySelector("#close-memory"),
  memoryList: document.querySelector("#memory-list"),
  clearMemory: document.querySelector("#clear-memory"),
  menuButton: document.querySelector("#menu-button"),
  sidebar: document.querySelector(".sidebar"),
  sidebarBackdrop: document.querySelector("#sidebar-backdrop"),
  voiceToggle: document.querySelector("#voice-toggle"),
  voiceSelect: document.querySelector("#voice-select"),
  testVoice: document.querySelector("#test-voice"),
  accessDialog: document.querySelector("#access-dialog"),
  accessForm: document.querySelector("#access-form"),
  accessPassword: document.querySelector("#access-password"),
  cancelAccess: document.querySelector("#cancel-access"),
};

const API_URL =
  typeof window.KIVI_API_URL === "string"
    ? window.KIVI_API_URL.trim().replace(/\/+$/, "")
    : "";

function readJson(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

let messages = readJson(STORAGE_KEYS.messages, []);
let memory = readJson(STORAGE_KEYS.memory, []);
let voiceEnabled = localStorage.getItem(STORAGE_KEYS.voiceEnabled) !== "false";
let selectedVoiceURI = localStorage.getItem(STORAGE_KEYS.voiceURI) || "";
let accessPassword = "";
let resolveAccessPassword;
let sending = false;
let recognition;
let isListening = false;
let recognitionError = "";
let handsFreeEnabled =
  localStorage.getItem(STORAGE_KEYS.handsFreeEnabled) === "true";
let voiceSpeaking = false;
let wakeWordDetected = false;
let pendingVoiceCommand = "";
let wakeTimeout;
let voiceCommandTimeout;
let recognitionRestartTimeout;

function preferredVoice(voices) {
  const spanishVoices = voices.filter((voice) =>
    voice.lang.toLowerCase().startsWith("es"),
  );
  const femaleNamePattern =
    /\b(female|mujer|monica|paulina|sabina|luciana|sofia|helena|elena|carmen|laura|maria|lucia|valentina|ximena|teresa|paloma|ana|camila|catalina|isabella|natalia)\b/i;
  return (
    spanishVoices.find((voice) => femaleNamePattern.test(voice.name)) ||
    spanishVoices.find((voice) => voice.lang.toLowerCase() === "es-ar") ||
    spanishVoices[0] ||
    null
  );
}

function populateVoiceSelect() {
  const voices = window.speechSynthesis?.getVoices() || [];
  const spanishVoices = voices.filter((voice) =>
    voice.lang.toLowerCase().startsWith("es"),
  );
  const availableVoices = spanishVoices.length > 0 ? spanishVoices : voices;
  const previousSelection = selectedVoiceURI;
  elements.voiceSelect.replaceChildren();

  if (availableVoices.length === 0) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "No hay voces disponibles";
    elements.voiceSelect.append(option);
    elements.voiceSelect.disabled = true;
    elements.testVoice.disabled = true;
    return;
  }

  availableVoices.forEach((voice) => {
    const option = document.createElement("option");
    option.value = voice.voiceURI;
    option.textContent = `${voice.name} (${voice.lang})`;
    elements.voiceSelect.append(option);
  });

  const savedVoice = availableVoices.find(
    (voice) => voice.voiceURI === previousSelection,
  );
  const voice = savedVoice || preferredVoice(availableVoices);
  selectedVoiceURI = voice.voiceURI;
  elements.voiceSelect.value = selectedVoiceURI;
  elements.voiceSelect.disabled = false;
  elements.testVoice.disabled = false;
  localStorage.setItem(STORAGE_KEYS.voiceURI, selectedVoiceURI);
}

function updateVoiceButton() {
  const label = voiceEnabled ? "Silenciar a Kivi" : "Activar voz de Kivi";
  elements.voiceToggle.setAttribute("aria-label", label);
  elements.voiceToggle.title = label;
  elements.voiceToggle.setAttribute("aria-pressed", String(voiceEnabled));
  elements.voiceToggle.classList.toggle("voice-enabled", voiceEnabled);
}

function speak(text) {
  if (!voiceEnabled || !("speechSynthesis" in window)) {
    startHandsFreeRecognition();
    return;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "es-AR";
  utterance.rate = 1;
  utterance.pitch = 1;
  const voices = window.speechSynthesis.getVoices();
  utterance.voice =
    voices.find((voice) => voice.voiceURI === selectedVoiceURI) ||
    preferredVoice(voices);
  if (handsFreeEnabled) {
    voiceSpeaking = true;
    if (isListening) recognition.stop();
    utterance.onend = resumeHandsFreeAfterSpeech;
    utterance.onerror = resumeHandsFreeAfterSpeech;
  }
  window.speechSynthesis.speak(utterance);
}

function resumeHandsFreeAfterSpeech() {
  voiceSpeaking = false;
  startHandsFreeRecognition();
}

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderMessage(message) {
  const article = document.createElement("article");
  article.className = `message ${message.role}${message.error ? " error" : ""}`;

  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.setAttribute("aria-hidden", "true");
  avatar.textContent = message.role === "assistant" ? "K" : "C";

  const body = document.createElement("div");
  body.className = "message-body";
  body.innerHTML = escapeHtml(message.content);

  article.append(avatar, body);
  elements.messages.append(article);
}

function renderMessages() {
  elements.messages.replaceChildren();

  if (messages.length === 0) {
    renderMessage({
      role: "assistant",
      content: "Hola, gordo, sí, acá estoy. ¿En qué te puedo ayudar?",
    });
  } else {
    messages.forEach(renderMessage);
  }

  elements.messages.scrollTop = elements.messages.scrollHeight;
}

function normalize(text) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function addMemory(value) {
  const cleanValue = value.trim();
  if (!cleanValue) return null;

  const existing = memory.find(
    (item) => normalize(item.value) === normalize(cleanValue),
  );
  if (existing) return existing;

  const item = {
    id: globalThis.crypto?.randomUUID?.() || String(Date.now()),
    value: cleanValue,
    createdAt: new Date().toISOString(),
  };
  memory.push(item);
  saveJson(STORAGE_KEYS.memory, memory);
  renderMemory();
  return item;
}

function removeMemory(id) {
  memory = memory.filter((item) => item.id !== id);
  saveJson(STORAGE_KEYS.memory, memory);
  renderMemory();
}

function renderMemory() {
  elements.memoryCount.textContent = String(memory.length);
  elements.memoryList.replaceChildren();

  if (memory.length === 0) {
    const empty = document.createElement("p");
    empty.className = "memory-empty";
    empty.textContent = "Todavía no hay recuerdos guardados.";
    elements.memoryList.append(empty);
    return;
  }

  memory.forEach((item) => {
    const row = document.createElement("div");
    row.className = "memory-item";

    const text = document.createElement("span");
    text.textContent = item.value;

    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Eliminar";
    remove.addEventListener("click", () => removeMemory(item.id));

    row.append(text, remove);
    elements.memoryList.append(row);
  });
}

function extractRememberedValue(text) {
  const match = text.match(
    /(?:kivi,\s*)?(?:recorda|recordá|guarda|guardá|memoriza)\s*(?:que\s*)?(.+)/i,
  );
  return match ? match[1].replace(/[.!]+$/, "").trim() : null;
}

function respond(text) {
  const clean = text.trim();
  const normalized = normalize(clean);

  if (/^kivi[,.! ]*(estas|esta|presentes|acá ests|aca ests)\??$/i.test(clean)) {
    return "Hola, gordo, sí, acá estoy. ¿En qué te puedo ayudar?";
  }

  if (/^(?:kivi[,.]?\s*)?(hola|buenos dias|buenas tardes|buenas noches)/i.test(clean)) {
    return "Hola, gordo. Acá estoy para ayudarte.";
  }

  const remembered = extractRememberedValue(clean);
  if (remembered) {
    addMemory(remembered);
    return `Listo, gordo. Voy a recordar esto: «${remembered}».`;
  }

  if (
    normalized.includes("que recordas") ||
    normalized.includes("que recuerdas") ||
    normalized.includes("mostrar memoria") ||
    normalized.includes("mis recuerdos")
  ) {
    if (memory.length === 0) {
      return "Por ahora no tengo recuerdos guardados.";
    }
    const list = memory.map((item) => `• ${item.value}`).join("\n");
    return `Esto es lo que recuerdo:\n${list}`;
  }

  if (/^(olvida|olvidá|borrar recuerdo)/i.test(normalized)) {
    const query = normalized
      .replace(/^(olvida|olvidá)\s*/, "")
      .replace(/^borrar recuerdo\s*/, "")
      .trim();
    if (!query) {
      return "Decime qué recuerdo querés que olvide.";
    }

    const found = memory.find((item) =>
      normalize(item.value).includes(query),
    );
    if (!found) {
      return "No encontré un recuerdo que coincida con eso.";
    }
    removeMemory(found.id);
    return `Olvidé: «${found.value}».`;
  }

  if (/(como estas|como te va|todo bien)/i.test(normalized)) {
    return "Estoy bien y lista para ayudarte. ¿Qué seguimos haciendo?";
  }

  if (/(gracias|muchas gracias)/i.test(normalized)) {
    return "De nada, gordo.";
  }

  if (/(ayudame|ayuda|que podes hacer)/i.test(normalized)) {
    const aiDescription = API_URL
      ? "responder preguntas con IA"
      : "conversar con respuestas básicas";
    return `Puedo ${aiDescription} y guardar recuerdos en este navegador. Decime «Kivi, recordá que...» para que conserve una información.`;
  }

  return null;
}

function persistMessages() {
  saveJson(STORAGE_KEYS.messages, messages);
}

function askForAccessPassword() {
  if (accessPassword) return Promise.resolve(accessPassword);

  elements.accessPassword.value = "";
  elements.accessDialog.showModal();
  elements.accessPassword.focus();
  return new Promise((resolve) => {
    resolveAccessPassword = resolve;
  });
}

function finishPasswordPrompt(value) {
  const resolve = resolveAccessPassword;
  resolveAccessPassword = undefined;
  if (elements.accessDialog.open) elements.accessDialog.close();
  resolve?.(value);
}

async function requestAIReply() {
  if (!API_URL) {
    throw new Error(
      "La IA todavía no está conectada. Falta configurar la dirección del servidor de Kivi.",
    );
  }

  const password = await askForAccessPassword();
  if (!password) {
    throw new Error("No se envió el mensaje porque no ingresaste la contraseña de Kivi.");
  }

  let response;
  try {
    response = await fetch(`${API_URL}/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${password}`,
      },
      body: JSON.stringify({
        messages: messages
          .filter((message) => !message.localOnly && !message.error)
          .slice(-12),
      }),
    });
  } catch (error) {
    console.error("Kivi AI request failed", error);
    throw new Error(
      "No pude conectar con el servidor de Kivi. Revisá la conexión y la URL configurada.",
    );
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error("El servidor de Kivi devolvió una respuesta inválida.");
  }

  if (response.status === 401) {
    accessPassword = "";
    throw new Error("La contraseña no es correcta. Volvé a enviar el mensaje e intentá otra vez.");
  }
  if (!response.ok) {
    throw new Error(result.error || "Kivi no pudo responder. Probá de nuevo más tarde.");
  }
  if (typeof result.reply !== "string" || !result.reply.trim()) {
    throw new Error("El modelo de IA no devolvió una respuesta.");
  }
  return result.reply.trim();
}

async function sendMessage(text) {
  const content = text.trim();
  if (!content || sending) return;
  sending = true;
  if (isListening) recognition.stop();
  elements.input.disabled = true;
  elements.sendButton.disabled = true;

  const localReply = respond(content);
  const isLocalReply = localReply !== null;
  messages.push({ role: "user", content, localOnly: isLocalReply });
  renderMessage({ role: "user", content });

  try {
    const reply = localReply ?? (await requestAIReply());
    messages.push({
      role: "assistant",
      content: reply,
      localOnly: isLocalReply,
    });
    renderMessage({ role: "assistant", content: reply });
    speak(reply);
  } catch (error) {
    const errorMessage =
      error instanceof Error
        ? error.message
        : "Ocurrió un error inesperado al pedir una respuesta.";
    console.error("Kivi could not answer", error);
    const errorReply = {
      role: "assistant",
      content: errorMessage,
      error: true,
      localOnly: true,
    };
    messages.push(errorReply);
    renderMessage(errorReply);
  } finally {
    sending = false;
    elements.input.disabled = false;
    elements.sendButton.disabled = elements.input.value.trim().length === 0;
    persistMessages();
    elements.messages.scrollTop = elements.messages.scrollHeight;
    startHandsFreeRecognition();
  }
}

elements.form.addEventListener("submit", (event) => {
  event.preventDefault();
  const content = elements.input.value;
  elements.input.value = "";
  elements.input.style.height = "auto";
  void sendMessage(content).then(() => elements.input.focus());
});

elements.input.addEventListener("input", () => {
  elements.input.style.height = "auto";
  elements.input.style.height = `${Math.min(elements.input.scrollHeight, 140)}px`;
  elements.sendButton.disabled =
    sending || elements.input.value.trim().length === 0;
});

function updateMicButton() {
  const label = handsFreeEnabled
    ? "Desactivar escucha manos libres"
    : "Activar escucha manos libres";
  elements.micButton.setAttribute("aria-label", label);
  elements.micButton.title = label;
  elements.micButton.classList.toggle(
    "listening",
    handsFreeEnabled && isListening,
  );
}

function createRecognition() {
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) return null;

  const instance = new SpeechRecognition();
  instance.lang = "es-AR";
  instance.continuous = false;
  instance.interimResults = true;
  instance.maxAlternatives = 1;

  instance.onstart = () => {
    isListening = true;
    recognitionError = "";
    elements.micStatus.textContent =
      "Manos libres activo. Decí «Kivi» para hablar.";
    updateMicButton();
  };

  instance.onresult = (event) => {
    const newResults = Array.from(event.results).slice(event.resultIndex);
    const interimTranscript = newResults
      .filter((result) => !result.isFinal)
      .map((result) => result[0].transcript.trim())
      .filter(Boolean)
      .join(" ");
    if (interimTranscript) {
      const heardWakeWord = /^\s*(?:kivi|kiwi|kivy|quibi)\b/i.test(
        interimTranscript,
      );
      elements.micStatus.textContent =
        wakeWordDetected || heardWakeWord
          ? "Te escucho; decime qué necesitás."
          : `Escuchando: ${interimTranscript}`;
    }

    const transcripts = newResults
      .filter((result) => result.isFinal)
      .map((result) => result[0].transcript.trim())
      .filter(Boolean);

    for (const transcript of transcripts) {
      if (!wakeWordDetected) {
        const wakeMatch = transcript.match(
          /^\s*(?:kivi|kiwi|kivy|quibi)\b[\s,.:;!?-]*/i,
        );
        if (!wakeMatch) continue;

        wakeWordDetected = true;
        const command = transcript.slice(wakeMatch[0].length).trim();
        if (
          /^(estas|esta|presente|estas ahi)$/.test(
            normalize(command).replace(/^[¿¡\s]+|[?!.]+$/g, ""),
          )
        ) {
          queueVoiceCommand("Kivi, estás?");
        } else if (command) {
          queueVoiceCommand(command);
        } else {
          elements.micStatus.textContent =
            "Te escucho; decime qué necesitás.";
          clearTimeout(wakeTimeout);
          wakeTimeout = setTimeout(resetWakeWord, 8000);
        }
        continue;
      }

      pendingVoiceCommand = `${pendingVoiceCommand} ${transcript}`.trim();
      elements.micStatus.textContent = "Te escucho; terminá de hablar.";
      clearTimeout(wakeTimeout);
      clearTimeout(voiceCommandTimeout);
      voiceCommandTimeout = setTimeout(sendVoiceCommand, 1200);
    }
  };

  instance.onerror = (event) => {
    const errorMessages = {
      "not-allowed":
        "Permití el acceso al micrófono en el navegador para usar manos libres.",
      "service-not-allowed":
        "El navegador no permitió usar el reconocimiento de voz.",
      "no-speech": "No detecté voz; sigo esperando que digas «Kivi».",
      network: "Falló el servicio de reconocimiento de voz del navegador.",
      "audio-capture": "No encontré un micrófono disponible en el dispositivo.",
    };
    recognitionError =
      errorMessages[event.error] || "No se pudo usar el reconocimiento de voz.";
    elements.micStatus.textContent = recognitionError;
    if (
      ["not-allowed", "service-not-allowed", "audio-capture"].includes(
        event.error,
      )
    ) {
      handsFreeEnabled = false;
      localStorage.setItem(STORAGE_KEYS.handsFreeEnabled, "false");
      updateMicButton();
    }
  };

  instance.onend = () => {
    isListening = false;
    updateMicButton();
    if (handsFreeEnabled && !sending && !voiceSpeaking) {
      if (!recognitionError) {
        elements.micStatus.textContent =
          "Manos libres activo. Decí «Kivi» para hablar.";
      }
      clearTimeout(recognitionRestartTimeout);
      recognitionRestartTimeout = setTimeout(
        startHandsFreeRecognition,
        700,
      );
    }
  };

  return instance;
}

function resetWakeWord() {
  wakeWordDetected = false;
  pendingVoiceCommand = "";
  elements.micStatus.textContent =
    "Manos libres activo. Decí «Kivi» para hablar.";
}

function queueVoiceCommand(command) {
  pendingVoiceCommand = command;
  wakeWordDetected = false;
  clearTimeout(wakeTimeout);
  clearTimeout(voiceCommandTimeout);
  voiceCommandTimeout = setTimeout(sendVoiceCommand, 1200);
}

function sendVoiceCommand() {
  const command = pendingVoiceCommand.trim();
  pendingVoiceCommand = "";
  wakeWordDetected = false;
  if (!command) return;
  elements.input.value = command;
  elements.input.dispatchEvent(new Event("input", { bubbles: true }));
  elements.form.requestSubmit();
}

function startHandsFreeRecognition() {
  if (
    !handsFreeEnabled ||
    sending ||
    voiceSpeaking ||
    isListening ||
    !recognition
  ) {
    return;
  }

  clearTimeout(recognitionRestartTimeout);
  try {
    recognition.start();
  } catch (error) {
    console.error("Kivi hands-free recognition could not start", error);
    elements.micStatus.textContent =
      "No se pudo activar el micrófono. Revisá los permisos del navegador.";
  }
}

function toggleHandsFree() {
  handsFreeEnabled = !handsFreeEnabled;
  localStorage.setItem(
    STORAGE_KEYS.handsFreeEnabled,
    String(handsFreeEnabled),
  );

  if (!handsFreeEnabled) {
    clearTimeout(wakeTimeout);
    clearTimeout(voiceCommandTimeout);
    clearTimeout(recognitionRestartTimeout);
    wakeWordDetected = false;
    pendingVoiceCommand = "";
    if (isListening) recognition.stop();
    elements.micStatus.textContent = "Escucha manos libres desactivada.";
    updateMicButton();
    return;
  }

  recognition ||= createRecognition();
  if (!recognition) {
    handsFreeEnabled = false;
    localStorage.setItem(STORAGE_KEYS.handsFreeEnabled, "false");
    elements.micStatus.textContent =
      "Este navegador no admite escucha continua. Probá con Chrome.";
    updateMicButton();
    return;
  }

  elements.micStatus.textContent =
    "Activando micrófono; aceptá el permiso del navegador.";
  updateMicButton();
  startHandsFreeRecognition();
}

elements.micButton.addEventListener("click", toggleHandsFree);

elements.input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    elements.form.requestSubmit();
  }
});

elements.newChat.addEventListener("click", () => {
  messages = [];
  persistMessages();
  renderMessages();
  elements.input.focus();
  closeSidebar();
});

elements.clearChat.addEventListener("click", () => {
  if (messages.length === 0) return;
  messages = [];
  persistMessages();
  renderMessages();
});

elements.openMemory.addEventListener("click", () => {
  renderMemory();
  elements.memoryDialog.showModal();
  closeSidebar();
});

elements.closeMemory.addEventListener("click", () => {
  elements.memoryDialog.close();
});

elements.clearMemory.addEventListener("click", () => {
  if (memory.length === 0) return;
  memory = [];
  saveJson(STORAGE_KEYS.memory, memory);
  renderMemory();
});

elements.memoryDialog.addEventListener("click", (event) => {
  if (event.target === elements.memoryDialog) {
    elements.memoryDialog.close();
  }
});

elements.menuButton.addEventListener("click", () => {
  elements.sidebar.classList.add("open");
  elements.sidebarBackdrop.classList.add("open");
});

elements.sidebarBackdrop.addEventListener("click", closeSidebar);

elements.accessForm.addEventListener("submit", (event) => {
  event.preventDefault();
  accessPassword = elements.accessPassword.value;
  finishPasswordPrompt(accessPassword);
});

elements.cancelAccess.addEventListener("click", () => finishPasswordPrompt(null));
elements.accessDialog.addEventListener("cancel", (event) => {
  event.preventDefault();
  finishPasswordPrompt(null);
});

elements.voiceToggle.addEventListener("click", () => {
  voiceEnabled = !voiceEnabled;
  localStorage.setItem(STORAGE_KEYS.voiceEnabled, String(voiceEnabled));
  if (!voiceEnabled && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  updateVoiceButton();
});

elements.voiceSelect.addEventListener("change", () => {
  selectedVoiceURI = elements.voiceSelect.value;
  localStorage.setItem(STORAGE_KEYS.voiceURI, selectedVoiceURI);
});

elements.testVoice.addEventListener("click", () => {
  speak("Hola, soy Kivi. Esta es la voz que elegiste para mí.");
});

function closeSidebar() {
  elements.sidebar.classList.remove("open");
  elements.sidebarBackdrop.classList.remove("open");
}

elements.sendButton.disabled = true;
const supportsSpeechRecognition =
  Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
elements.appStatus.textContent = API_URL
  ? "IA configurada"
  : "IA pendiente de configurar";
if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
  elements.voiceToggle.disabled = true;
  elements.voiceToggle.title = "Este navegador no admite lectura en voz alta";
  elements.voiceToggle.setAttribute(
    "aria-label",
    "Este navegador no admite lectura en voz alta",
  );
} else {
  updateVoiceButton();
  populateVoiceSelect();
  window.speechSynthesis.addEventListener(
    "voiceschanged",
    populateVoiceSelect,
  );
}
renderMessages();
renderMemory();
if (!supportsSpeechRecognition) {
  elements.micButton.disabled = true;
  elements.micButton.title =
    "Este navegador no admite escucha continua. Probá con Chrome.";
  elements.micStatus.textContent =
    "Este navegador no admite escucha continua. Probá con Chrome.";
} else if (handsFreeEnabled) {
  recognition = createRecognition();
  startHandsFreeRecognition();
} else {
  elements.micStatus.textContent =
    "Tocá el micrófono una vez para activar manos libres; después decí «Kivi».";
  updateMicButton();
}
