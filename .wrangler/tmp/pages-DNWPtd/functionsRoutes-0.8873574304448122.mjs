import { onRequestOptions as __api_auth_js_onRequestOptions } from "/Users/nelsoncarrillokosak/VolleyK/functions/api/auth.js"
import { onRequestPost as __api_auth_js_onRequestPost } from "/Users/nelsoncarrillokosak/VolleyK/functions/api/auth.js"
import { onRequestGet as __api_matches_js_onRequestGet } from "/Users/nelsoncarrillokosak/VolleyK/functions/api/matches.js"
import { onRequestOptions as __api_matches_js_onRequestOptions } from "/Users/nelsoncarrillokosak/VolleyK/functions/api/matches.js"
import { onRequestPost as __api_matches_js_onRequestPost } from "/Users/nelsoncarrillokosak/VolleyK/functions/api/matches.js"

export const routes = [
    {
      routePath: "/api/auth",
      mountPath: "/api",
      method: "OPTIONS",
      middlewares: [],
      modules: [__api_auth_js_onRequestOptions],
    },
  {
      routePath: "/api/auth",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_auth_js_onRequestPost],
    },
  {
      routePath: "/api/matches",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_matches_js_onRequestGet],
    },
  {
      routePath: "/api/matches",
      mountPath: "/api",
      method: "OPTIONS",
      middlewares: [],
      modules: [__api_matches_js_onRequestOptions],
    },
  {
      routePath: "/api/matches",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_matches_js_onRequestPost],
    },
  ]