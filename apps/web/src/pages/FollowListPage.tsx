import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { fetchFollowList } from "../services/social";
import type { SocialUser } from "../types/social";
import { safeExternalUrl } from "../utils/url";

export function FollowListPage({ relation }: { relation: "followers" | "following" }) {
  const { username = "" } = useParams();
  const [users, setUsers] = useState<SocialUser[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setLoadError("");
    fetchFollowList(username, relation, 1, controller.signal)
      .then((result) => {
        setUsers(result.users);
        setTotal(result.total);
        setPage(1);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setLoadError(cause instanceof Error ? cause.message : "No se pudo cargar la lista.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [username, relation]);

  async function loadMore() {
    const nextPage = page + 1;
    setError("");
    try {
      const result = await fetchFollowList(username, relation, nextPage);
      setUsers((current) => [...current, ...result.users]);
      setPage(nextPage);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "No se pudo cargar la lista.");
    }
  }

  const title = relation === "followers" ? "Seguidores" : "Siguiendo";

  return (
    <div className="page social-page">
      <header className="page-header">
        <div>
          <p className="eyebrow">@{username}</p>
          <h1>{title}</h1>
        </div>
        <Link className="secondary-button" to={`/profile/${encodeURIComponent(username)}`}><ArrowLeft size={15} /> Perfil</Link>
      </header>
      {error && <div className="social-error" role="alert">{error}</div>}
      {loading ? (
        <div className="empty-state" role="status">Cargando personas...</div>
      ) : loadError ? (
        <div className="empty-state social-load-error" role="alert">{loadError}</div>
      ) : users.length ? (
        <section className="follow-user-list" aria-label={title}>
          {users.map((person) => (
            <Link className="follow-user-row" key={person.id} to={`/profile/${person.username}`}>
              {safeExternalUrl(person.avatarUrl)
                ? <img src={safeExternalUrl(person.avatarUrl)} alt="" />
                : <span className="social-avatar-fallback">{person.displayName.slice(0, 1).toUpperCase()}</span>}
              <span><strong>{person.displayName}</strong><small>@{person.username}</small></span>
            </Link>
          ))}
        </section>
      ) : (
        <div className="empty-state">Todavía no hay personas en esta lista.</div>
      )}
      {!loading && users.length < total && (
        <div className="social-load-more"><button className="secondary-button" onClick={() => void loadMore()}>Cargar más</button></div>
      )}
    </div>
  );
}
