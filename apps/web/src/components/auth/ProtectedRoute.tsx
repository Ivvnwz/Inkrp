import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";

export function ProtectedRoute() {
  const { user, loading, authError, retryAuthCheck } = useAuth();
  const location = useLocation();

  if (loading) return <div className="auth-loading">Loading...</div>;
  if (authError) {
    return (
      <div className="auth-error-page" role="alert">
        <p>No se pudo verificar tu sesión: {authError}</p>
        <button className="secondary-button" onClick={retryAuthCheck}>Reintentar</button>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}
