/**
 * KScore - Cloudflare Pages Function: /api/matches
 * POST: Guarda partidos completos de Voleibol o Baloncesto verificando consent_given = 1 en D1.
 * GET: Consulta el historial filtrado por school y/o sport.
 */

const ALLOWED_SPORTS = new Set(["volleyball", "basketball"]);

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

function toNonNegativeInt(value, fallback = 0) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.floor(num);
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

  const identifierRaw =
    body.created_by ||
    body.email ||
    body.user_email ||
    request.headers.get("X-User-Email") ||
    "";
  const identifier = typeof identifierRaw === "string" ? identifierRaw.trim().toLowerCase() : "";
  const userId = typeof body.user_id === "string" ? body.user_id.trim() : "";

  if (!identifier && !userId) {
    return jsonResponse(
      { ok: false, error: "Se requiere identificar al usuario para guardar el partido." },
      401,
      request
    );
  }

  try {
    const user = await env.DB.prepare(
      `SELECT id, email, school_club, consent_given
       FROM users
       WHERE email = ?1 OR id = ?2
       LIMIT 1`
    )
      .bind(identifier || "__none__", userId || identifier || "__none__")
      .first();

    if (!user || Number(user.consent_given) !== 1) {
      return jsonResponse(
        {
          ok: false,
          error: "Usuario no registrado o sin consentimiento RGPD activo (consent_given = 1).",
        },
        403,
        request
      );
    }

    const sportRaw = typeof body.sport === "string" ? body.sport.trim().toLowerCase() : "";
    if (!ALLOWED_SPORTS.has(sportRaw)) {
      return jsonResponse(
        { ok: false, error: "Deporte inválido. Debe ser 'volleyball' o 'basketball'." },
        400,
        request
      );
    }

    const category =
      typeof body.category === "string" ? body.category.trim().slice(0, 100) : "";
    const schoolClub =
      typeof body.school_club === "string" && body.school_club.trim()
        ? body.school_club.trim().slice(0, 150)
        : user.school_club;

    const teamLocalName =
      typeof body.team_local_name === "string" && body.team_local_name.trim()
        ? body.team_local_name.trim().slice(0, 100)
        : "Local";
    const teamVisitorName =
      typeof body.team_visitor_name === "string" && body.team_visitor_name.trim()
        ? body.team_visitor_name.trim().slice(0, 100)
        : "Visitante";

    const scoreLocal = toNonNegativeInt(body.score_local, 0);
    const scoreVisitor = toNonNegativeInt(body.score_visitor, 0);
    const durationSeconds = toNonNegativeInt(body.duration_seconds, 0);

    const matchDate =
      typeof body.match_date === "string" && !Number.isNaN(Date.parse(body.match_date))
        ? new Date(body.match_date).toISOString()
        : new Date().toISOString();

    let matchDataStr = "{}";
    if (body.match_data !== undefined && body.match_data !== null) {
      if (typeof body.match_data === "string") {
        JSON.parse(body.match_data);
        matchDataStr = body.match_data;
      } else {
        matchDataStr = JSON.stringify(body.match_data);
      }
    }

    const matchId =
      typeof body.id === "string" && /^[a-zA-Z0-9_-]{8,64}$/.test(body.id)
        ? body.id
        : crypto.randomUUID();

    await env.DB.prepare(
      `INSERT INTO matches (
         id, match_date, sport, category, school_club,
         team_local_name, team_visitor_name, score_local, score_visitor,
         duration_seconds, match_data, created_by
       )
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
       ON CONFLICT(id) DO UPDATE SET
         match_date = excluded.match_date,
         sport = excluded.sport,
         category = excluded.category,
         school_club = excluded.school_club,
         team_local_name = excluded.team_local_name,
         team_visitor_name = excluded.team_visitor_name,
         score_local = excluded.score_local,
         score_visitor = excluded.score_visitor,
         duration_seconds = excluded.duration_seconds,
         match_data = excluded.match_data`
    )
      .bind(
        matchId,
        matchDate,
        sportRaw,
        category,
        schoolClub,
        teamLocalName,
        teamVisitorName,
        scoreLocal,
        scoreVisitor,
        durationSeconds,
        matchDataStr,
        user.email
      )
      .run();

    return jsonResponse(
      {
        ok: true,
        match: {
          id: matchId,
          match_date: matchDate,
          sport: sportRaw,
          category,
          school_club: schoolClub,
          team_local_name: teamLocalName,
          team_visitor_name: teamVisitorName,
          score_local: scoreLocal,
          score_visitor: scoreVisitor,
          duration_seconds: durationSeconds,
          created_by: user.email,
        },
      },
      201,
      request
    );
  } catch (err) {
    console.error("Error en POST /api/matches:", err);
    return jsonResponse({ ok: false, error: "Error al guardar el partido en D1." }, 500, request);
  }
}

export async function onRequestGet({ request, env }) {
  if (!env?.DB) {
    return jsonResponse(
      { ok: false, error: "Base de datos D1 (binding DB) no configurada." },
      500,
      request
    );
  }

  const url = new URL(request.url);
  const schoolParam = (
    url.searchParams.get("school") ||
    url.searchParams.get("school_club") ||
    ""
  ).trim();
  const sportParam = (url.searchParams.get("sport") || "").trim().toLowerCase();

  if (!schoolParam && !sportParam) {
    return jsonResponse(
      { ok: false, error: "Debes filtrar por 'school' y/o 'sport'." },
      400,
      request
    );
  }

  const limitRaw = Number(url.searchParams.get("limit") || 50);
  const offsetRaw = Number(url.searchParams.get("offset") || 0);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.floor(limitRaw), 1), 100) : 50;
  const offset = Number.isFinite(offsetRaw) ? Math.max(Math.floor(offsetRaw), 0) : 0;

  try {
    const conditions = [];
    const bindings = [];

    if (schoolParam) {
      bindings.push(schoolParam);
      conditions.push(`LOWER(school_club) = LOWER(?${bindings.length})`);
    }
    if (sportParam && ALLOWED_SPORTS.has(sportParam)) {
      bindings.push(sportParam);
      conditions.push(`LOWER(sport) = ?${bindings.length}`);
    }

    bindings.push(limit);
    const limitIdx = bindings.length;
    bindings.push(offset);
    const offsetIdx = bindings.length;

    const sql = `
      SELECT id, match_date, sport, category, school_club,
             team_local_name, team_visitor_name, score_local, score_visitor,
             duration_seconds, match_data, created_by
      FROM matches
      WHERE ${conditions.join(" AND ")}
      ORDER BY match_date DESC
      LIMIT ?${limitIdx} OFFSET ?${offsetIdx}
    `;

    const { results } = await env.DB.prepare(sql).bind(...bindings).all();

    const matches = (results || []).map((row) => {
      let parsedData = null;
      try {
        parsedData = JSON.parse(row.match_data);
      } catch {
        parsedData = row.match_data;
      }
      return { ...row, match_data: parsedData };
    });

    return jsonResponse({ ok: true, count: matches.length, matches }, 200, request);
  } catch (err) {
    console.error("Error en GET /api/matches:", err);
    return jsonResponse(
      { ok: false, error: "Error al consultar el historial de partidos en D1." },
      500,
      request
    );
  }
}
