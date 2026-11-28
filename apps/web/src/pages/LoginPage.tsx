import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { ThemeToggle } from "../components/layout/ThemeToggle";

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to="/home" replace />;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    const result = await login(identifier, password);
    setSubmitting(false);
    if (result.error) setError(result.error);
    else {
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from ?? "/home", { replace: true });
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-theme"><ThemeToggle /></div>
      <form className="auth-card" onSubmit={handleSubmit}>
        <header className="auth-heading">
          <p className="eyebrow">Bienvenido de nuevo</p>
          <h1>Inicia sesión</h1>
          <p className="auth-description">Un lugar para volver a lo importante.</p>
        </header>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <label className="auth-field">Correo electrónico<input type="text" value={identifier} onChange={(event) => setIdentifier(event.target.value)} autoComplete="username" placeholder="nombre@ejemplo.com" required /></label>
        <label className="auth-field">Contraseña<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" placeholder="Introduce tu contraseña" required /></label>
        <div className="auth-forgot">¿Olvidaste tu contraseña?</div>
        <button className="primary-button auth-submit" disabled={submitting}>{submitting ? "Iniciando sesión..." : "Iniciar sesión"}</button>
        <p className="auth-switch">¿Aún no tienes cuenta? <Link to="/register">Regístrate</Link></p>
      </form>
      <footer className="auth-footer">
        <span>© 2026 inkrp</span>
        <nav aria-label="Enlaces legales"><span>Privacidad</span><i>/</i><span>Términos</span></nav>
      </footer>
    </main>
  );
}
