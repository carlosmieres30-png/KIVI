const STORAGE_KEYS = {
  messages: "kivi.messages.v1",
  memory: "kivi.memory.v1",
  voiceEnabled: "kivi.voice-enabled.v1",
};

const elements = {
  form: document.querySelector("#chat-form"),
  input: document.querySelector("#message-input"),
  messages: document.querySelector("#messages"),
  sendButton: document.querySelector("#send-button"),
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
};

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

function updateVoiceButton() {
  const label = voiceEnabled ? "Silenciar a Kivi" : "Activar voz de Kivi";
  elements.voiceToggle.setAttribute("aria-label", label);
  elements.voiceToggle.title = label;
  elements.voiceToggle.setAttribute("aria-pressed", String(voiceEnabled));
  elements.voiceToggle.classList.toggle("voice-enabled", voiceEnabled);
}

function speak(text) {
  if (!voiceEnabled || !("speechSynthesis" in window)) return;

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "es-AR";
  utterance.rate = 1;
  utterance.pitch = 1;
  const voices = window.speechSynthesis.getVoices();
  utterance.voice =
    voices.find((voice) => voice.lang.toLowerCase() === "es-ar") ||
    voices.find((voice) => voice.lang.toLowerCase().startsWith("es-")) ||
    voices.find((voice) => voice.lang.toLowerCase() === "es") ||
    null;
  window.speechSynthesis.speak(utterance);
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
  article.className = `message ${message.role}`;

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
    return "Todavía estoy creciendo, gordo. Ahora puedo conversar, guardar recuerdos y organizar nuestras conversaciones. Decime «Kivi, recordá que...» para que conserve una información.";
  }

  return "Leí tu mensaje, pero todavía no tengo conectada una IA para responder libremente. Por ahora puedo saludarte y guardar, mostrar u olvidar recuerdos.";
}

function persistMessages() {
  saveJson(STORAGE_KEYS.messages, messages);
}

function sendMessage(text) {
  const content = text.trim();
  if (!content) return;

  messages.push({ role: "user", content });
  renderMessage({ role: "user", content });

  const reply = respond(content);
  messages.push({ role: "assistant", content: reply });
  renderMessage({ role: "assistant", content: reply });
  speak(reply);

  persistMessages();
  elements.messages.scrollTop = elements.messages.scrollHeight;
}

elements.form.addEventListener("submit", (event) => {
  event.preventDefault();
  sendMessage(elements.input.value);
  elements.input.value = "";
  elements.input.style.height = "auto";
  elements.input.focus();
});

elements.input.addEventListener("input", () => {
  elements.input.style.height = "auto";
  elements.input.style.height = `${Math.min(elements.input.scrollHeight, 140)}px`;
  elements.sendButton.disabled = elements.input.value.trim().length === 0;
});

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

elements.voiceToggle.addEventListener("click", () => {
  voiceEnabled = !voiceEnabled;
  localStorage.setItem(STORAGE_KEYS.voiceEnabled, String(voiceEnabled));
  if (!voiceEnabled && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  updateVoiceButton();
});

function closeSidebar() {
  elements.sidebar.classList.remove("open");
  elements.sidebarBackdrop.classList.remove("open");
}

elements.sendButton.disabled = true;
if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
  elements.voiceToggle.disabled = true;
  elements.voiceToggle.title = "Este navegador no admite lectura en voz alta";
  elements.voiceToggle.setAttribute(
    "aria-label",
    "Este navegador no admite lectura en voz alta",
  );
} else {
  updateVoiceButton();
}
renderMessages();
renderMemory();
