// Login.jsx - sign in or create an account. One login sees all of the user's websites.
import { useState } from "react";
import { api, setSession } from "../api";

export default function Login({ onLogin }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const path = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const body = mode === "login" ? { email: form.email, password: form.password } : form;
      const res = await api(path, { method: "POST", body });
      setSession(res.token, res.user);
      onLogin(res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <div className="login-art">
        <div className="brand big"><div className="brand-mark">z</div><div className="brand-name">z<span>Lens</span></div></div>
        <h1>Every website. One clear view.</h1>
        <p>See who visits zVerse, zForge and zOps, where they come from and what they do, in plain words.</p>
        <ul>
          <li>Visitors, visits, time on page and bounce rate</li>
          <li>Heatmaps, funnels and session replays</li>
          <li>AI insights checked against real numbers</li>
        </ul>
        <div className="powered">Powered by <img src="/zprox-logo.png" alt="zPROx" /></div>
      </div>
      <form className="login-card" onSubmit={submit}>
        <h2>{mode === "login" ? "Sign in" : "Create your account"}</h2>
        <p className="muted">{mode === "login" ? "Welcome back to zLens." : "Takes 10 seconds. Then add your first website."}</p>
        {mode === "register" && <label>Name<input value={form.name} onChange={set("name")} required /></label>}
        <label>Email<input type="email" value={form.email} onChange={set("email")} required autoComplete="email" /></label>
        <label>Password<input type="password" value={form.password} onChange={set("password")} required minLength={8}
                              autoComplete={mode === "login" ? "current-password" : "new-password"} /></label>
        {error && <div className="form-error">{error}</div>}
        <button className="btn primary wide" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</button>
        <button type="button" className="link" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(null); }}>
          {mode === "login" ? "New here? Create an account" : "Already have an account? Sign in"}
        </button>
      </form>
    </div>
  );
}
