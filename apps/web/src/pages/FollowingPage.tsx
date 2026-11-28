import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Send } from "lucide-react";
import { PostCard } from "../components/social/PostCard";
import { createPost, fetchFollowingFeed } from "../services/social";
import type { SocialPost } from "../types/social";

const pageSize = 20;

export function FollowingPage() {
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetchFollowingFeed(1, controller.signal)
      .then((result) => {
        setPosts(result.posts);
        setTotal(result.total);
        setPage(1);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setLoadError(cause instanceof Error ? cause.message : "No se pudo cargar el feed.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  async function submitPost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || busy) return;
    setBusy(true);
    setError("");
    try {
      const { post } = await createPost(content);
      setPosts((current) => [post, ...current].slice(0, pageSize));
      setPage(1);
      setTotal((count) => count + 1);
      setDraft("");
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "No se pudo publicar.");
    } finally {
      setBusy(false);
    }
  }

  async function loadMore() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const nextPage = page + 1;
      const result = await fetchFollowingFeed(nextPage);
      setPosts((current) => [...current, ...result.posts]);
      setPage(nextPage);
      setTotal(result.total);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "No se pudo cargar el feed.");
    } finally {
      setBusy(false);
    }
  }

  function removePost(postId: string) {
    setPosts((current) => current.filter(({ id }) => id !== postId));
    setTotal((count) => Math.max(0, count - 1));
  }

  return (
    <div className="page social-page">
      <header className="page-header">
        <div><p className="eyebrow">Tu círculo</p><h1>Siguiendo</h1></div>
      </header>

      <form className="post-composer" onSubmit={(event) => void submitPost(event)}>
        <label htmlFor="post-content">Comparte algo con tu comunidad</label>
        <textarea
          id="post-content"
          value={draft}
          maxLength={1000}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="¿Qué tienes en mente?"
        />
        <div className="post-composer-footer">
          <span>{draft.length}/1000</span>
          <button className="primary-button" disabled={!draft.trim() || busy}>
            <Send size={15} /> Publicar
          </button>
        </div>
      </form>

      {error && <div className="social-error" role="alert">{error}</div>}
      {loading ? (
        <div className="empty-state" role="status">Cargando publicaciones...</div>
      ) : posts.length ? (
        <section className="social-feed" aria-label="Publicaciones de personas que sigues">
          {posts.map((post) => <PostCard key={post.id} post={post} onDeleted={removePost} />)}
        </section>
      ) : loadError ? (
        <div className="empty-state social-load-error" role="alert">{loadError}</div>
      ) : (
        <div className="empty-state social-empty">
          <div>
            <h2>Tu feed empieza con una conexión</h2>
            <p>Sigue perfiles para ver sus publicaciones aquí, o comparte tu primera idea.</p>
            <Link className="secondary-button" to="/explore">Explorar perfiles</Link>
          </div>
        </div>
      )}

      {!loading && posts.length < total && (
        <div className="social-load-more">
          <button className="secondary-button" onClick={() => void loadMore()} disabled={busy}>Cargar más</button>
        </div>
      )}
      {!loading && posts.length > 0 && posts.length >= total && (
        <p className="social-muted social-end-note">No hay más publicaciones por ahora.</p>
      )}
      {busy && <span className="sr-only" role="status">Procesando...</span>}
    </div>
  );
}
