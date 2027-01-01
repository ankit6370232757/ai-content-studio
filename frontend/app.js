const authView = document.querySelector("#auth-view");
const appShell = document.querySelector("#app-shell");
const authForm = document.querySelector("#auth-form");
const authError = document.querySelector("#auth-error");
const toast = document.querySelector("#toast");
const state = {
  user: null,
  authMode: "login",
  currentView: "dashboard",
  currentContentId: null,
  currentCampaignId: null,
  variations: [],
  activeVariation: 0,
  plans: null,
  libraryPage: 1,
  libraryPages: 1,
  libraryQuery: "",
  libraryType: "",
  toastTimer: null,
  searchTimer: null
};

async function api(url, options = {}) {
  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers
      }
    });
  } catch {
    throw new Error("Could not reach the application server. Check that it is running and try again.");
  }

  if (response.status === 204) return null;
  let data;
  try {
    data = await response.json();
  } catch {
    data = {};
  }
  if (response.status === 401 && state.user) {
    state.user = null;
    showAuth("Your session expired. Sign in again to continue.");
  }
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
  return data;
}

function setAuthMode(mode) {
  state.authMode = mode;
  const registering = mode === "register";
  document.querySelector("#auth-title").textContent = registering ? "Create your account" : "Welcome back";
  document.querySelector("#auth-description").textContent = registering
    ? "Make a space for your best ideas."
    : "Sign in to continue to your content studio.";
  document.querySelector("#auth-name-wrap").classList.toggle("hidden", !registering);
  authForm.elements.name.required = registering;
  authForm.elements.password.autocomplete = registering ? "new-password" : "current-password";
  document.querySelector("#auth-submit").textContent = registering ? "Create account" : "Sign in";
  document.querySelector("#auth-switch-copy").textContent = registering ? "Already have an account?" : "New to Canvas?";
  document.querySelector("#auth-switch").textContent = registering ? "Sign in" : "Create an account";
  authError.textContent = "";
}

function showAuth(message = "") {
  setAuthMode("login");
  authView.classList.remove("hidden");
  appShell.classList.add("hidden");
  authError.textContent = message;
}

function showApp() {
  authView.classList.add("hidden");
  appShell.classList.remove("hidden");
  const firstName = state.user.name.trim().split(/\s+/)[0];
  document.querySelector("#sidebar-name").textContent = state.user.name;
  document.querySelector("#sidebar-email").textContent = state.user.email;
  document.querySelector("#sidebar-avatar").textContent = firstName[0].toUpperCase();
  document.querySelector("#settings-avatar").textContent = firstName[0].toUpperCase();
  document.querySelector("#settings-email").textContent = state.user.email;
  document.querySelector("#profile-form").elements.name.value = state.user.name;
  document.querySelector("#welcome-title").textContent = `Good to see you, ${firstName}`;
  document.querySelectorAll(".admin-nav").forEach(element => {
    element.classList.toggle("hidden", state.user.role !== "admin");
  });
}

function notify(message) {
  toast.textContent = message;
  toast.classList.remove("hidden");
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => toast.classList.add("hidden"), 3000);
}

function setView(view) {
  const target = document.querySelector(`#view-${view}`);
  if (!target) return;
  state.currentView = view;
  document.querySelectorAll(".view").forEach(section => section.classList.toggle("active", section === target));
  document.querySelectorAll(".nav-item").forEach(button => button.classList.toggle("active", button.dataset.view === view));
  const labels = {
    dashboard: "Overview",
    create: "Create content",
    library: "Content library",
    campaigns: "Marketing calendar",
    templates: "Templates",
    brands: "Brand voice",
    billing: "Plans & usage",
    admin: "Admin dashboard",
    settings: "Settings"
  };
  document.querySelector("#current-section").textContent = labels[view];
  window.scrollTo({ top: 0, behavior: "smooth" });
  if (view === "dashboard") loadDashboard();
  if (view === "library") loadLibrary();
  if (view === "templates") loadTemplates();
  if (view === "brands") loadBrands();
  if (view === "campaigns") loadCampaigns();
  if (view === "billing") loadBilling();
  if (view === "admin") window.CanvasAdmin.load();
}

document.addEventListener("click", event => {
  const viewButton = event.target.closest("[data-view]");
  if (viewButton) {
    event.preventDefault();
    setView(viewButton.dataset.view);
  }
  const viewLink = event.target.closest("[data-view-link]");
  if (viewLink) {
    event.preventDefault();
    setView(viewLink.dataset.viewLink);
  }
});

document.querySelector("#auth-switch").addEventListener("click", () => {
  setAuthMode(state.authMode === "login" ? "register" : "login");
});

authForm.addEventListener("submit", async event => {
  event.preventDefault();
  const submit = document.querySelector("#auth-submit");
  submit.disabled = true;
  authError.textContent = "";
  const payload = Object.fromEntries(new FormData(authForm));
  try {
    const path = state.authMode === "register" ? "/api/auth/register" : "/api/auth/login";
    const result = await api(path, { method: "POST", body: JSON.stringify(payload) });
    state.user = result.user;
    authForm.reset();
    showApp();
    await loadWorkspace();
  } catch (error) {
    authError.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
});

async function signOut() {
  try {
    await api("/api/auth/logout", { method: "POST" });
  } catch (error) {
    notify(error.message);
    return;
  }
  state.user = null;
  state.currentContentId = null;
  authForm.reset();
  showAuth();
}
document.querySelector("#logout-button").addEventListener("click", signOut);
document.querySelector("#settings-logout").addEventListener("click", signOut);
document.querySelector("#profile-form").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const error = document.querySelector("#profile-error");
  error.textContent = "";
  try {
    const result = await api("/api/auth/profile", {
      method: "PATCH",
      body: JSON.stringify({ name: form.elements.name.value })
    });
    state.user = result.user;
    showApp();
    notify("Profile updated.");
  } catch (failure) {
    error.textContent = failure.message;
  }
});

async function checkHealth() {
  const indicator = document.querySelector(".api-state");
  const status = document.querySelector("#status");
  try {
    const response = await fetch("/health");
    if (!response.ok) throw new Error("Service unavailable");
    status.textContent = "Services online";
    indicator.className = "api-state online";
  } catch {
    status.textContent = "Service unavailable";
    indicator.className = "api-state offline";
  }
}

async function loadWorkspace() {
  await checkHealth();
  const startDate = document.querySelector("#campaign-form").elements.startDate;
  if (!startDate.value) startDate.value = new Date().toISOString().slice(0, 10);
  await Promise.all([loadDashboard(), loadTemplates(), loadBrands()]);
  setView("dashboard");
  updateSocialPreview();
}

function formatDate(value) {
  return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

async function loadDashboard() {
  try {
    const data = await api("/api/dashboard");
    document.querySelector("#stat-total").textContent = data.stats.total;
    document.querySelector("#stat-month").textContent = data.stats.thisMonth;
    document.querySelector("#stat-templates").textContent = data.stats.templates;
    document.querySelector("#stat-brands").textContent = data.stats.brandProfiles;
    const recent = document.querySelector("#recent-content");
    if (!data.recent.length) {
      recent.innerHTML = '<div class="empty-state">Your recent content will appear here after you create something.</div>';
      return;
    }
    recent.innerHTML = data.recent.map(item => `
      <div class="recent-row" role="button" tabindex="0" data-open-content="${escapeHtml(item._id)}">
        <span class="recent-title">${escapeHtml(item.title)}</span>
        <span class="type-chip">${escapeHtml(item.type)}</span>
        <span class="recent-meta">${escapeHtml(item.platform || "No platform")}</span>
        <span class="date-text">${formatDate(item.createdAt)}</span>
      </div>`).join("");
  } catch (error) {
    document.querySelector("#recent-content").innerHTML = `<div class="empty-state">${escapeHtml(error.message)}</div>`;
  }
}

function populateGenerator(item) {
  const form = document.querySelector("#generator");
  for (const field of ["type", "platform", "audience", "goal", "tone", "sentiment", "length", "cta"]) {
    if (item[field] !== undefined && form.elements[field]) form.elements[field].value = item[field];
  }
  form.elements.keywords.value = (item.keywords || []).join(", ");
  form.elements.prompt.value = item.prompt || "";
  if (item.brandProfile) form.elements.brandProfileId.value = item.brandProfile._id || item.brandProfile;
  document.querySelector("#template-select").value = "";
}

async function openContent(id) {
  try {
    const { item } = await api(`/api/content/${encodeURIComponent(id)}`);
    populateGenerator(item);
    state.currentContentId = item._id;
    state.variations = item.variations?.length ? [...item.variations] : [item.output || ""];
    if (!state.variations.includes(item.output)) state.variations[0] = item.output || state.variations[0];
    state.activeVariation = 0;
    renderOutput();
    setView("create");
  } catch (error) {
    notify(error.message);
  }
}

document.addEventListener("click", event => {
  const row = event.target.closest("[data-open-content]");
  if (row) openContent(row.dataset.openContent);
});
document.addEventListener("keydown", event => {
  const row = event.target.closest("[data-open-content]");
  if (row && (event.key === "Enter" || event.key === " ")) {
    event.preventDefault();
    openContent(row.dataset.openContent);
  }
});

async function loadLibrary() {
  const list = document.querySelector("#library-list");
  list.innerHTML = '<div class="surface empty-state">Loading your library...</div>';
  const params = new URLSearchParams({ page: String(state.libraryPage) });
  if (state.libraryQuery) params.set("q", state.libraryQuery);
  if (state.libraryType) params.set("type", state.libraryType);
  try {
    const data = await api(`/api/content?${params}`);
    state.libraryPages = Math.max(1, data.pages);
    document.querySelector("#library-summary").textContent = `${data.total} saved ${data.total === 1 ? "item" : "items"} · Page ${data.page} of ${state.libraryPages}`;
    document.querySelector("#page-prev").disabled = data.page <= 1;
    document.querySelector("#page-next").disabled = data.page >= state.libraryPages;
    if (!data.items.length) {
      list.innerHTML = '<div class="surface empty-state">Nothing here yet. Try another search, or create your first piece of content.</div>';
      return;
    }
    list.innerHTML = data.items.map(item => `
      <article class="library-card">
        <div class="library-card-main" role="button" tabindex="0" data-open-content="${escapeHtml(item._id)}">
          <div class="library-card-heading"><h3>${escapeHtml(item.title)}</h3><span class="type-chip">${escapeHtml(item.type)}</span></div>
          <p>${escapeHtml(item.output || item.prompt || "")}</p>
          <span class="date-text">${escapeHtml(item.platform || "No platform")} · ${formatDate(item.updatedAt || item.createdAt)}</span>
        </div>
        <div class="library-card-actions"><button class="mini-button" data-copy-content="${escapeHtml(item._id)}" data-copy-text="${escapeHtml(item.output || "")}">Copy</button><button class="mini-button danger" data-delete-content="${escapeHtml(item._id)}">Delete</button></div>
      </article>`).join("");
  } catch (error) {
    list.innerHTML = `<div class="surface empty-state">${escapeHtml(error.message)}</div>`;
  }
}

document.querySelector("#library-search").addEventListener("input", () => {
  clearTimeout(state.searchTimer);
  state.searchTimer = setTimeout(() => {
    state.libraryQuery = document.querySelector("#library-search").value.trim();
    state.libraryPage = 1;
    loadLibrary();
  }, 250);
});
document.querySelector("#library-type").addEventListener("change", event => {
  state.libraryType = event.target.value;
  state.libraryPage = 1;
  loadLibrary();
});
document.querySelector("#page-prev").addEventListener("click", () => {
  if (state.libraryPage > 1) state.libraryPage -= 1;
  loadLibrary();
});
document.querySelector("#page-next").addEventListener("click", () => {
  if (state.libraryPage < state.libraryPages) state.libraryPage += 1;
  loadLibrary();
});

document.addEventListener("click", async event => {
  const deleteButton = event.target.closest("[data-delete-content]");
  if (deleteButton) {
    if (!window.confirm("Delete this saved content? This cannot be undone.")) return;
    try {
      await api(`/api/content/${deleteButton.dataset.deleteContent}`, { method: "DELETE" });
      notify("Content deleted.");
      if (state.currentContentId === deleteButton.dataset.deleteContent) {
        state.currentContentId = null;
        state.variations = [];
        document.querySelector("#output-workspace").classList.add("hidden");
        document.querySelector("#output-placeholder").classList.remove("hidden");
      }
      await Promise.all([loadLibrary(), loadDashboard()]);
    } catch (error) {
      notify(error.message);
    }
  }
  const copyButton = event.target.closest("[data-copy-content]");
  if (copyButton) {
    try {
      await navigator.clipboard.writeText(copyButton.dataset.copyText);
      notify("Copied to clipboard.");
    } catch {
      notify("Could not access the clipboard in this browser.");
    }
  }
});

async function loadTemplates() {
  try {
    const data = await api("/api/templates");
    const select = document.querySelector("#template-select");
    select.innerHTML = '<option value="">Start from scratch</option>' + data.items.map(item =>
      `<option value="${escapeHtml(item._id)}">${escapeHtml(item.name)}</option>`
    ).join("");
    const list = document.querySelector("#template-list");
    list.innerHTML = data.items.length ? data.items.map(item => `
      <article class="manager-card">
        <div class="manager-card-top"><div><h3>${escapeHtml(item.name)}</h3><span class="type-chip">${escapeHtml(item.type)}</span></div><div class="manager-card-actions"><button class="mini-button" data-edit-template="${escapeHtml(item._id)}">Edit</button><button class="mini-button danger" data-delete-template="${escapeHtml(item._id)}">Delete</button></div></div>
        <p>${escapeHtml(item.prompt)}</p><p>${escapeHtml(item.platform || "No platform")} · ${escapeHtml(item.tone)} tone</p>
        <div class="form-actions"><button class="button outline small" data-use-template="${escapeHtml(item._id)}">Use template</button></div>
      </article>`).join("") : '<div class="surface empty-state">Your saved templates will live here. Create one to make repeat work quicker.</div>';
    list.dataset.items = JSON.stringify(data.items);
  } catch (error) {
    document.querySelector("#template-list").innerHTML = `<div class="surface empty-state">${escapeHtml(error.message)}</div>`;
  }
}

function resetTemplateForm() {
  const form = document.querySelector("#template-form");
  form.reset();
  form.elements.id.value = "";
  document.querySelector("#template-form-title").textContent = "Create a template";
  document.querySelector("#template-submit").textContent = "Save template";
  document.querySelector("#template-cancel").classList.add("hidden");
  document.querySelector("#template-error").textContent = "";
}
document.querySelector("#template-cancel").addEventListener("click", resetTemplateForm);
document.querySelector("#template-form").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const id = form.elements.id.value;
  const payload = Object.fromEntries(new FormData(form));
  delete payload.id;
  const error = document.querySelector("#template-error");
  error.textContent = "";
  try {
    await api(id ? `/api/templates/${id}` : "/api/templates", {
      method: id ? "PUT" : "POST",
      body: JSON.stringify(payload)
    });
    resetTemplateForm();
    await Promise.all([loadTemplates(), loadDashboard()]);
    notify(id ? "Template updated." : "Template saved.");
  } catch (failure) {
    error.textContent = failure.message;
  }
});
document.querySelector("#template-list").addEventListener("click", async event => {
  const items = JSON.parse(event.currentTarget.dataset.items || "[]");
  const id = event.target.dataset.editTemplate || event.target.dataset.useTemplate || event.target.dataset.deleteTemplate;
  if (!id) return;
  const item = items.find(entry => String(entry._id) === id);
  if (!item) return;
  if (event.target.dataset.useTemplate) {
    const form = document.querySelector("#generator");
    form.elements.type.value = item.type;
    form.elements.prompt.value = item.prompt;
    form.elements.tone.value = item.tone;
    if (item.platform) form.elements.platform.value = item.platform;
    document.querySelector("#template-select").value = id;
    setView("create");
    notify("Template added to your brief.");
  } else if (event.target.dataset.editTemplate) {
    const form = document.querySelector("#template-form");
    for (const field of ["id", "name", "type", "prompt", "tone", "platform"]) form.elements[field].value = field === "id" ? id : item[field] || "";
    document.querySelector("#template-form-title").textContent = "Edit template";
    document.querySelector("#template-submit").textContent = "Update template";
    document.querySelector("#template-cancel").classList.remove("hidden");
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  } else if (event.target.dataset.deleteTemplate && window.confirm("Delete this template?")) {
    try {
      await api(`/api/templates/${id}`, { method: "DELETE" });
      await Promise.all([loadTemplates(), loadDashboard()]);
      notify("Template deleted.");
    } catch (error) {
      notify(error.message);
    }
  }
});
document.querySelector("#template-select").addEventListener("change", async event => {
  if (!event.target.value) return;
  try {
    const data = await api("/api/templates");
    const item = data.items.find(entry => entry._id === event.target.value);
    if (!item) return;
    const form = document.querySelector("#generator");
    form.elements.type.value = item.type;
    form.elements.prompt.value = item.prompt;
    form.elements.tone.value = item.tone;
    if (item.platform) form.elements.platform.value = item.platform;
  } catch (error) {
    notify(error.message);
  }
});

async function loadBrands() {
  try {
    const data = await api("/api/brands");
    const select = document.querySelector("#brand-select");
    select.innerHTML = '<option value="">No brand profile</option>' + data.items.map(item =>
      `<option value="${escapeHtml(item._id)}">${escapeHtml(item.name)}</option>`
    ).join("");
    const list = document.querySelector("#brand-list");
    list.innerHTML = data.items.length ? data.items.map(item => `
      <article class="manager-card">
        <div class="manager-card-top"><div><h3>${escapeHtml(item.name)}</h3><p>${escapeHtml(item.voice || "No voice notes yet")}</p></div><div class="manager-card-actions"><button class="mini-button" data-edit-brand="${escapeHtml(item._id)}">Edit</button><button class="mini-button danger" data-delete-brand="${escapeHtml(item._id)}">Delete</button></div></div>
        <p>${escapeHtml(item.description || "No brand description")}</p><p>Audience: ${escapeHtml(item.audience || "Not specified")}</p>
        ${item.vocabulary.length ? `<p>Words to use: ${item.vocabulary.map(escapeHtml).join(", ")}</p>` : ""}
      </article>`).join("") : '<div class="surface empty-state">No brand profiles yet. Add your voice and give every draft a consistent point of view.</div>';
    list.dataset.items = JSON.stringify(data.items);
  } catch (error) {
    document.querySelector("#brand-list").innerHTML = `<div class="surface empty-state">${escapeHtml(error.message)}</div>`;
  }
}
function resetBrandForm() {
  const form = document.querySelector("#brand-form");
  form.reset();
  form.elements.id.value = "";
  document.querySelector("#brand-form-title").textContent = "Create a brand profile";
  document.querySelector("#brand-submit").textContent = "Save brand profile";
  document.querySelector("#brand-cancel").classList.add("hidden");
  document.querySelector("#brand-error").textContent = "";
}
document.querySelector("#brand-cancel").addEventListener("click", resetBrandForm);
document.querySelector("#brand-form").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const id = form.elements.id.value;
  const payload = Object.fromEntries(new FormData(form));
  delete payload.id;
  payload.vocabulary = payload.vocabulary.split(",").map(word => word.trim()).filter(Boolean);
  const error = document.querySelector("#brand-error");
  error.textContent = "";
  try {
    await api(id ? `/api/brands/${id}` : "/api/brands", {
      method: id ? "PUT" : "POST",
      body: JSON.stringify(payload)
    });
    resetBrandForm();
    await Promise.all([loadBrands(), loadDashboard()]);
    notify(id ? "Brand profile updated." : "Brand profile saved.");
  } catch (failure) {
    error.textContent = failure.message;
  }
});
document.querySelector("#brand-list").addEventListener("click", async event => {
  const items = JSON.parse(event.currentTarget.dataset.items || "[]");
  const id = event.target.dataset.editBrand || event.target.dataset.deleteBrand;
  if (!id) return;
  const item = items.find(entry => String(entry._id) === id);
  if (!item) return;
  if (event.target.dataset.editBrand) {
    const form = document.querySelector("#brand-form");
    for (const field of ["id", "name", "description", "audience", "voice", "vocabulary"]) {
      const value = field === "id" ? id : field === "vocabulary" ? item.vocabulary.join(", ") : item[field] || "";
      form.elements[field].value = value;
    }
    document.querySelector("#brand-form-title").textContent = "Edit brand profile";
    document.querySelector("#brand-submit").textContent = "Update brand profile";
    document.querySelector("#brand-cancel").classList.remove("hidden");
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  } else if (window.confirm("Delete this brand profile? Existing content will be kept.")) {
    try {
      await api(`/api/brands/${id}`, { method: "DELETE" });
      await Promise.all([loadBrands(), loadDashboard()]);
      notify("Brand profile deleted.");
    } catch (error) {
      notify(error.message);
    }
  }
});

function renderOutput() {
  const placeholder = document.querySelector("#output-placeholder");
  const workspace = document.querySelector("#output-workspace");
  if (!state.variations.length) {
    placeholder.classList.remove("hidden");
    workspace.classList.add("hidden");
    return;
  }
  placeholder.classList.add("hidden");
  workspace.classList.remove("hidden");
  const tabs = document.querySelector("#variation-tabs");
  tabs.innerHTML = state.variations.map((_, index) =>
    `<button type="button" class="variation-tab ${index === state.activeVariation ? "active" : ""}" data-variation="${index}">Option ${index + 1}</button>`
  ).join("");
  document.querySelector("#output").value = state.variations[state.activeVariation] || "";
  updateWordCount();
}
document.querySelector("#variation-tabs").addEventListener("click", event => {
  const tab = event.target.closest("[data-variation]");
  if (!tab) return;
  state.variations[state.activeVariation] = document.querySelector("#output").value;
  state.activeVariation = Number(tab.dataset.variation);
  renderOutput();
});
function updateWordCount() {
  const text = document.querySelector("#output").value.trim();
  const words = text ? text.split(/\s+/).length : 0;
  document.querySelector("#word-count").textContent = `${words} ${words === 1 ? "word" : "words"}`;
  document.querySelector("#save-state").textContent = "Edits not saved";
}
document.querySelector("#output").addEventListener("input", updateWordCount);

document.querySelector("#generator").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const error = document.querySelector("#generate-error");
  const button = document.querySelector("#generate");
  error.textContent = "";
  button.disabled = true;
  button.innerHTML = "<span>◌</span> Creating your draft...";
  document.querySelector("#draft-state").textContent = "WORKING";
  document.querySelector("#draft-state").classList.add("working");
  state.variations = [];
  renderOutput();
  const payload = Object.fromEntries(new FormData(form));
  payload.keywords = payload.keywords.split(",").map(word => word.trim()).filter(Boolean);
  delete payload.templateId;
  if (!payload.brandProfileId) delete payload.brandProfileId;
  state.currentContentId = null;
  try {
    const data = await api("/api/generate", { method: "POST", body: JSON.stringify(payload) });
    state.currentContentId = data.id;
    state.variations = data.variations?.length ? data.variations : [data.output];
    state.activeVariation = 0;
    renderOutput();
    document.querySelector("#draft-state").textContent = "DRAFT SAVED";
    document.querySelector("#save-state").textContent = "Saved to your library";
    await loadDashboard();
    notify("Your content is ready and saved.");
  } catch (failure) {
    error.textContent = failure.message;
    document.querySelector("#draft-state").textContent = "NOT READY";
    document.querySelector("#output-placeholder").classList.remove("hidden");
    document.querySelector("#output-placeholder strong").textContent = "We couldn’t create that draft.";
    document.querySelector("#output-placeholder p").textContent = failure.message;
  } finally {
    button.disabled = false;
    button.innerHTML = "<span>✳</span> Generate content";
    document.querySelector("#draft-state").classList.remove("working");
  }
});

document.querySelector("#save-output").addEventListener("click", async () => {
  if (!state.currentContentId) return;
  state.variations[state.activeVariation] = document.querySelector("#output").value;
  const button = document.querySelector("#save-output");
  button.disabled = true;
  try {
    await api(`/api/content/${state.currentContentId}`, {
      method: "PATCH",
      body: JSON.stringify({ output: state.variations[0], variations: state.variations })
    });
    document.querySelector("#save-state").textContent = "Saved to your library";
    notify("Your edits are saved.");
    await loadDashboard();
  } catch (error) {
    notify(error.message);
  } finally {
    button.disabled = false;
  }
});
document.querySelector("#copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(document.querySelector("#output").value);
    notify("Copied to clipboard.");
  } catch {
    notify("Could not access the clipboard in this browser.");
  }
});
document.querySelector("#download").addEventListener("click", () => {
  const text = document.querySelector("#output").value;
  const slug = (document.querySelector("#generator").elements.type.value || "content").replace(/[^a-z0-9-]/gi, "-");
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${slug}-draft.txt`;
  anchor.click();
  URL.revokeObjectURL(url);
});

async function downloadDocument(format) {
  const text = document.querySelector("#output").value.trim();
  if (!text) {
    notify("Generate or open a draft before exporting.");
    return;
  }
  const prompt = document.querySelector("#generator").elements.prompt.value.trim();
  const title = prompt.slice(0, 100) || "Content draft";
  try {
    const response = await fetch(`/api/export/${format}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, text })
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      if (response.status === 401 && state.user) {
        state.user = null;
        showAuth("Your session expired. Sign in again to continue.");
      }
      throw new Error(error.error || `Export failed (${response.status}).`);
    }
    const file = await response.blob();
    const url = URL.createObjectURL(file);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "content-draft"}.${format}`;
    anchor.click();
    URL.revokeObjectURL(url);
    notify(`${format.toUpperCase()} export downloaded.`);
  } catch (error) {
    notify(error.message);
  }
}
document.querySelector("#export-pdf").addEventListener("click", () => downloadDocument("pdf"));
document.querySelector("#export-docx").addEventListener("click", () => downloadDocument("docx"));

document.querySelector(".tool-tabs").addEventListener("click", event => {
  const tab = event.target.closest("[data-tool]");
  if (!tab) return;
  document.querySelectorAll(".tool-tab").forEach(button => button.classList.toggle("active", button === tab));
  document.querySelectorAll(".tool-view").forEach(view => view.classList.toggle("active", view.id === `tool-${tab.dataset.tool}`));
  if (tab.dataset.tool === "preview") updateSocialPreview();
});

document.querySelector("#output").addEventListener("input", updateSocialPreview);
document.querySelector("#preview-platform").addEventListener("change", updateSocialPreview);

function updateSocialPreview() {
  const platform = document.querySelector("#preview-platform").value;
  const copy = document.querySelector("#output").value.trim();
  const profiles = {
    Instagram: { author: state.user?.name || "Your brand", meta: "Sponsored · Original audio", actions: "♡ Like　　◯ Comment　　↗ Share" },
    Facebook: { author: state.user?.name || "Your brand", meta: "Sponsored · Public", actions: "Like　　Comment　　Share" },
    LinkedIn: { author: state.user?.name || "Your brand", meta: "Promoted · 1,204 followers", actions: "Like　　Comment　　Repost　　Send" },
    X: { author: `@${(state.user?.name || "yourbrand").toLowerCase().replace(/\s+/g, "")}`, meta: "Just now · Public", actions: "♡ Reply　　↻ Repost　　♡ Like" }
  };
  const profile = profiles[platform] || profiles.Instagram;
  document.querySelector("#social-card").innerHTML = `
    <div class="social-card-head"><span class="social-avatar">${escapeHtml(profile.author[0]?.toUpperCase() || "B")}</span><span><strong>${escapeHtml(profile.author)}</strong><small>${escapeHtml(profile.meta)}</small></span></div>
    <div class="social-card-copy">${escapeHtml(copy || "Your post preview will appear here.")}</div>
    <div class="social-card-meta">${escapeHtml(profile.actions)}</div>`;
}

function syllableEstimate(word) {
  const normalized = word.toLowerCase().replace(/[^a-z]/g, "");
  if (normalized.length < 4) return 1;
  const groups = normalized.match(/[aeiouy]+/g)?.length || 1;
  return Math.max(1, groups - (normalized.endsWith("e") ? 1 : 0));
}

function analyzeSeo() {
  const draft = document.querySelector("#output").value.trim();
  const keyword = document.querySelector("#seo-keyword").value.trim().toLowerCase();
  const type = document.querySelector("#generator").elements.type.value;
  const titleInput = document.querySelector("#seo-title");
  const metaInput = document.querySelector("#seo-meta");
  const lines = draft.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (!draft) {
    document.querySelector("#seo-results").innerHTML = '<p class="muted">Generate or open a draft first.</p>';
    return;
  }
  if (!titleInput.value && lines[0]) titleInput.value = lines[0].replace(/^#+\s*/, "").slice(0, 65);
  if (!metaInput.value) metaInput.value = draft.replace(/\s+/g, " ").slice(0, 155);

  const words = draft.match(/\b[\p{L}\p{N}'-]+\b/gu) || [];
  const lowerDraft = draft.toLowerCase();
  const keywordCount = keyword ? (lowerDraft.match(new RegExp(keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")) || []).length : 0;
  const density = words.length ? keywordCount / words.length * 100 : 0;
  const headings = lines.filter(line => /^#{1,6}\s/.test(line) || (line.length < 75 && !/[.!?]$/.test(line))).length;
  const sentences = draft.split(/[.!?]+/).map(sentence => sentence.trim()).filter(Boolean);
  const syllables = words.reduce((sum, word) => sum + syllableEstimate(word), 0);
  const averageSentence = words.length / Math.max(1, sentences.length);
  const readability = words.length
    ? Math.round(206.835 - 1.015 * averageSentence - 84.6 * syllables / words.length)
    : 0;
  const title = titleInput.value.trim();
  const meta = metaInput.value.trim();
  const checks = [
    { good: title.length >= 30 && title.length <= 60, text: `SEO title is ${title.length} characters. Aim for 30–60 characters.` },
    { good: meta.length >= 120 && meta.length <= 160, text: `Meta description is ${meta.length} characters. Aim for 120–160 characters.` },
    { good: headings >= (type === "blog" ? 2 : 1), text: `${headings} possible headings detected. Use descriptive headings to make longer copy easier to scan.` },
    { good: words.length >= (type === "blog" ? 300 : 20), text: `${words.length} words detected. Review content length for the chosen format.` },
    { good: Boolean(keyword) && keywordCount > 0, text: keyword ? `Target phrase appears ${keywordCount} time${keywordCount === 1 ? "" : "s"} (${density.toFixed(1)}% density).` : "Add a target keyword to check relevance." },
    { good: !keyword || title.toLowerCase().includes(keyword), text: keyword ? "Include the target phrase in the SEO title where natural." : "Choose one clear target keyword or phrase." },
    { good: !keyword || lines.slice(0, 2).join(" ").toLowerCase().includes(keyword), text: keyword ? "Use the target phrase naturally near the start of the draft." : "Check that the introduction makes the topic clear." },
    { good: averageSentence <= 24, text: `Average sentence length is about ${Math.round(averageSentence)} words. Shorter sentences can improve scanability.` },
    { good: readability >= 45, text: `Estimated readability score: ${readability}. Treat this as a rough language heuristic.` }
  ];
  const score = Math.round(checks.filter(check => check.good).length / checks.length * 100);
  document.querySelector("#seo-results").innerHTML = `
    <div class="seo-score-row"><strong>Draft checklist score</strong><span class="seo-score">${score}/100</span></div>
    ${checks.map(check => `<div class="seo-check ${check.good ? "good" : "warn"}">${escapeHtml(check.text)}</div>`).join("")}`;
}
document.querySelector("#analyze-seo").addEventListener("click", analyzeSeo);

document.querySelector(".tool-view#tool-assistant").addEventListener("click", async event => {
  const button = event.target.closest("[data-assistant-action]");
  if (!button) return;
  const output = document.querySelector("#output");
  const start = output.selectionStart;
  const end = output.selectionEnd;
  const selected = start !== end;
  const text = selected ? output.value.slice(start, end) : output.value;
  if (!text.trim()) {
    document.querySelector("#assistant-error").textContent = "Generate or open a draft before using the writing assistant.";
    return;
  }
  document.querySelector("#assistant-error").textContent = "";
  const action = button.dataset.assistantAction;
  const originalLabel = button.textContent;
  button.disabled = true;
  button.textContent = "Working…";
  try {
    const data = await api("/api/assistant", {
      method: "POST",
      body: JSON.stringify({
        action,
        text,
        targetLanguage: document.querySelector("#assistant-language").value,
        tone: document.querySelector("#generator").elements.tone.value
      })
    });
    output.value = selected
      ? `${output.value.slice(0, start)}${data.output.trim()}${output.value.slice(end)}`
      : data.output.trim();
    if (state.variations.length) state.variations[state.activeVariation] = output.value;
    updateWordCount();
    updateSocialPreview();
    document.querySelector("#save-state").textContent = state.currentContentId ? "Assistant edit not saved" : "Draft is not saved yet";
    notify("Writing assistant updated your draft. Save edits to keep the change.");
  } catch (error) {
    document.querySelector("#assistant-error").textContent = error.message;
  } finally {
    button.disabled = false;
    button.textContent = originalLabel;
  }
});

async function loadCampaigns(selectedId = state.currentCampaignId) {
  const select = document.querySelector("#campaign-select");
  const calendar = document.querySelector("#campaign-calendar");
  try {
    const data = await api("/api/campaigns");
    select.innerHTML = '<option value="">Choose a campaign</option>' + data.items.map(item =>
      `<option value="${escapeHtml(item._id)}">${escapeHtml(item.title)} · ${formatDate(item.startDate)}</option>`
    ).join("");
    if (!data.items.length) {
      state.currentCampaignId = null;
      calendar.innerHTML = '<div class="empty-state">Your 30-day plan will appear here after you generate one.</div>';
      return;
    }
    const id = data.items.some(item => String(item._id) === String(selectedId)) ? selectedId : data.items[0]._id;
    select.value = id;
    await openCampaign(id);
  } catch (error) {
    calendar.innerHTML = `<div class="empty-state">${escapeHtml(error.message)}</div>`;
  }
}

async function openCampaign(id) {
  try {
    const { item } = await api(`/api/campaigns/${encodeURIComponent(id)}`);
    state.currentCampaignId = item._id;
    const calendar = document.querySelector("#campaign-calendar");
    calendar.innerHTML = `
      <div class="campaign-title-row"><strong>${escapeHtml(item.title)}</strong><button class="mini-button danger" id="delete-campaign">Delete plan</button></div>
      ${item.days.map(day => `
        <article class="campaign-day">
          <div class="campaign-date">DAY ${day.day}<br>${escapeHtml(day.date.slice(5))}</div>
          <div><h3>${escapeHtml(day.idea)}</h3><p>${escapeHtml(day.copy)}</p><small>${escapeHtml(day.platform)} · ${escapeHtml(day.type)} · ${escapeHtml(day.pillar)}</small></div>
          <label class="sr-only" for="campaign-status-${day.day}">Day ${day.day} status</label>
          <select id="campaign-status-${day.day}" data-campaign-day="${day.day}">
            <option value="planned" ${day.status === "planned" ? "selected" : ""}>Planned</option>
            <option value="in-progress" ${day.status === "in-progress" ? "selected" : ""}>In progress</option>
            <option value="published" ${day.status === "published" ? "selected" : ""}>Published</option>
          </select>
        </article>`).join("")}`;
    document.querySelector("#delete-campaign").addEventListener("click", async () => {
      if (!window.confirm("Delete this 30-day campaign?")) return;
      try {
        await api(`/api/campaigns/${item._id}`, { method: "DELETE" });
        state.currentCampaignId = null;
        await loadCampaigns();
        notify("Campaign deleted.");
      } catch (error) {
        notify(error.message);
      }
    });
    calendar.querySelectorAll("[data-campaign-day]").forEach(select => {
      select.addEventListener("change", async () => {
        try {
          await api(`/api/campaigns/${item._id}/days/${select.dataset.campaignDay}`, {
            method: "PATCH",
            body: JSON.stringify({ status: select.value })
          });
          notify("Calendar status updated.");
        } catch (error) {
          notify(error.message);
          await openCampaign(item._id);
        }
      });
    });
  } catch (error) {
    document.querySelector("#campaign-calendar").innerHTML = `<div class="empty-state">${escapeHtml(error.message)}</div>`;
  }
}

document.querySelector("#campaign-select").addEventListener("change", event => {
  if (event.target.value) openCampaign(event.target.value);
});
document.querySelector("#campaign-form").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const error = document.querySelector("#campaign-error");
  const button = document.querySelector("#campaign-submit");
  const platforms = Array.from(form.querySelectorAll('[name="platforms"]:checked'), input => input.value);
  error.textContent = "";
  if (!platforms.length || platforms.length > 4) {
    error.textContent = "Choose between one and four channels.";
    return;
  }
  const body = Object.fromEntries(new FormData(form));
  body.platforms = platforms;
  button.disabled = true;
  button.textContent = "Planning your 30 days…";
  try {
    const data = await api("/api/campaigns", { method: "POST", body: JSON.stringify(body) });
    state.currentCampaignId = data.item._id;
    await loadCampaigns(state.currentCampaignId);
    notify("Your campaign calendar is ready.");
  } catch (failure) {
    error.textContent = failure.message;
  } finally {
    button.disabled = false;
    button.textContent = "✳ Generate 30-day plan";
  }
});

async function loadBilling() {
  try {
    const [planData, accountData] = await Promise.all([
      api("/api/billing/plans"),
      api("/api/billing/me")
    ]);
    state.plans = planData.plans;
    const usage = accountData.usage;
    const progress = usage.quota ? Math.min(100, usage.used / usage.quota * 100) : 0;
    document.querySelector("#usage-summary").innerHTML = `
      <strong>${escapeHtml(usage.planName)} plan · ${usage.used} of ${usage.quota} generations used</strong>
      <span>${usage.remaining} remaining this month${usage.planExpiresAt ? ` · Renews ${formatDate(usage.planExpiresAt)}` : ""}</span>
      <div class="usage-progress"><i style="width:${progress}%"></i></div>`;
    document.querySelector("#plan-cards").innerHTML = Object.entries(planData.plans).map(([key, plan]) => `
      <article class="plan-card ${key === usage.plan ? "current" : ""}">
        <h2>${escapeHtml(plan.name)}</h2>
        <div class="plan-price">${plan.monthlyPrice ? `₹${plan.monthlyPrice}` : "Free"}${plan.monthlyPrice ? '<small> / 30 days</small>' : ""}</div>
        <p>${plan.monthlyQuota} AI actions per month. Assistant edits and campaign plans also use your allowance.</p>
        ${key === usage.plan ? '<span class="current-label">CURRENT PLAN</span>' : key !== "free" ? `<button class="button outline small" data-plan-select="${key}">Choose ${escapeHtml(plan.name)}</button>` : "" }
      </article>`).join("");
    const payment = document.querySelector("#upi-details");
    payment.innerHTML = planData.payment.enabled
      ? `<img src="${escapeHtml(planData.payment.qrDataUrl)}" alt="UPI payment QR code"><div><strong>${escapeHtml(planData.payment.payeeName)}</strong><p>UPI ID<br><strong>${escapeHtml(planData.payment.upiId)}</strong></p><button class="mini-button" id="copy-upi" data-upi-id="${escapeHtml(planData.payment.upiId)}" type="button">Copy UPI ID</button></div>`
      : "<p>UPI payment has not been configured by the administrator.</p>";
    document.querySelector("#payment-form button[type=submit]").disabled = !planData.payment.enabled;
    document.querySelector("#billing-history").innerHTML = accountData.history.length
      ? accountData.history.map(item => `<div class="billing-row"><span><strong>${escapeHtml(item.plan)} · ₹${item.amountINR}</strong><small>UTR ${escapeHtml(item.upiReference)} · ${formatDate(item.createdAt)}${item.adminNote ? `<br>${escapeHtml(item.adminNote)}` : ""}</small></span><span class="billing-status ${item.status}">${escapeHtml(item.status)}</span></div>`).join("")
      : '<div class="empty-state">No payment requests yet.</div>';
    document.querySelector("#payment-error").textContent = "";
    document.querySelector("#payment-form").dataset.paymentEnabled = String(planData.payment.enabled);
    document.querySelector("#payment-form [name=plan]").value = "pro";
  } catch (error) {
    document.querySelector("#usage-summary").textContent = error.message;
  }
}

document.querySelector("#plan-cards").addEventListener("click", event => {
  const button = event.target.closest("[data-plan-select]");
  if (!button) return;
  document.querySelector("#payment-form [name=plan]").value = button.dataset.planSelect;
  document.querySelector("#payment-form").scrollIntoView({ behavior: "smooth", block: "center" });
});
document.querySelector("#upi-details").addEventListener("click", async event => {
  if (event.target.id !== "copy-upi") return;
  try {
    const button = event.target;
    const upi = button.dataset.upiId;
    if (!upi) throw new Error("Could not read the UPI ID.");
    await navigator.clipboard.writeText(upi);
    notify("UPI ID copied.");
  } catch (error) {
    notify(error.message || "Could not access the clipboard.");
  }
});
document.querySelector("#payment-form").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const error = document.querySelector("#payment-error");
  if (form.dataset.paymentEnabled !== "true") {
    error.textContent = "UPI payments are not configured yet.";
    return;
  }
  error.textContent = "";
  const button = document.querySelector("#payment-submit");
  button.disabled = true;
  try {
    await api("/api/billing/request", {
      method: "POST",
      body: JSON.stringify({
        plan: form.elements.plan.value,
        upiReference: form.elements.upiReference.value
      })
    });
    form.elements.upiReference.value = "";
    notify("Payment reference submitted. Your plan changes after admin verification.");
    await loadBilling();
  } catch (failure) {
    error.textContent = failure.message;
  } finally {
    button.disabled = form.dataset.paymentEnabled !== "true";
  }
});

window.CanvasApp = { api, escapeHtml, formatDate, notify, state };

async function boot() {
  try {
    const result = await api("/api/auth/me");
    state.user = result.user;
    showApp();
    await loadWorkspace();
  } catch (error) {
    if (!state.user && !error.message.includes("session")) {
      authError.textContent = "";
    }
  }
}

checkHealth();
boot();
