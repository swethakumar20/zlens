// api.js - every call from the dashboard to the FastAPI backend goes through here.
// It adds the login token, turns errors into readable messages and logs out on 401.

export const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");

export function getToken() {
  return localStorage.getItem("zlens_token");
}
export function setSession(token, user) {
  localStorage.setItem("zlens_token", token);
  localStorage.setItem("zlens_user", JSON.stringify(user));
}
export function clearSession() {
  localStorage.removeItem("zlens_token");
  localStorage.removeItem("zlens_user");
}
export function getUser() {
  try { return JSON.parse(localStorage.getItem("zlens_user")); } catch { return null; }
}

export async function api(path, { method = "GET", body, query } = {}) {
  const url = new URL(API_URL + path);
  Object.entries(query || {}).forEach(([k, v]) => v !== undefined && v !== null && url.searchParams.set(k, v));
  const headers = { "Content-Type": "application/json" };
  const token = getToken();
  if (token) headers.Authorization = "Bearer " + token;

  let res;
  try {
    res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error("Cannot reach the zLens backend at " + API_URL + ". Is it running?");
  }
  if (res.status === 401 && token) {
    clearSession();
    window.location.reload();
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = data && data.detail;
    throw new Error(typeof detail === "string" ? detail : Array.isArray(detail) ? detail[0].msg : "Request failed (" + res.status + ")");
  }
  return data;
}
