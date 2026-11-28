import { Bell, Menu, MessageCircle, PanelLeftClose, PanelLeftOpen, Search, SquarePlus } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ThemeToggle } from "./ThemeToggle";
import { safeExternalUrl } from "../../utils/url";

type TopbarProps = {
  onMenuClick: () => void;
  onSidebarToggle: () => void;
  sidebarCollapsed: boolean;
};

export function Topbar({ onMenuClick, onSidebarToggle, sidebarCollapsed }: TopbarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [accountOpen, setAccountOpen] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const avatarUrl = safeExternalUrl(user?.avatarUrl);

  async function handleLogout() {
    setLogoutError("");
    try {
      await logout();
      setAccountOpen(false);
      navigate("/login", { replace: true });
    } catch (cause: unknown) {
      setLogoutError(cause instanceof Error ? cause.message : "No se pudo cerrar la sesión.");
    }
  }

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button className="icon-button mobile-menu" onClick={onMenuClick} aria-label="Abrir navegación">
          <Menu size={20} />
        </button>
        <button
          className="icon-button desktop-sidebar-toggle"
          onClick={onSidebarToggle}
          aria-label={sidebarCollapsed ? "Mostrar navegación" : "Ocultar navegación"}
          aria-pressed={sidebarCollapsed}
          title={sidebarCollapsed ? "Mostrar navegación" : "Ocultar navegación"}
        >
          {sidebarCollapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
        </button>
        <a className="brand" href="/home" aria-label="Inicio de Inkrp">
          <span className="brand-mark">I</span>
          <span>inkrp</span>
        </a>
      </div>

      <label className="global-search">
        <Search size={16} />
        <input aria-label="Buscar" placeholder="Buscar personas, intereses o lugares" />
        <kbd>/</kbd>
      </label>

      <nav className="topbar-actions" aria-label="Acciones rápidas">
        <button className="icon-button" aria-label="Crear">
          <SquarePlus size={19} />
        </button>
        <button className="icon-button desktop-action" aria-label="Mensajes">
          <MessageCircle size={19} />
        </button>
        <button className="icon-button" aria-label="Notificaciones">
          <Bell size={19} />
          <span className="notification-dot" />
        </button>
        <ThemeToggle />
        <div className="account-menu-wrap">
          <button className="avatar-button" aria-label="Menú de cuenta" aria-expanded={accountOpen} onClick={() => setAccountOpen((open) => !open)}>
            {avatarUrl
              ? <img src={avatarUrl} alt="" />
              : <span className="avatar-fallback">{user?.displayName.charAt(0).toUpperCase() ?? "I"}</span>}
          </button>
          {accountOpen && (
            <div className="account-menu">
              <strong>{user?.displayName}</strong>
              <span>@{user?.username}</span>
              {logoutError && <p className="account-menu-error" role="alert">{logoutError}</p>}
              <button onClick={handleLogout}>Cerrar sesión</button>
            </div>
          )}
        </div>
      </nav>
    </header>
  );
}
