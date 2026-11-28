import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { ThemeToggle } from "../components/layout/ThemeToggle";

export function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", username: "", displayName: "", password: "" });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to="/home" replace />;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    const result = await register(form);
    setSubmitting(false);
    if (result.error) setError(result.error);
    else navigate("/home", { replace: true });
  }

  function updateField(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  return (
    <main className="auth-page">
      <div className="auth-theme"><ThemeToggle /></div>
      <form className="auth-card" onSubmit={handleSubmit}>
        <header className="auth-heading">
          <p className="eyebrow">Únete a la comunidad</p>
          <h1>Crea tu cuenta</h1>
          <p className="auth-description">Tu espacio, tus intereses, tu mundo.</p>
        </header>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <label className="auth-field">Nombre visible<input value={form.displayName} onChange={(event) => updateField("displayName", event.target.value)} autoComplete="name" placeholder="Tu nombre" required /></label>
        <label className="auth-field">Nombre de usuario<input value={form.username} onChange={(event) => updateField("username", event.target.value)} autoComplete="username" pattern="[a-zA-Z0-9_.-]{3,30}" placeholder="tu.usuario" required /></label>
        <label className="auth-field">Correo electrónico<input type="email" value={form.email} onChange={(event) => updateField("email", event.target.value)} autoComplete="email" placeholder="nombre@ejemplo.com" required /></label>
        <label className="auth-field">Contraseña<input type="password" value={form.password} onChange={(event) => updateField("password", event.target.value)} autoComplete="new-password" minLength={8} placeholder="Crea una contraseña" required /></label>
        <button className="primary-button auth-submit" disabled={submitting}>{submitting ? "Creando cuenta..." : "Crear cuenta"}</button>
        <p className="auth-switch">¿Ya tienes una cuenta? <Link to="/login">Inicia sesión</Link></p>
      </form>
      <footer className="auth-footer">
        <span>© 2026 inkrp</span>
        <nav aria-label="Enlaces legales"><span>Privacidad</span><i>/</i><span>Términos</span></nav>
      </footer>
    </main>
  );
}
