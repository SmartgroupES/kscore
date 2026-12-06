var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// api/auth.js
var ALLOWED_ROLES = /* @__PURE__ */ new Set(["player", "parent", "coach"]);
function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "*";
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-User-Email",
    "Vary": "Origin"
  };
}
__name(corsHeaders, "corsHeaders");
function jsonResponse(data, status = 200, request = null) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...request ? corsHeaders(request) : {}
    }
  });
}
__name(jsonResponse, "jsonResponse");
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}
__name(isValidEmail, "isValidEmail");
async function onRequestOptions({ request }) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}
__name(onRequestOptions, "onRequestOptions");
async function onRequestPost({ request, env }) {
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
    return jsonResponse({ ok: false, error: "Cuerpo JSON inv\xE1lido." }, 400, request);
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
        error: "Es obligatorio aceptar el consentimiento expl\xEDcito RGPD (consent === true)."
      },
      400,
      request
    );
  }
  if (!email || !isValidEmail(email) || email.length > 254) {
    return jsonResponse({ ok: false, error: "Correo electr\xF3nico inv\xE1lido." }, 400, request);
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
  const now = (/* @__PURE__ */ new Date()).toISOString();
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
    ).bind(newId, email, name, school, role, now, now).run();
    const user = await env.DB.prepare(
      `SELECT id, email, name, school_club, role, consent_given, consent_date, created_at
       FROM users
       WHERE email = ?1`
    ).bind(email).first();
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
__name(onRequestPost, "onRequestPost");

// api/matches.js
var ALLOWED_SPORTS = /* @__PURE__ */ new Set(["volleyball", "basketball"]);
function corsHeaders2(request) {
  const origin = request.headers.get("Origin") || "*";
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-User-Email",
    "Vary": "Origin"
  };
}
__name(corsHeaders2, "corsHeaders");
function jsonResponse2(data, status = 200, request = null) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...request ? corsHeaders2(request) : {}
    }
  });
}
__name(jsonResponse2, "jsonResponse");
function toNonNegativeInt(value, fallback = 0) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.floor(num);
}
__name(toNonNegativeInt, "toNonNegativeInt");
async function onRequestOptions2({ request }) {
  return new Response(null, { status: 204, headers: corsHeaders2(request) });
}
__name(onRequestOptions2, "onRequestOptions");
async function onRequestPost2({ request, env }) {
  if (!env?.DB) {
    return jsonResponse2(
      { ok: false, error: "Base de datos D1 (binding DB) no configurada." },
      500,
      request
    );
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse2({ ok: false, error: "Cuerpo JSON inv\xE1lido." }, 400, request);
  }
  const identifierRaw = body.created_by || body.email || body.user_email || request.headers.get("X-User-Email") || "";
  const identifier = typeof identifierRaw === "string" ? identifierRaw.trim().toLowerCase() : "";
  const userId = typeof body.user_id === "string" ? body.user_id.trim() : "";
  if (!identifier && !userId) {
    return jsonResponse2(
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
    ).bind(identifier || "__none__", userId || identifier || "__none__").first();
    if (!user || Number(user.consent_given) !== 1) {
      return jsonResponse2(
        {
          ok: false,
          error: "Usuario no registrado o sin consentimiento RGPD activo (consent_given = 1)."
        },
        403,
        request
      );
    }
    const sportRaw = typeof body.sport === "string" ? body.sport.trim().toLowerCase() : "";
    if (!ALLOWED_SPORTS.has(sportRaw)) {
      return jsonResponse2(
        { ok: false, error: "Deporte inv\xE1lido. Debe ser 'volleyball' o 'basketball'." },
        400,
        request
      );
    }
    const category = typeof body.category === "string" ? body.category.trim().slice(0, 100) : "";
    const schoolClub = typeof body.school_club === "string" && body.school_club.trim() ? body.school_club.trim().slice(0, 150) : user.school_club;
    const teamLocalName = typeof body.team_local_name === "string" && body.team_local_name.trim() ? body.team_local_name.trim().slice(0, 100) : "Local";
    const teamVisitorName = typeof body.team_visitor_name === "string" && body.team_visitor_name.trim() ? body.team_visitor_name.trim().slice(0, 100) : "Visitante";
    const scoreLocal = toNonNegativeInt(body.score_local, 0);
    const scoreVisitor = toNonNegativeInt(body.score_visitor, 0);
    const durationSeconds = toNonNegativeInt(body.duration_seconds, 0);
    const matchDate = typeof body.match_date === "string" && !Number.isNaN(Date.parse(body.match_date)) ? new Date(body.match_date).toISOString() : (/* @__PURE__ */ new Date()).toISOString();
    let matchDataStr = "{}";
    if (body.match_data !== void 0 && body.match_data !== null) {
      if (typeof body.match_data === "string") {
        JSON.parse(body.match_data);
        matchDataStr = body.match_data;
      } else {
        matchDataStr = JSON.stringify(body.match_data);
      }
    }
    const matchId = typeof body.id === "string" && /^[a-zA-Z0-9_-]{8,64}$/.test(body.id) ? body.id : crypto.randomUUID();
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
    ).bind(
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
    ).run();
    return jsonResponse2(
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
          created_by: user.email
        }
      },
      201,
      request
    );
  } catch (err) {
    console.error("Error en POST /api/matches:", err);
    return jsonResponse2({ ok: false, error: "Error al guardar el partido en D1." }, 500, request);
  }
}
__name(onRequestPost2, "onRequestPost");
async function onRequestGet({ request, env }) {
  if (!env?.DB) {
    return jsonResponse2(
      { ok: false, error: "Base de datos D1 (binding DB) no configurada." },
      500,
      request
    );
  }
  const url = new URL(request.url);
  const schoolParam = (url.searchParams.get("school") || url.searchParams.get("school_club") || "").trim();
  const sportParam = (url.searchParams.get("sport") || "").trim().toLowerCase();
  if (!schoolParam && !sportParam) {
    return jsonResponse2(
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
    return jsonResponse2({ ok: true, count: matches.length, matches }, 200, request);
  } catch (err) {
    console.error("Error en GET /api/matches:", err);
    return jsonResponse2(
      { ok: false, error: "Error al consultar el historial de partidos en D1." },
      500,
      request
    );
  }
}
__name(onRequestGet, "onRequestGet");

// ../.wrangler/tmp/pages-DNWPtd/functionsRoutes-0.8873574304448122.mjs
var routes = [
  {
    routePath: "/api/auth",
    mountPath: "/api",
    method: "OPTIONS",
    middlewares: [],
    modules: [onRequestOptions]
  },
  {
    routePath: "/api/auth",
    mountPath: "/api",
    method: "POST",
    middlewares: [],
    modules: [onRequestPost]
  },
  {
    routePath: "/api/matches",
    mountPath: "/api",
    method: "GET",
    middlewares: [],
    modules: [onRequestGet]
  },
  {
    routePath: "/api/matches",
    mountPath: "/api",
    method: "OPTIONS",
    middlewares: [],
    modules: [onRequestOptions2]
  },
  {
    routePath: "/api/matches",
    mountPath: "/api",
    method: "POST",
    middlewares: [],
    modules: [onRequestPost2]
  }
];

// ../../.npm/_npx/32026684e21afda6/node_modules/path-to-regexp/dist.es2015/index.js
function lexer(str) {
  var tokens = [];
  var i = 0;
  while (i < str.length) {
    var char = str[i];
    if (char === "*" || char === "+" || char === "?") {
      tokens.push({ type: "MODIFIER", index: i, value: str[i++] });
      continue;
    }
    if (char === "\\") {
      tokens.push({ type: "ESCAPED_CHAR", index: i++, value: str[i++] });
      continue;
    }
    if (char === "{") {
      tokens.push({ type: "OPEN", index: i, value: str[i++] });
      continue;
    }
    if (char === "}") {
      tokens.push({ type: "CLOSE", index: i, value: str[i++] });
      continue;
    }
    if (char === ":") {
      var name = "";
      var j = i + 1;
      while (j < str.length) {
        var code = str.charCodeAt(j);
        if (
          // `0-9`
          code >= 48 && code <= 57 || // `A-Z`
          code >= 65 && code <= 90 || // `a-z`
          code >= 97 && code <= 122 || // `_`
          code === 95
        ) {
          name += str[j++];
          continue;
        }
        break;
      }
      if (!name)
        throw new TypeError("Missing parameter name at ".concat(i));
      tokens.push({ type: "NAME", index: i, value: name });
      i = j;
      continue;
    }
    if (char === "(") {
      var count = 1;
      var pattern = "";
      var j = i + 1;
      if (str[j] === "?") {
        throw new TypeError('Pattern cannot start with "?" at '.concat(j));
      }
      while (j < str.length) {
        if (str[j] === "\\") {
          pattern += str[j++] + str[j++];
          continue;
        }
        if (str[j] === ")") {
          count--;
          if (count === 0) {
            j++;
            break;
          }
        } else if (str[j] === "(") {
          count++;
          if (str[j + 1] !== "?") {
            throw new TypeError("Capturing groups are not allowed at ".concat(j));
          }
        }
        pattern += str[j++];
      }
      if (count)
        throw new TypeError("Unbalanced pattern at ".concat(i));
      if (!pattern)
        throw new TypeError("Missing pattern at ".concat(i));
      tokens.push({ type: "PATTERN", index: i, value: pattern });
      i = j;
      continue;
    }
    tokens.push({ type: "CHAR", index: i, value: str[i++] });
  }
  tokens.push({ type: "END", index: i, value: "" });
  return tokens;
}
__name(lexer, "lexer");
function parse(str, options) {
  if (options === void 0) {
    options = {};
  }
  var tokens = lexer(str);
  var _a = options.prefixes, prefixes = _a === void 0 ? "./" : _a, _b = options.delimiter, delimiter = _b === void 0 ? "/#?" : _b;
  var result = [];
  var key = 0;
  var i = 0;
  var path = "";
  var tryConsume = /* @__PURE__ */ __name(function(type) {
    if (i < tokens.length && tokens[i].type === type)
      return tokens[i++].value;
  }, "tryConsume");
  var mustConsume = /* @__PURE__ */ __name(function(type) {
    var value2 = tryConsume(type);
    if (value2 !== void 0)
      return value2;
    var _a2 = tokens[i], nextType = _a2.type, index = _a2.index;
    throw new TypeError("Unexpected ".concat(nextType, " at ").concat(index, ", expected ").concat(type));
  }, "mustConsume");
  var consumeText = /* @__PURE__ */ __name(function() {
    var result2 = "";
    var value2;
    while (value2 = tryConsume("CHAR") || tryConsume("ESCAPED_CHAR")) {
      result2 += value2;
    }
    return result2;
  }, "consumeText");
  var isSafe = /* @__PURE__ */ __name(function(value2) {
    for (var _i = 0, delimiter_1 = delimiter; _i < delimiter_1.length; _i++) {
      var char2 = delimiter_1[_i];
      if (value2.indexOf(char2) > -1)
        return true;
    }
    return false;
  }, "isSafe");
  var safePattern = /* @__PURE__ */ __name(function(prefix2) {
    var prev = result[result.length - 1];
    var prevText = prefix2 || (prev && typeof prev === "string" ? prev : "");
    if (prev && !prevText) {
      throw new TypeError('Must have text between two parameters, missing text after "'.concat(prev.name, '"'));
    }
    if (!prevText || isSafe(prevText))
      return "[^".concat(escapeString(delimiter), "]+?");
    return "(?:(?!".concat(escapeString(prevText), ")[^").concat(escapeString(delimiter), "])+?");
  }, "safePattern");
  while (i < tokens.length) {
    var char = tryConsume("CHAR");
    var name = tryConsume("NAME");
    var pattern = tryConsume("PATTERN");
    if (name || pattern) {
      var prefix = char || "";
      if (prefixes.indexOf(prefix) === -1) {
        path += prefix;
        prefix = "";
      }
      if (path) {
        result.push(path);
        path = "";
      }
      result.push({
        name: name || key++,
        prefix,
        suffix: "",
        pattern: pattern || safePattern(prefix),
        modifier: tryConsume("MODIFIER") || ""
      });
      continue;
    }
    var value = char || tryConsume("ESCAPED_CHAR");
    if (value) {
      path += value;
      continue;
    }
    if (path) {
      result.push(path);
      path = "";
    }
    var open = tryConsume("OPEN");
    if (open) {
      var prefix = consumeText();
      var name_1 = tryConsume("NAME") || "";
      var pattern_1 = tryConsume("PATTERN") || "";
      var suffix = consumeText();
      mustConsume("CLOSE");
      result.push({
        name: name_1 || (pattern_1 ? key++ : ""),
        pattern: name_1 && !pattern_1 ? safePattern(prefix) : pattern_1,
        prefix,
        suffix,
        modifier: tryConsume("MODIFIER") || ""
      });
      continue;
    }
    mustConsume("END");
  }
  return result;
}
__name(parse, "parse");
function match(str, options) {
  var keys = [];
  var re = pathToRegexp(str, keys, options);
  return regexpToFunction(re, keys, options);
}
__name(match, "match");
function regexpToFunction(re, keys, options) {
  if (options === void 0) {
    options = {};
  }
  var _a = options.decode, decode = _a === void 0 ? function(x) {
    return x;
  } : _a;
  return function(pathname) {
    var m = re.exec(pathname);
    if (!m)
      return false;
    var path = m[0], index = m.index;
    var params = /* @__PURE__ */ Object.create(null);
    var _loop_1 = /* @__PURE__ */ __name(function(i2) {
      if (m[i2] === void 0)
        return "continue";
      var key = keys[i2 - 1];
      if (key.modifier === "*" || key.modifier === "+") {
        params[key.name] = m[i2].split(key.prefix + key.suffix).map(function(value) {
          return decode(value, key);
        });
      } else {
        params[key.name] = decode(m[i2], key);
      }
    }, "_loop_1");
    for (var i = 1; i < m.length; i++) {
      _loop_1(i);
    }
    return { path, index, params };
  };
}
__name(regexpToFunction, "regexpToFunction");
function escapeString(str) {
  return str.replace(/([.+*?=^!:${}()[\]|/\\])/g, "\\$1");
}
__name(escapeString, "escapeString");
function flags(options) {
  return options && options.sensitive ? "" : "i";
}
__name(flags, "flags");
function regexpToRegexp(path, keys) {
  if (!keys)
    return path;
  var groupsRegex = /\((?:\?<(.*?)>)?(?!\?)/g;
  var index = 0;
  var execResult = groupsRegex.exec(path.source);
  while (execResult) {
    keys.push({
      // Use parenthesized substring match if available, index otherwise
      name: execResult[1] || index++,
      prefix: "",
      suffix: "",
      modifier: "",
      pattern: ""
    });
    execResult = groupsRegex.exec(path.source);
  }
  return path;
}
__name(regexpToRegexp, "regexpToRegexp");
function arrayToRegexp(paths, keys, options) {
  var parts = paths.map(function(path) {
    return pathToRegexp(path, keys, options).source;
  });
  return new RegExp("(?:".concat(parts.join("|"), ")"), flags(options));
}
__name(arrayToRegexp, "arrayToRegexp");
function stringToRegexp(path, keys, options) {
  return tokensToRegexp(parse(path, options), keys, options);
}
__name(stringToRegexp, "stringToRegexp");
function tokensToRegexp(tokens, keys, options) {
  if (options === void 0) {
    options = {};
  }
  var _a = options.strict, strict = _a === void 0 ? false : _a, _b = options.start, start = _b === void 0 ? true : _b, _c = options.end, end = _c === void 0 ? true : _c, _d = options.encode, encode = _d === void 0 ? function(x) {
    return x;
  } : _d, _e = options.delimiter, delimiter = _e === void 0 ? "/#?" : _e, _f = options.endsWith, endsWith = _f === void 0 ? "" : _f;
  var endsWithRe = "[".concat(escapeString(endsWith), "]|$");
  var delimiterRe = "[".concat(escapeString(delimiter), "]");
  var route = start ? "^" : "";
  for (var _i = 0, tokens_1 = tokens; _i < tokens_1.length; _i++) {
    var token = tokens_1[_i];
    if (typeof token === "string") {
      route += escapeString(encode(token));
    } else {
      var prefix = escapeString(encode(token.prefix));
      var suffix = escapeString(encode(token.suffix));
      if (token.pattern) {
        if (keys)
          keys.push(token);
        if (prefix || suffix) {
          if (token.modifier === "+" || token.modifier === "*") {
            var mod = token.modifier === "*" ? "?" : "";
            route += "(?:".concat(prefix, "((?:").concat(token.pattern, ")(?:").concat(suffix).concat(prefix, "(?:").concat(token.pattern, "))*)").concat(suffix, ")").concat(mod);
          } else {
            route += "(?:".concat(prefix, "(").concat(token.pattern, ")").concat(suffix, ")").concat(token.modifier);
          }
        } else {
          if (token.modifier === "+" || token.modifier === "*") {
            throw new TypeError('Can not repeat "'.concat(token.name, '" without a prefix and suffix'));
          }
          route += "(".concat(token.pattern, ")").concat(token.modifier);
        }
      } else {
        route += "(?:".concat(prefix).concat(suffix, ")").concat(token.modifier);
      }
    }
  }
  if (end) {
    if (!strict)
      route += "".concat(delimiterRe, "?");
    route += !options.endsWith ? "$" : "(?=".concat(endsWithRe, ")");
  } else {
    var endToken = tokens[tokens.length - 1];
    var isEndDelimited = typeof endToken === "string" ? delimiterRe.indexOf(endToken[endToken.length - 1]) > -1 : endToken === void 0;
    if (!strict) {
      route += "(?:".concat(delimiterRe, "(?=").concat(endsWithRe, "))?");
    }
    if (!isEndDelimited) {
      route += "(?=".concat(delimiterRe, "|").concat(endsWithRe, ")");
    }
  }
  return new RegExp(route, flags(options));
}
__name(tokensToRegexp, "tokensToRegexp");
function pathToRegexp(path, keys, options) {
  if (path instanceof RegExp)
    return regexpToRegexp(path, keys);
  if (Array.isArray(path))
    return arrayToRegexp(path, keys, options);
  return stringToRegexp(path, keys, options);
}
__name(pathToRegexp, "pathToRegexp");

// ../../.npm/_npx/32026684e21afda6/node_modules/wrangler/templates/pages-template-worker.ts
var escapeRegex = /[.+?^${}()|[\]\\]/g;
function getOriginalPathPrefix(requestPath, normalizedPrefix) {
  let end = 0;
  for (let index = 0; index < normalizedPrefix.length; index++) {
    end++;
    if (normalizedPrefix[index] === "/") {
      while (requestPath[end] === "/") {
        end++;
      }
    }
  }
  return requestPath.slice(0, end);
}
__name(getOriginalPathPrefix, "getOriginalPathPrefix");
function* executeRequest(request) {
  const requestPath = new URL(request.url).pathname;
  const normalizedRequestPath = requestPath.replace(/\/+/g, "/");
  for (const route of [...routes].reverse()) {
    if (route.method && route.method !== request.method) {
      continue;
    }
    const routeMatcher = match(route.routePath.replace(escapeRegex, "\\$&"), {
      end: false
    });
    const mountMatcher = match(route.mountPath.replace(escapeRegex, "\\$&"), {
      end: false
    });
    const matchResult = routeMatcher(requestPath) || routeMatcher(normalizedRequestPath);
    const originalMountMatch = mountMatcher(requestPath);
    const mountMatchResult = originalMountMatch || mountMatcher(normalizedRequestPath);
    if (matchResult && mountMatchResult) {
      const path = originalMountMatch ? originalMountMatch.path : getOriginalPathPrefix(requestPath, mountMatchResult.path);
      for (const handler of route.middlewares.flat()) {
        yield {
          handler,
          params: matchResult.params,
          path
        };
      }
    }
  }
  for (const route of routes) {
    if (route.method && route.method !== request.method) {
      continue;
    }
    const routeMatcher = match(route.routePath.replace(escapeRegex, "\\$&"), {
      end: true
    });
    const mountMatcher = match(route.mountPath.replace(escapeRegex, "\\$&"), {
      end: false
    });
    const matchResult = routeMatcher(requestPath);
    const mountMatchResult = mountMatcher(requestPath);
    if (matchResult && mountMatchResult && route.modules.length) {
      for (const handler of route.modules.flat()) {
        yield {
          handler,
          params: matchResult.params,
          path: matchResult.path
        };
      }
      break;
    }
  }
}
__name(executeRequest, "executeRequest");
var pages_template_worker_default = {
  async fetch(originalRequest, env, workerContext) {
    let request = originalRequest;
    const handlerIterator = executeRequest(request);
    let data = {};
    let isFailOpen = false;
    const next = /* @__PURE__ */ __name(async (input, init) => {
      if (input !== void 0) {
        let url = input;
        if (typeof input === "string") {
          url = new URL(input, request.url).toString();
        }
        request = new Request(url, init);
      }
      const result = handlerIterator.next();
      if (result.done === false) {
        const { handler, params, path } = result.value;
        const context = {
          request: new Request(request.clone()),
          functionPath: path,
          next,
          params,
          get data() {
            return data;
          },
          set data(value) {
            if (typeof value !== "object" || value === null) {
              throw new Error("context.data must be an object");
            }
            data = value;
          },
          env,
          waitUntil: workerContext.waitUntil.bind(workerContext),
          passThroughOnException: /* @__PURE__ */ __name(() => {
            isFailOpen = true;
          }, "passThroughOnException")
        };
        const response = await handler(context);
        if (!(response instanceof Response)) {
          throw new Error("Your Pages function should return a Response");
        }
        return cloneResponse(response);
      } else if ("ASSETS") {
        const response = await env["ASSETS"].fetch(request);
        return cloneResponse(response);
      } else {
        const response = await fetch(request);
        return cloneResponse(response);
      }
    }, "next");
    try {
      return await next();
    } catch (error) {
      if (isFailOpen) {
        const response = await env["ASSETS"].fetch(request);
        return cloneResponse(response);
      }
      throw error;
    }
  }
};
var cloneResponse = /* @__PURE__ */ __name((response) => (
  // https://fetch.spec.whatwg.org/#null-body-status
  new Response(
    [101, 204, 205, 304].includes(response.status) ? null : response.body,
    response
  )
), "cloneResponse");
export {
  pages_template_worker_default as default
};
