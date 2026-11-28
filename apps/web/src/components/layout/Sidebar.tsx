import {
  Compass,
  Home,
  Mail,
  Settings,
  Sparkles,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import { NavLink } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { safeExternalUrl } from "../../utils/url";

const primaryItems = [
  { to: "/home", label: "Inicio", icon: Home },
  { to: "/explore", label: "Explorar", icon: Compass },
  { to: "/discover", label: "Descubrir", icon: Sparkles },
  { to: "/communities", label: "Comunidades", icon: UsersRound },
];

const secondaryItems = [
  { to: "/following", label: "Siguiendo", icon: UserRound },
  { to: "/messages", label: "Mensajes", icon: Mail },
];

type SidebarProps = {
  open: boolean;
  onClose: () => void;
};

export function Sidebar({ open, onClose }: SidebarProps) {
  const { user } = useAuth();
  const avatarUrl = safeExternalUrl(user?.avatarUrl);
  const renderLinks = (items: typeof primaryItems) =>
    items.map(({ to, label, icon: Icon }) => (
      <NavLink key={to} to={to} className={({ isActive }) => `sidebar-link${isActive ? " active" : ""}`} onClick={onClose}>
        <Icon size={18} />
        <span>{label}</span>
      </NavLink>
    ));

  return (
    <>
      {open && <button className="sidebar-backdrop" onClick={onClose} aria-label="Close navigation" />}
      <aside className={`sidebar${open ? " open" : ""}`}>
        <div className="sidebar-mobile-header">
          <span>Navegación</span>
          <button className="icon-button" onClick={onClose} aria-label="Close navigation">
            <X size={18} />
          </button>
        </div>
        <nav className="sidebar-nav">
          <div className="sidebar-group">{renderLinks(primaryItems)}</div>
          <div className="sidebar-divider" />
          <div className="sidebar-group">{renderLinks(secondaryItems)}</div>
          <div className="sidebar-divider" />
          <div className="sidebar-group">
            <NavLink to="/space" className={({ isActive }) => `sidebar-link${isActive ? " active" : ""}`} onClick={onClose}>
              <UserRound size={18} />
              <span>Mi espacio</span>
            </NavLink>
            <NavLink to="/settings" className={({ isActive }) => `sidebar-link${isActive ? " active" : ""}`} onClick={onClose}>
              <Settings size={18} />
              <span>Configuración</span>
            </NavLink>
          </div>
        </nav>
        <div className="sidebar-profile">
          {avatarUrl
            ? <img src={avatarUrl} alt="" />
            : <span className="avatar-fallback">{user?.displayName.charAt(0).toUpperCase() ?? "I"}</span>}
          <div>
            <strong>{user?.displayName ?? "Guest"}</strong>
            <span>@{user?.username ?? "guest"}</span>
          </div>
        </div>
      </aside>
    </>
  );
}
