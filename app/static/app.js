const $ = id => document.getElementById(id);
let selectedDocument = null;
let chats = [];
let activeChatId = null;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[character]));
}

async function api(url, options = {}) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({ detail: "Unexpected server response" }));
  if (!response.ok) throw new Error(data.detail || "Request failed");
  return data;
}

function applyTheme(theme, save = true) {
  const selectedTheme = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = selectedTheme;
  document.querySelectorAll("[data-theme-choice]").forEach(button => {
    button.classList.toggle("active", button.dataset.themeChoice === selectedTheme);
    button.setAttribute("aria-pressed", String(button.dataset.themeChoice === selectedTheme));
  });
  if (save) localStorage.setItem("knowledge-assistant-theme", selectedTheme);
}

function inlineMarkdown(value) {
  let html = escapeHtml(value);
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, "$1<em>$2</em>");
  html = html.replace(/\[(\d+)\]/g, '<sup class="citation">[$1]</sup>');
  return html;
}

function renderMarkdown(value) {
  const lines = String(value).replace(/\r\n?/g, "\n").split("\n");
  const output = [];
  let paragraph = [];
  let listType = null;
  let codeLines = null;

  const flushParagraph = () => {
    if (paragraph.length) {
      output.push(`<p>${paragraph.map(inlineMarkdown).join("<br>")}</p>`);
      paragraph = [];
    }
  };
  const closeList = () => {
    if (listType) {
      output.push(`</${listType}>`);
      listType = null;
    }
  };

  for (const line of lines) {
    if (codeLines) {
      if (/^\s*```/.test(line)) {
        output.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
        codeLines = null;
      } else {
        codeLines.push(line);
      }
      continue;
    }
    if (/^\s*```/.test(line)) {
      flushParagraph();
      closeList();
      codeLines = [];
      continue;
    }
    const heading = line.match(/^\s{0,3}(#{1,6})\s+(.+)$/);
    const bullet = line.match(/^\s*[-*+]\s+(.+)$/);
    const numbered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    const quote = line.match(/^\s*&gt;\s?(.*)$/) || line.match(/^\s*>\s?(.*)$/);
    if (!line.trim()) {
      flushParagraph();
      closeList();
    } else if (heading) {
      flushParagraph();
      closeList();
      const level = heading[1].length;
      output.push(`<h${level}>${inlineMarkdown(heading[2])}</h${level}>`);
    } else if (bullet || numbered) {
      flushParagraph();
      const nextType = bullet ? "ul" : "ol";
      if (listType !== nextType) {
        closeList();
        output.push(`<${nextType}>`);
        listType = nextType;
      }
      output.push(`<li>${inlineMarkdown((bullet || numbered)[1])}</li>`);
    } else if (quote) {
      flushParagraph();
      closeList();
      output.push(`<blockquote>${inlineMarkdown(quote[1])}</blockquote>`);
    } else {
      closeList();
      paragraph.push(line);
    }
  }
  flushParagraph();
  closeList();
  if (codeLines) output.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
  return output.join("");
}

function currentChat() {
  return chats.find(chat => chat.id === activeChatId);
}

function createChat() {
  const chat = { id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, title: "New chat", messages: [] };
  chats.unshift(chat);
  activeChatId = chat.id;
  renderHistory();
  renderConversation();
  $("question").focus();
  closeSidebar();
}

function renderHistory() {
  const history = $("chatHistory");
  const activeChats = chats.filter(chat => chat.messages.length);
  if (!activeChats.length) {
    history.innerHTML = '<p class="sidebar-empty">Your conversations will appear here.</p>';
    return;
  }
  history.innerHTML = activeChats.map(chat => `
    <button class="history-item${chat.id === activeChatId ? " active" : ""}" type="button" data-chat-id="${escapeHtml(chat.id)}" title="${escapeHtml(chat.title)}">
      <span class="history-icon" aria-hidden="true">▱</span><span class="history-title">${escapeHtml(chat.title)}</span>
    </button>`).join("");
}

function renderSources(sources) {
  if (!sources || !sources.length) return "";
  const items = sources.map((source, index) => `
    <li class="source-item">
      <span class="source-number">${index + 1}</span>
      <span class="source-details"><strong>${escapeHtml(source.filename)}</strong><small>Chunk ${escapeHtml(source.chunk)}${source.distance !== undefined ? ` · Distance ${escapeHtml(source.distance)}` : ""}</small></span>
    </li>`).join("");
  return `<section class="sources"><div class="sources-heading">Sources</div><ol>${items}</ol></section>`;
}

function renderMessage(message) {
  if (message.role === "user") {
    return `<article class="message-row user-row"><div class="user-message">${escapeHtml(message.text)}</div></article>`;
  }
  if (message.role === "pending") {
    return `<article class="message-row assistant-row"><div class="assistant-avatar" aria-hidden="true">✳</div><div class="assistant-content"><div class="thinking"><span>Thinking</span><i></i><i></i><i></i></div></div></article>`;
  }
  const sources = renderSources(message.sources);
  const mode = message.mode ? `<div class="answer-mode">Answer mode: ${escapeHtml(message.mode)}</div>` : "";
  return `<article class="message-row assistant-row"><div class="assistant-avatar" aria-hidden="true">✳</div><div class="assistant-content"><div class="markdown-body">${renderMarkdown(message.text)}</div>${sources}${mode}</div></article>`;
}

function renderConversation() {
  const conversation = $("conversation");
  const chat = currentChat();
  const messages = chat ? chat.messages : [];
  if (!messages.length) {
    conversation.innerHTML = $("welcomeTemplate").innerHTML;
    bindSuggestions();
    return;
  }
  conversation.innerHTML = messages.map(renderMessage).join("");
  conversation.scrollTop = conversation.scrollHeight;
}

function updateScopeLabel() {
  const selected = document.querySelector(".doc-item.selected .doc-name");
  $("scopeLabel").textContent = selected ? `Searching in ${selected.textContent}` :
    (document.querySelectorAll(".document-row").length ? "Searching all uploaded documents" : "Ask anything about your documents");
}

function bindSuggestions() {
  document.querySelectorAll("[data-prompt]").forEach(button => {
    button.addEventListener("click", () => {
      $("question").value = button.dataset.prompt;
      $("question").focus();
      resizeComposer();
    });
  });
}

async function health() {
  try {
    const data = await api("/api/health");
    $("status").textContent = data.llm_configured ? "Gemini ready" : "Retrieval mode";
    $("status").parentElement.classList.add("online");
  } catch {
    $("status").textContent = "API unavailable";
    $("status").parentElement.classList.add("offline");
  }
}

async function loadDocuments() {
  try {
    const data = await api("/api/documents");
    $("documents").innerHTML = data.documents.length ? `
      <button class="doc-item all-documents${selectedDocument === null ? " selected" : ""}" type="button" data-select="all">
        <span class="doc-symbol" aria-hidden="true">▤</span><span class="doc-name">All documents</span>
      </button>
      ${data.documents.map(doc => `
        <div class="document-row">
          <button class="doc-item${selectedDocument === doc.document_id ? " selected" : ""}" type="button" data-select="${escapeHtml(doc.document_id)}" title="${escapeHtml(doc.filename)}">
            <span class="doc-symbol" aria-hidden="true">▤</span>
            <span class="doc-info"><span class="doc-name">${escapeHtml(doc.filename)}</span><small>${escapeHtml(doc.chunks)} chunks</small></span>
          </button>
          <button class="delete-document" type="button" data-delete="${escapeHtml(doc.document_id)}" title="Delete ${escapeHtml(doc.filename)}" aria-label="Delete ${escapeHtml(doc.filename)}">×</button>
        </div>`).join("")}` : '<p class="sidebar-empty documents-empty">No documents yet. Add a PDF or TXT file to get started.</p>';

    document.querySelectorAll("[data-select]").forEach(button => button.addEventListener("click", () => {
      selectedDocument = button.dataset.select === "all" ? null : button.dataset.select;
      loadDocuments();
      updateScopeLabel();
      closeSidebar();
    }));
    document.querySelectorAll("[data-delete]").forEach(button => button.addEventListener("click", async () => {
      if (!confirm("Delete this document from the knowledge base?")) return;
      try {
        await api(`/api/documents/${encodeURIComponent(button.dataset.delete)}`, { method: "DELETE" });
        if (selectedDocument === button.dataset.delete) selectedDocument = null;
        await loadDocuments();
        updateScopeLabel();
      } catch (error) {
        alert(error.message);
      }
    }));
    updateScopeLabel();
  } catch (error) {
    $("documents").innerHTML = `<p class="sidebar-empty">${escapeHtml(error.message)}</p>`;
  }
}

function openFilePicker() {
  $("file").click();
}

async function uploadDocument() {
  const file = $("file").files[0];
  if (!file) {
    $("uploadMsg").textContent = "Choose a PDF or TXT file first.";
    return;
  }
  const formData = new FormData();
  formData.append("file", file);
  $("uploadBtn").disabled = true;
  $("uploadMsg").textContent = "Processing document…";
  try {
    const result = await api("/api/documents/upload", { method: "POST", body: formData });
    $("uploadMsg").textContent = `Added ${result.filename} · ${result.chunks} chunks`;
    $("file").value = "";
    $("pendingUpload").hidden = true;
    await loadDocuments();
  } catch (error) {
    $("uploadMsg").textContent = error.message;
  } finally {
    $("uploadBtn").disabled = false;
  }
}

async function submitQuestion(event) {
  event.preventDefault();
  const question = $("question").value.trim();
  if (!question) return;
  if (!activeChatId || !currentChat()) createChat();
  const chat = currentChat();
  if (!chat.messages.length) chat.title = question.length > 42 ? `${question.slice(0, 42).trim()}…` : question;
  chat.messages.push({ role: "user", text: question });
  const pendingId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  chat.messages.push({ role: "pending", id: pendingId });
  $("question").value = "";
  resizeComposer();
  renderHistory();
  renderConversation();
  $("sendButton").disabled = true;
  try {
    const result = await api("/api/chat/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, document_id: selectedDocument })
    });
    const pending = chat.messages.findIndex(message => message.id === pendingId);
    if (pending !== -1) chat.messages.splice(pending, 1, {
      role: "assistant",
      text: result.answer,
      sources: result.sources || [],
      mode: result.mode
    });
  } catch (error) {
    const pending = chat.messages.findIndex(message => message.id === pendingId);
    if (pending !== -1) chat.messages.splice(pending, 1, { role: "assistant", text: `**Unable to answer:** ${error.message}` });
  } finally {
    $("sendButton").disabled = false;
    renderHistory();
    if (activeChatId === chat.id) renderConversation();
  }
}

function resizeComposer() {
  const textarea = $("question");
  textarea.style.height = "auto";
  textarea.style.height = `${Math.min(textarea.scrollHeight, 180)}px`;
}

function openSidebar() {
  $("sidebar").classList.add("open");
  $("sidebarScrim").classList.add("visible");
}

function closeSidebar() {
  $("sidebar").classList.remove("open");
  $("sidebarScrim").classList.remove("visible");
}

$("newChat").addEventListener("click", createChat);
$("chatHistory").addEventListener("click", event => {
  const button = event.target.closest("[data-chat-id]");
  if (!button) return;
  activeChatId = button.dataset.chatId;
  renderHistory();
  renderConversation();
  closeSidebar();
});
$("uploadPicker").addEventListener("click", openFilePicker);
$("attachButton").addEventListener("click", openFilePicker);
$("file").addEventListener("change", () => {
  const file = $("file").files[0];
  $("pendingUpload").hidden = !file;
  $("pendingFilename").textContent = file ? file.name : "";
  $("uploadMsg").textContent = "";
});
$("uploadBtn").addEventListener("click", uploadDocument);
$("refreshBtn").addEventListener("click", loadDocuments);
$("askForm").addEventListener("submit", submitQuestion);
$("question").addEventListener("input", resizeComposer);
$("question").addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    $("askForm").requestSubmit();
  }
});
$("menuButton").addEventListener("click", openSidebar);
$("sidebarClose").addEventListener("click", closeSidebar);
$("sidebarScrim").addEventListener("click", closeSidebar);
$("settingsBtn").addEventListener("click", () => {
  const panel = $("settingsPanel");
  panel.hidden = !panel.hidden;
  $("settingsBtn").setAttribute("aria-expanded", String(!panel.hidden));
});
document.querySelectorAll("[data-theme-choice]").forEach(button => {
  button.addEventListener("click", () => applyTheme(button.dataset.themeChoice));
});
document.addEventListener("keydown", event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    createChat();
  }
  if (event.key === "Escape") closeSidebar();
});

applyTheme(localStorage.getItem("knowledge-assistant-theme") || "dark", false);
renderConversation();
health();
loadDocuments();
