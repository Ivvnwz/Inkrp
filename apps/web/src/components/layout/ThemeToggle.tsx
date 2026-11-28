import { Moon, Sun } from "lucide-react";
import { useTheme } from "../../contexts/ThemeContext";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const nextTheme = theme === "dark" ? "claro" : "oscuro";

  return (
    <button className="icon-button theme-toggle" type="button" onClick={toggleTheme} aria-label={`Cambiar a modo ${nextTheme}`} title={`Cambiar a modo ${nextTheme}`}>
      {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}
