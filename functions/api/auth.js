/**
 * KScore - Cloudflare Pages Function: /api/auth
 * Valida nombre, email, colegio/club, rol (player, parent, coach) y consentimiento RGPD obligatorio.
 */

const ALLOWED_ROLES = new Set(["player", "parent", "coach"]);

function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "*";
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-User-Email",
    "Vary": "Origin",
  };
}

function jsonResponse(data, status = 200, request = null) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...(request ? corsHeaders(request) : {}),
    },
  });
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

export async function onRequestOptions({ request }) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export async function onRequestPost({ request, env }) {
  if (!env?.DB) {
    return jsonResponse(
      { ok: false, error: "Base de datos D1 (binding DB) no configurada." },
      500,
      request
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "Cuerpo JSON inválido." }, 400, request);
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const schoolRaw = typeof body.school === "string" ? body.school : body.school_club;
  const school = typeof schoolRaw === "string" ? schoolRaw.trim() : "";
  const roleRaw = typeof body.role === "string" ? body.role.trim().toLowerCase() : "parent";
  const role = ALLOWED_ROLES.has(roleRaw) ? roleRaw : "parent";
  const consent = body.consent === true;

  if (!consent) {
    return jsonResponse(
      {
        ok: false,
        error: "Es obligatorio aceptar el consentimiento explícito RGPD (consent === true).",
      },
      400,
      request
    );
  }

  if (!email || !isValidEmail(email) || email.length > 254) {
    return jsonResponse({ ok: false, error: "Correo electrónico inválido." }, 400, request);
  }

  if (!name || name.length < 2 || name.length > 120) {
    return jsonResponse(
      { ok: false, error: "El nombre debe tener entre 2 y 120 caracteres." },
      400,
      request
    );
  }

  if (!school || school.length < 2 || school.length > 150) {
    return jsonResponse(
      { ok: false, error: "Indica el colegio o club deportivo." },
      400,
      request
    );
  }

  const now = new Date().toISOString();
  const newId = crypto.randomUUID();

  try {
    await env.DB.prepare(
      `INSERT INTO users (id, email, name, school_club, role, consent_given, consent_date, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, ?7)
       ON CONFLICT(email) DO UPDATE SET
         name = excluded.name,
         school_club = excluded.school_club,
         role = excluded.role,
         consent_given = 1,
         consent_date = excluded.consent_date`
    )
      .bind(newId, email, name, school, role, now, now)
      .run();

    const user = await env.DB.prepare(
      `SELECT id, email, name, school_club, role, consent_given, consent_date, created_at
       FROM users
       WHERE email = ?1`
    )
      .bind(email)
      .first();

    return jsonResponse({ ok: true, user }, 200, request);
  } catch (err) {
    console.error("Error en /api/auth:", err);
    return jsonResponse(
      { ok: false, error: "No se pudo registrar el usuario en D1." },
      500,
      request
    );
  }
}
