/**
 * KScore - Cloudflare Pages Function: /api/teams
 * GET: Lista equipos y patrocinadores filtrados por colegio/club.
 * POST: Crea o actualiza un equipo y su patrocinador en D1.
 */

function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "*";
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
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

export async function onRequestOptions({ request }) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export async function onRequestGet({ request, env }) {
  if (!env?.DB) {
    return jsonResponse({ ok: false, error: "DB no configurada." }, 500, request);
  }
  const url = new URL(request.url);
  const school = (url.searchParams.get("school") || "Kaldeiro").trim();

  try {
    const { results } = await env.DB.prepare(
      `SELECT id, sport, name, category, school_name, sponsor_name, sponsor_logo_url
       FROM teams
       WHERE LOWER(school_name) = LOWER(?1)
       ORDER BY sport ASC, name ASC`
    )
      .bind(school)
      .all();

    return jsonResponse({ ok: true, teams: results || [] }, 200, request);
  } catch (err) {
    console.error("Error en GET /api/teams:", err);
    return jsonResponse({ ok: false, error: "Error al consultar equipos." }, 500, request);
  }
}

export async function onRequestPost({ request, env }) {
  if (!env?.DB) {
    return jsonResponse({ ok: false, error: "DB no configurada." }, 500, request);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "JSON inválido." }, 400, request);
  }

  const sport = body.sport === "basketball" ? "basketball" : "volleyball";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const category = typeof body.category === "string" ? body.category.trim() : "";
  const schoolName =
    typeof body.school_name === "string" && body.school_name.trim()
      ? body.school_name.trim()
      : "Kaldeiro";
  const sponsorName = typeof body.sponsor_name === "string" ? body.sponsor_name.trim() : "";
  const sponsorLogoUrl =
    typeof body.sponsor_logo_url === "string" ? body.sponsor_logo_url.trim() : "";

  if (!name) {
    return jsonResponse({ ok: false, error: "Nombre del equipo obligatorio." }, 400, request);
  }

  const id =
    typeof body.id === "string" && body.id.trim() ? body.id.trim() : crypto.randomUUID();

  try {
    await env.DB.prepare(
      `INSERT INTO teams (id, sport, name, category, school_name, sponsor_name, sponsor_logo_url)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
       ON CONFLICT(id) DO UPDATE SET
         sport = excluded.sport,
         name = excluded.name,
         category = excluded.category,
         school_name = excluded.school_name,
         sponsor_name = excluded.sponsor_name,
         sponsor_logo_url = excluded.sponsor_logo_url`
    )
      .bind(id, sport, name, category, schoolName, sponsorName, sponsorLogoUrl)
      .run();

    return jsonResponse({ ok: true, id }, 201, request);
  } catch (err) {
    console.error("Error en POST /api/teams:", err);
    return jsonResponse({ ok: false, error: "Error al guardar equipo en D1." }, 500, request);
  }
}
