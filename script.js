const API_BASE = "/api";

let currentUser = null;
let usersCache = [];
let feedCache = [];
let spotlightCache = [];
let activeDiscoveryMode = "destacados";
let currentFilters = {};

const navItems = document.querySelectorAll(".nav-item");
const sections = document.querySelectorAll("section");
const feedContainer = document.getElementById("feed-container");
const storiesContainer = document.querySelector(".stories-container");
const showcaseGrid = document.getElementById("showcase-grid");
const profileSection = document.getElementById("profile-section");
const inboxContainer = document.getElementById("inbox-container");
const spotlightContainer = document.getElementById("spotlight-container");
const authModal = document.getElementById("auth-modal");
const postModal = document.getElementById("post-modal");
const playerModal = document.getElementById("player-modal");
const toast = document.getElementById("toast");
const topAuthBtn = document.getElementById("top-auth-btn");

const discoverySearchInput = document.querySelector("#discovery-section .search-bar input");
const discoveryChips = document.querySelectorAll(".discovery-categories .chip");
const availableFilter = document.getElementById("filter-available");
const minAgeFilter = document.getElementById("filter-min-age");
const maxAgeFilter = document.getElementById("filter-max-age");
const footFilter = document.getElementById("filter-foot");
const applyFiltersBtn = document.getElementById("apply-filters");

function showToast(message, isError = false) {
  toast.textContent = message;
  toast.classList.remove("hidden", "error");
  if (isError) toast.classList.add("error");
  setTimeout(() => toast.classList.add("hidden"), 2800);
}

async function api(path, options = {}) {
  const headers = options.headers || {};
  if (!(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }
  if (currentUser?.id) {
    headers["x-user-id"] = String(currentUser.id);
  }
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "API error");
  return data;
}

function switchSection(targetId) {
  sections.forEach((section) => {
    section.classList.toggle("active-section", section.id === targetId);
  });
}

function profileBadge(user) {
  return user.isAvailable ? '<span class="status-pill free">Libre</span>' : '<span class="status-pill busy">Con club</span>';
}

function renderStories() {
  const entries = [
    { name: "Tu historia", img: "https://i.pravatar.cc/150?u=me" },
    { name: "Scouts", img: "https://i.pravatar.cc/150?u=scout" },
    { name: "Clubes", img: "https://i.pravatar.cc/150?u=club" },
    { name: "Torneos", img: "https://i.pravatar.cc/150?u=torneo" },
  ];
  storiesContainer.innerHTML = "";
  entries.forEach((story) => {
    const html = `
      <div class="story">
        <div class="story-ring"><img src="${story.img}" alt="${story.name}"></div>
        <span>${story.name}</span>
      </div>
    `;
    storiesContainer.insertAdjacentHTML("beforeend", html);
  });
}

function renderSpotlight() {
  if (!spotlightContainer) return;
  if (!spotlightCache.length) {
    spotlightContainer.innerHTML = "";
    return;
  }
  spotlightContainer.innerHTML = spotlightCache
    .map((p) => {
      const avatar = p.avatarUrl || `https://i.pravatar.cc/100?u=${p.id}`;
      return `
        <button class="spotlight-card" data-user-id="${p.id}">
          <img src="${avatar}" alt="${p.name}">
          <div>
            <h4>${p.name}</h4>
            <p>${p.position || "Jugador"} - Score ${p.scoutScore}</p>
            ${profileBadge(p)}
          </div>
        </button>
      `;
    })
    .join("");
  spotlightContainer.querySelectorAll(".spotlight-card").forEach((card) => {
    card.addEventListener("click", () => openPlayerModal(Number(card.dataset.userId)));
  });
}

function renderFeed() {
  feedContainer.innerHTML = "";
  if (!feedCache.length) {
    feedContainer.innerHTML = '<p class="empty-state">No hay publicaciones aun. Sube la primera.</p>';
    return;
  }

  feedCache.forEach((post) => {
    const avatar = post.user.avatarUrl || `https://i.pravatar.cc/150?u=${post.user.id}`;
    const media =
      post.mediaType === "video"
        ? `<video src="${post.mediaUrl}" controls preload="metadata"></video>`
        : `<img src="${post.mediaUrl}" alt="Publicacion">`;

    const html = `
      <article class="post-card">
        <div class="post-header">
          <div class="user-info">
            <img src="${avatar}" alt="${post.user.username}" class="user-avatar">
            <div>
              <span class="username">@${post.user.username}</span>
              <span class="post-meta">| ${post.user.position || "Jugador"} | Score ${post.user.scoutScore}</span>
            </div>
          </div>
          <div class="post-top-badges">
            ${post.user.isAvailable ? '<span class="status-pill free tiny">Libre</span>' : ""}
            ${post.isHighlight ? '<span class="status-pill highlight tiny">Highlight</span>' : ""}
          </div>
        </div>
        <div class="post-content">${media}</div>
        <div class="post-caption">
          <strong>${post.user.name}</strong> ${post.caption || ""}
        </div>
      </article>
    `;
    feedContainer.insertAdjacentHTML("beforeend", html);
  });
}

function renderShowcase() {
  showcaseGrid.innerHTML = "";
  if (!usersCache.length) {
    showcaseGrid.innerHTML = '<p class="empty-state">No encontramos jugadores con ese filtro.</p>';
    return;
  }

  usersCache.forEach((user) => {
    const avatar = user.avatarUrl || `https://i.pravatar.cc/150?u=${user.id}`;
    const html = `
      <button class="grid-item user-card-btn" data-user-id="${user.id}">
        <img src="${avatar}" alt="${user.name}">
        <div class="grid-overlay">
          <h4>${user.name}</h4>
          <span>${user.position || "Sin posicion"} | ${user.team || "Libre"}</span>
          <span class="grid-meta">Score ${user.scoutScore} | Perfil ${user.profileCompletion}% | ${user.totalPosts} posts</span>
          ${profileBadge(user)}
        </div>
      </button>
    `;
    showcaseGrid.insertAdjacentHTML("beforeend", html);
  });

  document.querySelectorAll(".user-card-btn").forEach((btn) => {
    btn.addEventListener("click", () => openPlayerModal(Number(btn.dataset.userId)));
  });
}

function metricBar(label, value) {
  return `
    <div class="metric-row">
      <span>${label}</span>
      <div class="metric-track"><div class="metric-fill" style="width:${Math.max(0, Math.min(100, value))}%"></div></div>
      <strong>${value}</strong>
    </div>
  `;
}

function renderProfile() {
  if (!currentUser) {
    profileSection.innerHTML = `
      <div class="profile-header">
        <h2>Activa tu perfil de jugador</h2>
        <p class="profile-bio">Crea tu vitrina para reclutadores, clubes y scouts.</p>
        <button class="primary-btn" id="go-auth-btn">Entrar / Registrarme</button>
      </div>
    `;
    document.getElementById("go-auth-btn").addEventListener("click", openAuthModal);
    return;
  }

  const avatar = currentUser.avatarUrl || `https://i.pravatar.cc/150?u=${currentUser.id}`;
  const contactValue =
    currentUser.preferredContact === "phone"
      ? currentUser.phone
      : currentUser.preferredContact === "instagram"
      ? currentUser.instagram
      : currentUser.whatsapp;

  profileSection.innerHTML = `
    <div class="profile-header">
      <img src="${avatar}" alt="${currentUser.name}" class="profile-avatar-large">
      <h2>${currentUser.name}</h2>
      <p style="color: var(--text-secondary); margin-top: 4px;">@${currentUser.username}</p>
      <div class="profile-tags">
        <span class="tag">${currentUser.position || "Posicion pendiente"}</span>
        <span class="tag">${currentUser.team || "Equipo pendiente"}</span>
        ${profileBadge(currentUser)}
      </div>
      <div class="recruiter-summary">
        <div><h5>Scout Score</h5><strong>${currentUser.scoutScore}</strong></div>
        <div><h5>Perfil completo</h5><strong>${currentUser.profileCompletion}%</strong></div>
        <div><h5>Publicaciones</h5><strong>${currentUser.totalPosts || 0}</strong></div>
      </div>
      <button class="primary-btn" id="open-edit-profile">Cargar datos del jugador</button>
      <button class="secondary-btn" id="open-avatar-upload">Subir foto de perfil</button>
      <div class="physical-card">
        <div class="p-stat"><h5>ALTURA</h5><span>${currentUser.height || "-"}</span></div>
        <div class="p-stat"><h5>PESO</h5><span>${currentUser.weight || "-"}</span></div>
        <div class="p-stat"><h5>EDAD</h5><span>${currentUser.age || "-"}</span></div>
        <div class="p-stat"><h5>PIE</h5><span>${currentUser.foot || "-"}</span></div>
        <div class="p-stat"><h5>PARTIDOS</h5><span>${currentUser.matchesPlayed || 0}</span></div>
        <div class="p-stat"><h5>GOLES/ASIS</h5><span>${currentUser.goals || 0}/${currentUser.assists || 0}</span></div>
      </div>
      <p class="profile-bio">${currentUser.bio || "Describe tu estilo, virtudes y experiencia."}</p>
      <p class="profile-contact">Contacto principal: ${contactValue || "No definido"} | ${currentUser.city || "-"}, ${currentUser.country || "-"}</p>
      <div class="metrics-card">
        ${metricBar("Velocidad", currentUser.speed || 50)}
        ${metricBar("Tecnica", currentUser.technique || 50)}
        ${metricBar("Tactica", currentUser.tactical || 50)}
        ${metricBar("Fisico", currentUser.physical || 50)}
        ${metricBar("Mentalidad", currentUser.mentality || 50)}
      </div>
    </div>
  `;

  document.getElementById("open-edit-profile").addEventListener("click", () => openProfileEditModal(currentUser));
  document.getElementById("open-avatar-upload").addEventListener("click", openAvatarUploadModal);
}

function updateThumb() {
  const img = document.querySelector(".profile-thumb img");
  if (!img) return;
  img.src = currentUser?.avatarUrl || "https://i.pravatar.cc/150?u=me";
}

function setCurrentUser(user) {
  currentUser = user;
  localStorage.setItem("clubyaUser", JSON.stringify(user));
  updateThumb();
  updateTopAuthButton();
}

function restoreSession() {
  const raw = localStorage.getItem("clubyaUser");
  if (!raw) return;
  try {
    currentUser = JSON.parse(raw);
    updateTopAuthButton();
  } catch (_error) {
    localStorage.removeItem("clubyaUser");
    currentUser = null;
    updateTopAuthButton();
  }
}

function clearSession() {
  currentUser = null;
  localStorage.removeItem("clubyaUser");
  updateThumb();
  updateTopAuthButton();
}

function updateTopAuthButton() {
  if (!topAuthBtn) return;
  topAuthBtn.textContent = currentUser ? "Salir" : "Entrar";
}

function setupTopAuthButton() {
  if (!topAuthBtn) return;
  updateTopAuthButton();
  topAuthBtn.addEventListener("click", async () => {
    if (!currentUser) {
      openAuthModal();
      return;
    }
    clearSession();
    renderProfile();
    await Promise.all([loadFeed(), loadSpotlight(), runDiscoveryMode(), loadInbox()]);
    switchSection("home-feed");
    showToast("Sesion cerrada");
  });
}

function closeModal(modal) {
  modal.classList.add("hidden");
  modal.innerHTML = "";
}

function openAuthModal() {
  authModal.innerHTML = `
    <div class="modal-card">
      <div class="modal-header">
        <h3>Entrar a ClubYa</h3>
        <button class="icon-btn" id="close-auth">X</button>
      </div>
      <div class="tabs-row">
        <button class="tab-btn active" data-tab="login">Login</button>
        <button class="tab-btn" data-tab="register">Registro</button>
      </div>
      <form id="login-form" class="form-grid">
        <input required name="email" type="email" placeholder="Email">
        <input required name="password" type="password" placeholder="Password">
        <button class="primary-btn" type="submit">Iniciar sesion</button>
      </form>
      <form id="register-form" class="form-grid hidden">
        <input required name="name" placeholder="Nombre completo">
        <input required name="username" placeholder="Username unico">
        <input required name="email" type="email" placeholder="Email">
        <input required name="password" type="password" placeholder="Password">
        <select name="role">
          <option value="player">Jugador</option>
          <option value="recruiter">Reclutador / Scout</option>
        </select>
        <button class="primary-btn" type="submit">Crear cuenta</button>
      </form>
    </div>
  `;
  authModal.classList.remove("hidden");

  const loginForm = document.getElementById("login-form");
  const registerForm = document.getElementById("register-form");
  const tabs = authModal.querySelectorAll(".tab-btn");

  document.getElementById("close-auth").addEventListener("click", () => closeModal(authModal));
  tabs.forEach((btn) => {
    btn.addEventListener("click", () => {
      tabs.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const isLogin = btn.dataset.tab === "login";
      loginForm.classList.toggle("hidden", !isLogin);
      registerForm.classList.toggle("hidden", isLogin);
    });
  });

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const payload = Object.fromEntries(new FormData(loginForm).entries());
      const data = await api("/auth/login", { method: "POST", body: JSON.stringify(payload) });
      setCurrentUser(data.user);
      closeModal(authModal);
      await refreshAll();
      switchSection("profile-section");
      showToast("Sesion iniciada");
    } catch (error) {
      showToast(error.message, true);
    }
  });

  registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const payload = Object.fromEntries(new FormData(registerForm).entries());
      const data = await api("/auth/register", { method: "POST", body: JSON.stringify(payload) });
      setCurrentUser(data.user);
      closeModal(authModal);
      await refreshAll();
      switchSection("profile-section");
      openProfileEditModal(data.user);
      showToast("Cuenta creada");
    } catch (error) {
      showToast(error.message, true);
    }
  });
}

function openProfileEditModal(user) {
  playerModal.innerHTML = `
    <div class="modal-card">
      <div class="modal-header">
        <h3>Perfil para scouts</h3>
        <button class="icon-btn" id="close-player">X</button>
      </div>
      <form id="profile-form" class="form-grid">
        <input name="name" placeholder="Nombre" value="${user.name || ""}">
        <input name="position" placeholder="Posicion" value="${user.position || ""}">
        <input name="team" placeholder="Equipo actual o Libre" value="${user.team || ""}">
        <label class="form-label">Jugador libre <input name="isAvailable" type="checkbox" ${
          user.isAvailable ? "checked" : ""
        }></label>
        <input name="height" placeholder="Altura" value="${user.height || ""}">
        <input name="weight" placeholder="Peso" value="${user.weight || ""}">
        <input name="foot" placeholder="Pie habil" value="${user.foot || ""}">
        <input name="age" type="number" min="10" max="45" placeholder="Edad" value="${user.age || ""}">
        <input name="city" placeholder="Ciudad" value="${user.city || ""}">
        <input name="country" placeholder="Pais" value="${user.country || ""}">
        <input name="phone" placeholder="Telefono" value="${user.phone || ""}">
        <input name="whatsapp" placeholder="Whatsapp" value="${user.whatsapp || ""}">
        <input name="instagram" placeholder="Instagram" value="${user.instagram || ""}">
        <select name="preferredContact">
          <option value="whatsapp" ${user.preferredContact === "whatsapp" ? "selected" : ""}>Whatsapp</option>
          <option value="phone" ${user.preferredContact === "phone" ? "selected" : ""}>Telefono</option>
          <option value="instagram" ${user.preferredContact === "instagram" ? "selected" : ""}>Instagram</option>
        </select>
        <input name="matchesPlayed" type="number" min="0" placeholder="Partidos jugados" value="${user.matchesPlayed || 0}">
        <input name="goals" type="number" min="0" placeholder="Goles" value="${user.goals || 0}">
        <input name="assists" type="number" min="0" placeholder="Asistencias" value="${user.assists || 0}">
        <input name="minutes" type="number" min="0" placeholder="Minutos jugados" value="${user.minutes || 0}">
        <input name="expectedSalary" placeholder="Pretension salarial (opcional)" value="${user.expectedSalary || ""}">
        <input name="videoIntroUrl" placeholder="URL de video presentacion (opcional)" value="${user.videoIntroUrl || ""}">
        <label class="form-label">Velocidad <input name="speed" type="range" min="30" max="99" value="${user.speed || 50}"></label>
        <label class="form-label">Tecnica <input name="technique" type="range" min="30" max="99" value="${user.technique || 50}"></label>
        <label class="form-label">Tactica <input name="tactical" type="range" min="30" max="99" value="${user.tactical || 50}"></label>
        <label class="form-label">Fisico <input name="physical" type="range" min="30" max="99" value="${user.physical || 50}"></label>
        <label class="form-label">Mentalidad <input name="mentality" type="range" min="30" max="99" value="${user.mentality || 50}"></label>
        <textarea name="bio" rows="4" placeholder="Describe fortalezas y estilo de juego">${user.bio || ""}</textarea>
        <button class="primary-btn" type="submit">Guardar perfil</button>
      </form>
    </div>
  `;
  playerModal.classList.remove("hidden");
  document.getElementById("close-player").addEventListener("click", () => closeModal(playerModal));

  document.getElementById("profile-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const raw = Object.fromEntries(new FormData(e.target).entries());
    raw.isAvailable = e.target.querySelector('input[name="isAvailable"]').checked ? 1 : 0;
    try {
      const data = await api(`/users/${currentUser.id}`, {
        method: "PUT",
        body: JSON.stringify(raw),
      });
      setCurrentUser(data.user);
      closeModal(playerModal);
      await refreshAll();
      showToast("Perfil actualizado");
    } catch (error) {
      showToast(error.message, true);
    }
  });
}

function openAvatarUploadModal() {
  playerModal.innerHTML = `
    <div class="modal-card">
      <div class="modal-header">
        <h3>Subir foto de perfil</h3>
        <button class="icon-btn" id="close-player">X</button>
      </div>
      <form id="avatar-form" class="form-grid">
        <input type="file" name="avatar" accept="image/*" required>
        <button class="primary-btn" type="submit">Subir foto</button>
      </form>
    </div>
  `;
  playerModal.classList.remove("hidden");
  document.getElementById("close-player").addEventListener("click", () => closeModal(playerModal));
  document.getElementById("avatar-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const data = await api(`/users/${currentUser.id}/avatar`, {
        method: "POST",
        body: new FormData(e.target),
      });
      setCurrentUser(data.user);
      closeModal(playerModal);
      await refreshAll();
      showToast("Foto actualizada");
    } catch (error) {
      showToast(error.message, true);
    }
  });
}

function openPostModal() {
  postModal.innerHTML = `
    <div class="modal-card">
      <div class="modal-header">
        <h3>Nueva publicacion</h3>
        <button class="icon-btn" id="close-post">X</button>
      </div>
      <form id="post-form" class="form-grid">
        <input type="file" name="media" accept="image/*,video/*" required>
        <textarea name="caption" rows="3" placeholder="Cuenta que muestra este clip"></textarea>
        <label class="form-label">Marcar como highlight principal <input name="isHighlight" type="checkbox"></label>
        <button class="primary-btn" type="submit">Publicar</button>
      </form>
    </div>
  `;
  postModal.classList.remove("hidden");
  document.getElementById("close-post").addEventListener("click", () => closeModal(postModal));
  document.getElementById("post-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    const payload = new FormData(form);
    payload.append("userId", String(currentUser.id));
    payload.set("isHighlight", form.querySelector('input[name="isHighlight"]').checked ? "1" : "0");
    try {
      await api("/posts", { method: "POST", body: payload });
      closeModal(postModal);
      await Promise.all([loadFeed(), loadSpotlight(), loadUsers(currentFilters)]);
      showToast("Publicacion creada");
      switchSection("home-feed");
    } catch (error) {
      showToast(error.message, true);
    }
  });
}

function playerMetricsHtml(player) {
  return `
    <div class="metrics-card">
      ${metricBar("Velocidad", player.speed || 50)}
      ${metricBar("Tecnica", player.technique || 50)}
      ${metricBar("Tactica", player.tactical || 50)}
      ${metricBar("Fisico", player.physical || 50)}
      ${metricBar("Mentalidad", player.mentality || 50)}
    </div>
  `;
}

async function openPlayerModal(userId) {
  try {
    const data = await api(`/users/${userId}`);
    const player = data.user;
    const posts = data.posts || [];
    const highlights = posts.filter((p) => p.isHighlight);
    const avatar = player.avatarUrl || `https://i.pravatar.cc/150?u=${player.id}`;
    const canContact = currentUser && currentUser.id !== player.id;

    playerModal.innerHTML = `
      <div class="modal-card">
        <div class="modal-header">
          <h3>Vitrina del jugador</h3>
          <button class="icon-btn" id="close-player">X</button>
        </div>
        <div class="player-view">
          <img src="${avatar}" alt="${player.name}" class="profile-avatar-large">
          <h3>${player.name}</h3>
          <p>@${player.username}</p>
          <p>${player.position || "Sin posicion"} | ${player.team || "Libre"} | ${player.age || "-"} anos</p>
          <div class="profile-tags">
            ${profileBadge(player)}
            <span class="tag">Score ${player.scoutScore}</span>
            <span class="tag">Perfil ${player.profileCompletion}%</span>
          </div>
          <p class="profile-bio">${player.bio || "Sin descripcion."}</p>
          <p class="profile-contact">
            Contacto: ${player.phone || player.whatsapp || player.instagram || "No definido"}
            | ${player.city || "-"}, ${player.country || "-"}
          </p>
          <div class="recruiter-summary">
            <div><h5>Partidos</h5><strong>${player.matchesPlayed || 0}</strong></div>
            <div><h5>Goles</h5><strong>${player.goals || 0}</strong></div>
            <div><h5>Asistencias</h5><strong>${player.assists || 0}</strong></div>
          </div>
          ${playerMetricsHtml(player)}
          ${
            player.videoIntroUrl
              ? `<a class="secondary-btn profile-link-btn" href="${player.videoIntroUrl}" target="_blank" rel="noopener noreferrer">Ver video presentacion</a>`
              : ""
          }
          ${
            canContact
              ? `
              <form id="contact-form" class="form-grid" data-target="${player.id}">
                <textarea name="message" rows="3" placeholder="Mensaje para este jugador" required></textarea>
                <button class="primary-btn" type="submit">Contactar</button>
              </form>
            `
              : ""
          }
          <h4 style="text-align:left;margin:10px 0 6px;">Highlights</h4>
          <div class="player-posts">
            ${
              highlights.length
                ? highlights
                    .map((p) =>
                      p.mediaType === "video"
                        ? `<video src="${p.mediaUrl}" controls preload="metadata"></video>`
                        : `<img src="${p.mediaUrl}" alt="highlight">`
                    )
                    .join("")
                : '<p class="empty-state">Sin highlights marcados.</p>'
            }
          </div>
          <h4 style="text-align:left;margin:12px 0 6px;">Publicaciones</h4>
          <div class="player-posts">
            ${posts
              .map((p) =>
                p.mediaType === "video"
                  ? `<video src="${p.mediaUrl}" controls preload="metadata"></video>`
                  : `<img src="${p.mediaUrl}" alt="post">`
              )
              .join("")}
          </div>
        </div>
      </div>
    `;
    playerModal.classList.remove("hidden");

    document.getElementById("close-player").addEventListener("click", () => closeModal(playerModal));
    if (canContact) {
      document.getElementById("contact-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const msg = new FormData(e.target).get("message");
        try {
          await api("/contact", {
            method: "POST",
            body: JSON.stringify({
              fromUserId: currentUser.id,
              toUserId: player.id,
              message: msg,
            }),
          });
          closeModal(playerModal);
          showToast("Mensaje enviado");
        } catch (error) {
          showToast(error.message, true);
        }
      });
    }
  } catch (error) {
    showToast(error.message, true);
  }
}

async function loadFeed() {
  const data = await api("/feed");
  feedCache = data.feed || [];
  renderFeed();
}

function buildUserQuery(filters = {}) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.position) params.set("position", filters.position);
  if (filters.available) params.set("available", "1");
  if (filters.minAge) params.set("minAge", String(filters.minAge));
  if (filters.maxAge) params.set("maxAge", String(filters.maxAge));
  if (filters.foot) params.set("foot", filters.foot);
  if (filters.sort) params.set("sort", filters.sort);
  return params.toString();
}

async function loadUsers(filters = {}) {
  currentFilters = { ...filters };
  const query = buildUserQuery(filters);
  const data = await api(`/users${query ? `?${query}` : ""}`);
  usersCache = data.users || [];
  renderShowcase();
}

async function loadSpotlight() {
  const data = await api("/spotlight");
  spotlightCache = data.players || [];
  renderSpotlight();
}

async function loadInbox() {
  if (!currentUser) {
    inboxContainer.innerHTML = '<p class="empty-state">Inicia sesion para ver tus mensajes.</p>';
    return;
  }
  const data = await api(`/contact/${currentUser.id}`);
  const messages = data.messages || [];
  if (!messages.length) {
    inboxContainer.innerHTML = '<p class="empty-state">No tienes mensajes aun.</p>';
    return;
  }
  inboxContainer.innerHTML = messages
    .map((m) => {
      const avatar = m.from.avatarUrl || `https://i.pravatar.cc/100?u=${m.from.id}`;
      return `
        <article class="message-card">
          <img src="${avatar}" alt="${m.from.username}">
          <div>
            <h4>${m.from.name} <span>@${m.from.username}</span></h4>
            <p>${m.message}</p>
          </div>
        </article>
      `;
    })
    .join("");
}

function setupNavigation() {
  navItems.forEach((item) => {
    item.addEventListener("click", (e) => {
      e.preventDefault();
      if (item.classList.contains("add-post-btn")) {
        if (!currentUser) return openAuthModal();
        return openPostModal();
      }
      const targetId = item.getAttribute("data-target");
      if (!targetId) return;
      navItems.forEach((nav) => nav.classList.remove("active"));
      item.classList.add("active");
      switchSection(targetId);
      if (targetId === "inbox-section") loadInbox();
    });
  });
}

function getFiltersFromUI() {
  return {
    q: discoverySearchInput?.value?.trim() || "",
    available: availableFilter?.checked || false,
    minAge: Number(minAgeFilter?.value || 0) || undefined,
    maxAge: Number(maxAgeFilter?.value || 0) || undefined,
    foot: footFilter?.value || "",
  };
}

async function runDiscoveryMode() {
  const filters = getFiltersFromUI();
  if (activeDiscoveryMode === "destacados") {
    await loadUsers({ ...filters, sort: "scout", available: true });
    return;
  }
  if (activeDiscoveryMode === "recientes") {
    await loadUsers(filters);
    return;
  }
  await loadUsers({ ...filters, position: activeDiscoveryMode });
}

function setupDiscovery() {
  if (discoverySearchInput) {
    discoverySearchInput.addEventListener("input", async () => {
      await runDiscoveryMode();
    });
  }
  if (applyFiltersBtn) {
    applyFiltersBtn.addEventListener("click", async () => {
      await runDiscoveryMode();
    });
  }
  discoveryChips.forEach((chip) => {
    chip.addEventListener("click", async () => {
      discoveryChips.forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      const txt = chip.textContent.trim().toLowerCase();
      if (txt === "destacados" || txt === "recientes") {
        activeDiscoveryMode = txt;
      } else {
        activeDiscoveryMode = txt;
      }
      await runDiscoveryMode();
    });
  });
}

async function refreshAll() {
  renderProfile();
  await Promise.all([loadFeed(), loadSpotlight(), runDiscoveryMode(), loadInbox()]);
  updateThumb();
}

document.addEventListener("DOMContentLoaded", async () => {
  setupNavigation();
  setupDiscovery();
  setupTopAuthButton();
  renderStories();
  restoreSession();
  renderProfile();
  try {
    await refreshAll();
  } catch (_error) {
    showToast("No conecta con backend. Ejecuta npm install y npm start", true);
  }
});
