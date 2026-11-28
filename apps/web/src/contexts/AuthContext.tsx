import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type AuthUser = {
  id: string;
  email: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  bio: string | null;
};

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  authError: string;
  retryAuthCheck: () => void;
  login: (identifier: string, password: string) => Promise<{ error?: string }>;
  register: (input: { email: string; username: string; displayName: string; password: string }) => Promise<{ error?: string }>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState("");
  const [checkVersion, setCheckVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setAuthError("");
    fetch("/api/auth/me", { credentials: "include", signal: controller.signal })
      .then(async (response) => {
        if (response.status === 401) return null;
        const data = await response.json() as { user?: AuthUser; error?: string };
        if (!response.ok) throw new Error(data.error ?? "No se pudo verificar la sesión.");
        if (!data.user) throw new Error("La respuesta de sesión no contiene un usuario.");
        return data;
      })
      .then((data: { user?: AuthUser } | null) => setUser(data?.user ?? null))
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setUser(null);
          setAuthError(cause instanceof Error ? cause.message : "No se pudo conectar con la API.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [checkVersion]);

  function retryAuthCheck() {
    setCheckVersion((version) => version + 1);
  }

  async function login(identifier: string, password: string) {
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ identifier, password }),
      });
      const data = await response.json() as { user?: AuthUser; error?: string };
      if (!response.ok) return { error: data.error ?? "No se pudo iniciar sesión." };
      if (!data.user) return { error: "La respuesta de inicio de sesión no contiene un usuario." };
      setAuthError("");
      setUser(data.user);
      return {};
    } catch (cause: unknown) {
      return { error: cause instanceof Error ? cause.message : "No se pudo conectar con la API." };
    }
  }

  async function register(input: { email: string; username: string; displayName: string; password: string }) {
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(input),
      });
      const data = await response.json() as { user?: AuthUser; error?: string };
      if (!response.ok) return { error: data.error ?? "No se pudo crear la cuenta." };
      if (!data.user) return { error: "La respuesta de registro no contiene un usuario." };
      setAuthError("");
      setUser(data.user);
      return {};
    } catch (cause: unknown) {
      return { error: cause instanceof Error ? cause.message : "No se pudo conectar con la API." };
    }
  }

  async function logout() {
    const response = await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    if (!response.ok) {
      const data = await response.json().catch(() => ({})) as { error?: string };
      throw new Error(data.error ?? "No se pudo cerrar la sesión.");
    }
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, authError, retryAuthCheck, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
