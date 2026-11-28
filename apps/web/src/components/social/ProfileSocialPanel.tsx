import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { UserRoundPlus, UserRoundCheck, Send, Trash2 } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import {
  changeFollow,
  createGuestbookEntry,
  deleteGuestbookEntry,
  fetchGuestbook,
  fetchRelationship,
  fetchUserPosts,
} from "../../services/social";
import type { GuestbookEntry, Relationship, SocialPost } from "../../types/social";
import { PostCard } from "./PostCard";

type ProfileSocialPanelProps = {
  username: string;
  profileOwnerId: string;
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function ProfileSocialPanel({ username, profileOwnerId }: ProfileSocialPanelProps) {
  const { user } = useAuth();
  const [relationship, setRelationship] = useState<Relationship | null>(null);
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [entries, setEntries] = useState<GuestbookEntry[]>([]);
  const [totalEntries, setTotalEntries] = useState(0);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const isOwner = user?.id === profileOwnerId;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setLoadError("");
    setRelationship(null);
    setPosts([]);
    setEntries([]);
    setTotalEntries(0);
    Promise.all([
      fetchRelationship(username, controller.signal),
      fetchUserPosts(username, controller.signal),
      fetchGuestbook(username, controller.signal),
    ])
      .then(([nextRelationship, postResult, guestbookResult]) => {
        setRelationship(nextRelationship);
        setPosts(postResult.posts);
        setEntries(guestbookResult.entries);
        setTotalEntries(guestbookResult.total);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError(cause instanceof Error ? cause.message : "No se pudieron cargar las interacciones del perfil.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [username]);

  async function toggleFollow() {
    if (!relationship || busy) return;
    setBusy(true);
    setError("");
    try {
      setRelationship(await changeFollow(username, !relationship.isFollowing));
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "No se pudo actualizar el seguimiento.");
    } finally {
      setBusy(false);
    }
  }

  async function submitGuestbook(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || busy) return;
    setBusy(true);
    setError("");
    try {
      const { entry } = await createGuestbookEntry(username, content);
      setEntries((current) => [entry, ...current]);
      setTotalEntries((count) => count + 1);
      setDraft("");
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "No se pudo firmar el libro de visitas.");
    } finally {
      setBusy(false);
    }
  }

  async function removeEntry(entryId: string) {
    setError("");
    try {
      await deleteGuestbookEntry(entryId);
      setEntries((current) => current.filter(({ id }) => id !== entryId));
      setTotalEntries((count) => Math.max(0, count - 1));
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "No se pudo eliminar la entrada.");
    }
  }

  function removePost(postId: string) {
    setPosts((current) => current.filter(({ id }) => id !== postId));
  }

  return (
    <div className="profile-social">
      {relationship && (
        <section className="relationship-bar" aria-label="Conexiones del perfil">
          {!isOwner && (
            <button className={relationship.isFollowing ? "secondary-button" : "primary-button"} onClick={() => void toggleFollow()} disabled={busy}>
              {relationship.isFollowing ? <UserRoundCheck size={16} /> : <UserRoundPlus size={16} />}
              {relationship.isFollowing ? "Siguiendo" : "Seguir"}
            </button>
          )}
          <div className="relationship-counts">
            <Link to={`/profile/${encodeURIComponent(username)}/followers`}><strong>{relationship.followers}</strong> seguidores</Link>
            <Link to={`/profile/${encodeURIComponent(username)}/following`}><strong>{relationship.following}</strong> siguiendo</Link>
          </div>
        </section>
      )}

      {(loadError || error) && <p className="social-error" role="alert">{loadError || error}</p>}

      {!loadError && <section className="social-section">
        <header className="social-section-heading">
          <div><p className="eyebrow">Lo que comparte</p><h2>Publicaciones</h2></div>
          <span>{posts.length}</span>
        </header>
        {loading ? (
          <p className="social-muted">Cargando publicaciones...</p>
        ) : posts.length ? (
          <div className="social-feed">
            {posts.map((post) => <PostCard key={post.id} post={post} onDeleted={removePost} />)}
          </div>
        ) : (
          <p className="social-muted">Todavía no hay publicaciones.</p>
        )}
      </section>}

      {!loadError && <section className="social-section">
        <header className="social-section-heading">
          <div><p className="eyebrow">Deja un saludo</p><h2>Libro de visitas</h2></div>
          <span>{totalEntries}</span>
        </header>
        {!isOwner && (
          <form className="guestbook-form" onSubmit={(event) => void submitGuestbook(event)}>
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={500}
              placeholder="Escribe algo amable..."
              aria-label="Mensaje para el libro de visitas"
            />
            <div className="post-composer-footer">
              <span>{draft.length}/500</span>
              <button className="primary-button" disabled={!draft.trim() || busy}>
                <Send size={15} /> Firmar
              </button>
            </div>
          </form>
        )}
        {loading ? (
          <p className="social-muted">Cargando libro de visitas...</p>
        ) : entries.length ? (
          <div className="guestbook-list">
            {entries.map((entry) => (
              <article className="guestbook-entry" key={entry.id}>
                <div>
                  <Link to={`/profile/${entry.author.username}`}>{entry.author.displayName}</Link>
                  <time dateTime={entry.createdAt}>{formatDate(entry.createdAt)}</time>
                  <p>{entry.content}</p>
                </div>
                {(user?.id === entry.author.id || isOwner) && (
                  <button className="icon-button" onClick={() => void removeEntry(entry.id)} aria-label="Eliminar entrada">
                    <Trash2 size={15} />
                  </button>
                )}
              </article>
            ))}
          </div>
        ) : (
          <p className="social-muted">{isOwner ? "Tu libro de visitas está esperando el primer saludo." : "Todavía no hay mensajes."}</p>
        )}
      </section>}
    </div>
  );
}
