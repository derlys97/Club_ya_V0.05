require("dotenv").config();

const path = require("path");
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const bcrypt = require("bcryptjs");
const cloudinary = require("cloudinary").v2;
const { supabase, initDb } = require("./database");

const app = express();
const PORT = process.env.PORT || 4000;
const webRoot = path.join(__dirname, "..");

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const fileFilter = (_req, file, cb) => {
  const ok = ["image/", "video/"].some((prefix) =>
    file.mimetype.startsWith(prefix)
  );
  cb(ok ? null : new Error("Solo se permiten imagenes o videos"), ok);
};

const upload = multer({ storage: multer.memoryStorage(), fileFilter });

app.use(cors());
app.use(express.json());
app.use(express.static(webRoot));

function isCloudinaryReady() {
  return (
    Boolean(process.env.CLOUDINARY_CLOUD_NAME) &&
    Boolean(process.env.CLOUDINARY_API_KEY) &&
    Boolean(process.env.CLOUDINARY_API_SECRET)
  );
}

function uploadToCloudinary(fileBuffer, options = {}) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (error, result) => {
      if (error) return reject(error);
      resolve(result);
    });
    stream.end(fileBuffer);
  });
}

function sanitizeUser(row) {
  if (!row) return null;
  const metrics = [
    Number(row.speed) || 0,
    Number(row.technique) || 0,
    Number(row.tactical) || 0,
    Number(row.physical) || 0,
    Number(row.mentality) || 0,
  ];
  const scoutScore = Math.round(
    metrics.reduce((sum, value) => sum + value, 0) / metrics.length
  );
  const completionFields = [
    row.position,
    row.team,
    row.height,
    row.weight,
    row.foot,
    row.bio,
    row.phone || row.whatsapp || row.instagram,
    row.city,
    row.country,
  ];
  const completion = Math.round(
    (completionFields.filter(Boolean).length / completionFields.length) * 100
  );

  return {
    id: row.id,
    username: row.username,
    email: row.email,
    name: row.name,
    position: row.position,
    team: row.team,
    height: row.height,
    weight: row.weight,
    foot: row.foot,
    age: row.age,
    bio: row.bio,
    phone: row.phone,
    whatsapp: row.whatsapp,
    instagram: row.instagram,
    city: row.city || "",
    country: row.country || "",
    role: row.role || "player",
    isAvailable: Boolean(row.is_available),
    preferredContact: row.preferred_contact || "whatsapp",
    speed: Number(row.speed) || 50,
    technique: Number(row.technique) || 50,
    tactical: Number(row.tactical) || 50,
    physical: Number(row.physical) || 50,
    mentality: Number(row.mentality) || 50,
    matchesPlayed: Number(row.matches_played) || 0,
    goals: Number(row.goals) || 0,
    assists: Number(row.assists) || 0,
    minutes: Number(row.minutes) || 0,
    expectedSalary: row.expected_salary || "",
    videoIntroUrl: row.video_intro_url || "",
    avatarUrl: row.avatar_url || "",
    scoutScore,
    profileCompletion: completion,
    totalPosts: Number(row.total_posts) || 0,
    createdAt: row.created_at,
  };
}

function normalizeRating(value, fallback = 50) {
  const number = Number(value);
  if (Number.isNaN(number)) return fallback;
  return Math.min(99, Math.max(30, Math.round(number)));
}

function computeScoutScore(row) {
  return Math.round(
    ((Number(row.speed) || 0) +
      (Number(row.technique) || 0) +
      (Number(row.tactical) || 0) +
      (Number(row.physical) || 0) +
      (Number(row.mentality) || 0)) /
      5
  );
}

async function getUserWithTotalsById(id) {
  const { data: user, error: userError } = await supabase
    .from("users")
    .select("*")
    .eq("id", id)
    .single();
  if (userError) throw userError;

  const { count, error: countError } = await supabase
    .from("posts")
    .select("id", { count: "exact", head: true })
    .eq("user_id", id);
  if (countError) throw countError;

  return { ...user, total_posts: count || 0 };
}

async function getPostCountsByUserIds(userIds) {
  if (!userIds.length) return {};
  const counts = {};

  const { data: posts, error } = await supabase
    .from("posts")
    .select("user_id")
    .in("user_id", userIds);
  if (error) throw error;

  posts.forEach((p) => {
    counts[p.user_id] = (counts[p.user_id] || 0) + 1;
  });
  return counts;
}

app.post("/api/auth/register", async (req, res) => {
  try {
    const { username, email, password, name, role = "player" } = req.body;
    if (!username || !email || !password || !name) {
      return res
        .status(400)
        .json({ error: "Completa username, email, password y nombre" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedUsername = username.trim().toLowerCase();

    const { data: exists, error: existsError } = await supabase
      .from("users")
      .select("id")
      .or(`email.eq.${normalizedEmail},username.eq.${normalizedUsername}`)
      .limit(1)
      .maybeSingle();
    if (existsError) throw existsError;
    if (exists) {
      return res.status(409).json({ error: "Usuario o email ya existe" });
    }

    const hash = await bcrypt.hash(password, 10);
    const { data: created, error: createError } = await supabase
      .from("users")
      .insert({
        username: normalizedUsername,
        email: normalizedEmail,
        password_hash: hash,
        name: name.trim(),
        role: role === "recruiter" ? "recruiter" : "player",
      })
      .select("id")
      .single();
    if (createError) throw createError;

    const user = await getUserWithTotalsById(created.id);
    res.status(201).json({ user: sanitizeUser(user) });
  } catch (error) {
    console.error("register error", error);
    res.status(500).json({ error: "No se pudo registrar usuario" });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: "Completa email y password" });
    }

    const { data: user, error: userError } = await supabase
      .from("users")
      .select("*")
      .eq("email", email.trim().toLowerCase())
      .maybeSingle();
    if (userError) throw userError;
    if (!user) return res.status(401).json({ error: "Credenciales invalidas" });

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) return res.status(401).json({ error: "Credenciales invalidas" });

    const completeUser = await getUserWithTotalsById(user.id);
    res.json({ user: sanitizeUser(completeUser) });
  } catch (error) {
    console.error("login error", error);
    res.status(500).json({ error: "No se pudo iniciar sesion" });
  }
});

app.get("/api/feed", async (_req, res) => {
  try {
    const { data: posts, error: postsError } = await supabase
      .from("posts")
      .select("id, user_id, caption, media_url, media_type, is_highlight, created_at")
      .order("created_at", { ascending: false });
    if (postsError) throw postsError;

    const userIds = [...new Set((posts || []).map((p) => p.user_id))];
    let userMap = {};
    if (userIds.length) {
      const { data: users, error: usersError } = await supabase
        .from("users")
        .select(
          "id, username, name, position, team, age, avatar_url, is_available, speed, technique, tactical, physical, mentality"
        )
        .in("id", userIds);
      if (usersError) throw usersError;
      userMap = Object.fromEntries((users || []).map((u) => [u.id, u]));
    }

    const feed = (posts || [])
      .map((row) => {
        const user = userMap[row.user_id];
        if (!user) return null;
        return {
          id: row.id,
          caption: row.caption,
          mediaUrl: row.media_url,
          mediaType: row.media_type,
          isHighlight: Boolean(row.is_highlight),
          createdAt: row.created_at,
          user: {
            id: user.id,
            username: user.username,
            name: user.name,
            position: user.position,
            team: user.team,
            age: user.age,
            avatarUrl: user.avatar_url || "",
            isAvailable: Boolean(user.is_available),
            scoutScore: computeScoutScore(user),
          },
        };
      })
      .filter(Boolean);

    res.json({ feed });
  } catch (error) {
    console.error("feed error", error);
    res.status(500).json({ error: "No se pudo cargar el feed" });
  }
});

app.get("/api/users", async (req, res) => {
  try {
    const q = (req.query.q || "").toString().trim().toLowerCase();
    const position = (req.query.position || "").toString().trim().toLowerCase();
    const onlyAvailable = String(req.query.available || "") === "1";
    const minAge = Number(req.query.minAge || 0);
    const maxAge = Number(req.query.maxAge || 0);
    const foot = (req.query.foot || "").toString().trim().toLowerCase();
    const sort = (req.query.sort || "").toString().trim().toLowerCase();

    let query = supabase.from("users").select("*").limit(200);

    if (onlyAvailable) query = query.eq("is_available", 1);
    if (minAge > 0) query = query.gte("age", minAge);
    if (maxAge > 0) query = query.lte("age", maxAge);

    const { data: rows, error } = await query;
    if (error) throw error;

    let users = (rows || []).filter((u) => {
      const qOk =
        !q ||
        (u.name || "").toLowerCase().includes(q) ||
        (u.username || "").toLowerCase().includes(q) ||
        (u.team || "").toLowerCase().includes(q);
      const posOk = !position || (u.position || "").toLowerCase().includes(position);
      const footOk = !foot || (u.foot || "").toLowerCase().includes(foot);
      return qOk && posOk && footOk;
    });

    const counts = await getPostCountsByUserIds(users.map((u) => u.id));
    users = users.map((u) => ({ ...u, total_posts: counts[u.id] || 0 }));

    users.sort((a, b) => {
      if (sort === "scout") {
        const scoreDiff = computeScoutScore(b) - computeScoutScore(a);
        if (scoreDiff !== 0) return scoreDiff;
      }
      return String(b.created_at).localeCompare(String(a.created_at));
    });

    res.json({ users: users.slice(0, 80).map(sanitizeUser) });
  } catch (error) {
    console.error("users error", error);
    res.status(500).json({ error: "No se pudo cargar la vitrina" });
  }
});

app.get("/api/spotlight", async (_req, res) => {
  try {
    const { data: players, error } = await supabase
      .from("users")
      .select("*")
      .eq("role", "player")
      .limit(120);
    if (error) throw error;

    const counts = await getPostCountsByUserIds((players || []).map((p) => p.id));

    const ranked = (players || [])
      .map((p) => {
        const totalPosts = counts[p.id] || 0;
        const spotlightScore =
          (Number(p.is_available) ? 20 : 0) +
          computeScoutScore(p) +
          (totalPosts >= 3 ? 10 : 0);
        return { ...p, total_posts: totalPosts, spotlightScore };
      })
      .sort((a, b) => {
        if (b.spotlightScore !== a.spotlightScore) return b.spotlightScore - a.spotlightScore;
        return String(b.created_at).localeCompare(String(a.created_at));
      })
      .slice(0, 6);

    res.json({ players: ranked.map(sanitizeUser) });
  } catch (error) {
    console.error("spotlight error", error);
    res.status(500).json({ error: "No se pudo cargar destacados" });
  }
});

app.get("/api/users/:id", async (req, res) => {
  try {
    const user = await getUserWithTotalsById(Number(req.params.id));
    if (!user) return res.status(404).json({ error: "Perfil no encontrado" });

    const { data: posts, error: postsError } = await supabase
      .from("posts")
      .select("id, caption, media_url, media_type, is_highlight, created_at")
      .eq("user_id", Number(req.params.id))
      .order("created_at", { ascending: false });
    if (postsError) throw postsError;

    res.json({
      user: sanitizeUser(user),
      posts: (posts || []).map((p) => ({
        id: p.id,
        caption: p.caption,
        mediaUrl: p.media_url,
        mediaType: p.media_type,
        isHighlight: Boolean(p.is_highlight),
        createdAt: p.created_at,
      })),
    });
  } catch (error) {
    if (String(error.code || "") === "PGRST116") {
      return res.status(404).json({ error: "Perfil no encontrado" });
    }
    console.error("user detail error", error);
    res.status(500).json({ error: "No se pudo cargar el perfil" });
  }
});

app.put("/api/users/:id", async (req, res) => {
  try {
    const authUserId = Number(req.header("x-user-id"));
    const profileId = Number(req.params.id);
    if (!authUserId || authUserId !== profileId) {
      return res.status(403).json({ error: "No autorizado para editar este perfil" });
    }

    const {
      name = "",
      position = "",
      team = "",
      height = "",
      weight = "",
      foot = "",
      age = 0,
      bio = "",
      phone = "",
      whatsapp = "",
      instagram = "",
      city = "",
      country = "",
      isAvailable = 1,
      preferredContact = "whatsapp",
      speed = 50,
      technique = 50,
      tactical = 50,
      physical = 50,
      mentality = 50,
      matchesPlayed = 0,
      goals = 0,
      assists = 0,
      minutes = 0,
      expectedSalary = "",
      videoIntroUrl = "",
    } = req.body;

    const { error: updateError } = await supabase
      .from("users")
      .update({
        name,
        position,
        team,
        height,
        weight,
        foot,
        age: Number(age) || 0,
        bio,
        phone,
        whatsapp,
        instagram,
        city,
        country,
        is_available: Number(isAvailable) ? 1 : 0,
        preferred_contact: preferredContact,
        speed: normalizeRating(speed),
        technique: normalizeRating(technique),
        tactical: normalizeRating(tactical),
        physical: normalizeRating(physical),
        mentality: normalizeRating(mentality),
        matches_played: Number(matchesPlayed) || 0,
        goals: Number(goals) || 0,
        assists: Number(assists) || 0,
        minutes: Number(minutes) || 0,
        expected_salary: expectedSalary,
        video_intro_url: videoIntroUrl,
      })
      .eq("id", profileId);
    if (updateError) throw updateError;

    const updated = await getUserWithTotalsById(profileId);
    res.json({ user: sanitizeUser(updated) });
  } catch (error) {
    console.error("update user error", error);
    res.status(500).json({ error: "No se pudo actualizar el perfil" });
  }
});

app.post("/api/users/:id/avatar", upload.single("avatar"), async (req, res) => {
  try {
    const authUserId = Number(req.header("x-user-id"));
    const profileId = Number(req.params.id);
    if (!authUserId || authUserId !== profileId) {
      return res.status(403).json({ error: "No autorizado para editar este perfil" });
    }
    if (!req.file) {
      return res.status(400).json({ error: "Debes subir una imagen" });
    }
    if (!isCloudinaryReady()) {
      return res.status(500).json({ error: "Cloudinary no esta configurado" });
    }

    const uploaded = await uploadToCloudinary(req.file.buffer, {
      folder: "clubya/avatars",
      resource_type: "image",
      public_id: `user-${profileId}-${Date.now()}`,
    });

    const avatarUrl = uploaded.secure_url;
    const { error: updateError } = await supabase
      .from("users")
      .update({ avatar_url: avatarUrl })
      .eq("id", profileId);
    if (updateError) throw updateError;

    const user = await getUserWithTotalsById(profileId);
    res.json({ user: sanitizeUser(user) });
  } catch (error) {
    console.error("avatar error", error);
    res.status(500).json({ error: "No se pudo subir el avatar" });
  }
});

app.post("/api/posts", upload.single("media"), async (req, res) => {
  try {
    const userId = Number(req.body.userId);
    const authUserId = Number(req.header("x-user-id"));
    if (!userId || !authUserId || userId !== authUserId) {
      return res.status(403).json({ error: "No autorizado para crear publicaciones" });
    }
    if (!req.file) {
      return res.status(400).json({ error: "Debes subir imagen o video" });
    }
    if (!isCloudinaryReady()) {
      return res.status(500).json({ error: "Cloudinary no esta configurado" });
    }

    const caption = (req.body.caption || "").toString().trim();
    const isHighlight = Number(req.body.isHighlight) ? 1 : 0;
    const mediaType = req.file.mimetype.startsWith("video/") ? "video" : "image";

    const uploaded = await uploadToCloudinary(req.file.buffer, {
      folder: "clubya/posts",
      resource_type: "auto",
      public_id: `user-${userId}-${Date.now()}`,
    });
    const mediaUrl = uploaded.secure_url;

    const { data: created, error: createError } = await supabase
      .from("posts")
      .insert({
        user_id: userId,
        caption,
        media_url: mediaUrl,
        media_type: mediaType,
        is_highlight: isHighlight,
      })
      .select("*")
      .single();
    if (createError) throw createError;

    res.status(201).json({
      post: {
        id: created.id,
        caption: created.caption,
        mediaUrl: created.media_url,
        mediaType: created.media_type,
        isHighlight: Boolean(created.is_highlight),
        createdAt: created.created_at,
      },
    });
  } catch (error) {
    console.error("post create error", error);
    res.status(500).json({ error: "No se pudo crear la publicacion" });
  }
});

app.post("/api/contact", async (req, res) => {
  try {
    const { fromUserId, toUserId, message } = req.body;
    if (!fromUserId || !toUserId || !message) {
      return res
        .status(400)
        .json({ error: "Completa remitente, destinatario y mensaje" });
    }
    if (Number(fromUserId) === Number(toUserId)) {
      return res.status(400).json({ error: "No puedes contactarte a ti mismo" });
    }

    const { error } = await supabase.from("contacts").insert({
      from_user_id: Number(fromUserId),
      to_user_id: Number(toUserId),
      message: message.toString().trim(),
    });
    if (error) throw error;

    res.status(201).json({ ok: true });
  } catch (error) {
    console.error("contact create error", error);
    res.status(500).json({ error: "No se pudo enviar el mensaje" });
  }
});

app.get("/api/contact/:userId", async (req, res) => {
  try {
    const userId = Number(req.params.userId);
    const { data: contacts, error: contactsError } = await supabase
      .from("contacts")
      .select("id, from_user_id, message, created_at")
      .eq("to_user_id", userId)
      .order("created_at", { ascending: false });
    if (contactsError) throw contactsError;

    const fromIds = [...new Set((contacts || []).map((c) => c.from_user_id))];
    let fromMap = {};
    if (fromIds.length) {
      const { data: fromUsers, error: usersError } = await supabase
        .from("users")
        .select("id, name, username, avatar_url")
        .in("id", fromIds);
      if (usersError) throw usersError;
      fromMap = Object.fromEntries((fromUsers || []).map((u) => [u.id, u]));
    }

    res.json({
      messages: (contacts || [])
        .map((m) => {
          const from = fromMap[m.from_user_id];
          if (!from) return null;
          return {
            id: m.id,
            message: m.message,
            createdAt: m.created_at,
            from: {
              id: from.id,
              name: from.name,
              username: from.username,
              avatarUrl: from.avatar_url || "",
            },
          };
        })
        .filter(Boolean),
    });
  } catch (error) {
    console.error("contact list error", error);
    res.status(500).json({ error: "No se pudieron cargar mensajes" });
  }
});

app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api")) return next();
  res.sendFile(path.join(webRoot, "index.html"));
});

async function start() {
  try {
    await initDb();
    if (!isCloudinaryReady()) {
      console.warn(
        "Cloudinary no configurado: endpoints de subida (/api/posts y /api/users/:id/avatar) fallaran hasta configurar variables"
      );
    }
    app.listen(PORT, () => {
      console.log(`ClubYa API running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("No se pudo iniciar la base de datos", error);
    process.exit(1);
  }
}

start();
