import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { MessageCircle, Send, Trash2 } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import {
  createComment,
  deleteComment,
  deletePost,
  fetchComments,
} from "../../services/social";
import type { SocialComment, SocialPost } from "../../types/social";
import { safeExternalUrl } from "../../utils/url";

type PostCardProps = {
  post: SocialPost;
  onDeleted?: (postId: string) => void;
};

function initials(displayName: string) {
  return displayName.split(/\s+/).slice(0, 2).map((part) => part[0] ?? "").join("").toUpperCase();
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function PostCard({ post, onDeleted }: PostCardProps) {
  const { user } = useAuth();
  const [comments, setComments] = useState<SocialComment[] | null>(null);
  const [commentCount, setCommentCount] = useState(post._count.comments);
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isAuthor = user?.id === post.author.id;
  const authorAvatarUrl = safeExternalUrl(post.author.avatarUrl);

  async function toggleComments() {
    setError("");
    if (expanded) {
      setExpanded(false);
      return;
    }
    if (comments === null) {
      setBusy(true);
      try {
        const result = await fetchComments(post.id);
        setComments(result.comments);
        setCommentCount(result.total);
      } catch (cause: unknown) {
        setError(cause instanceof Error ? cause.message : "No se pudieron cargar los comentarios.");
        setBusy(false);
        return;
      }
      setBusy(false);
    }
    setExpanded(true);
  }

  async function submitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || busy) return;
    setBusy(true);
    setError("");
    try {
      const { comment } = await createComment(post.id, content);
      setComments((current) => [...(current ?? []), comment]);
      setCommentCount((count) => count + 1);
      setDraft("");
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "No se pudo publicar el comentario.");
    } finally {
      setBusy(false);
    }
  }

  async function removePost() {
    if (!window.confirm("¿Eliminar esta publicación?")) return;
    setBusy(true);
    setError("");
    try {
      await deletePost(post.id);
      onDeleted?.(post.id);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "No se pudo eliminar la publicación.");
    } finally {
      setBusy(false);
    }
  }

  async function removeComment(commentId: string) {
    setError("");
    try {
      await deleteComment(post.id, commentId);
      setComments((current) => (current ?? []).filter(({ id }) => id !== commentId));
      setCommentCount((count) => Math.max(0, count - 1));
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "No se pudo eliminar el comentario.");
    }
  }

  return (
    <article className="social-post">
      <header className="social-post-header">
        <Link className="social-avatar" to={`/profile/${post.author.username}`} aria-label={`Perfil de ${post.author.displayName}`}>
          {authorAvatarUrl
            ? <img src={authorAvatarUrl} alt="" />
            : <span>{initials(post.author.displayName)}</span>}
        </Link>
        <div className="social-post-author">
          <Link to={`/profile/${post.author.username}`}>{post.author.displayName}</Link>
          <span>@{post.author.username} · {formatDate(post.createdAt)}</span>
        </div>
        {isAuthor && (
          <button className="icon-button social-delete" onClick={() => void removePost()} disabled={busy} aria-label="Eliminar publicación">
            <Trash2 size={16} />
          </button>
        )}
      </header>
      <p className="social-post-content">{post.content}</p>
      <div className="social-post-actions">
        <button className="social-action" onClick={() => void toggleComments()} disabled={busy}>
          <MessageCircle size={16} />
          {busy && comments === null ? "Cargando..." : `${commentCount} comentarios`}
        </button>
      </div>
      {error && <p className="social-error" role="alert">{error}</p>}
      {expanded && (
        <section className="social-comments" aria-label="Comentarios">
          {comments?.map((comment) => {
            const canDelete = user?.id === comment.author.id || isAuthor;
            return (
              <article className="social-comment" key={comment.id}>
                <div>
                  <Link to={`/profile/${comment.author.username}`}>{comment.author.displayName}</Link>
                  <p>{comment.content}</p>
                  <time dateTime={comment.createdAt}>{formatDate(comment.createdAt)}</time>
                </div>
                {canDelete && (
                  <button className="icon-button" onClick={() => void removeComment(comment.id)} aria-label="Eliminar comentario">
                    <Trash2 size={14} />
                  </button>
                )}
              </article>
            );
          })}
          {comments?.length === 0 && <p className="social-muted">Todavía no hay comentarios.</p>}
          <form className="social-inline-form" onSubmit={(event) => void submitComment(event)}>
            <input
              aria-label="Escribe un comentario"
              maxLength={500}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Escribe un comentario..."
            />
            <button className="primary-button" disabled={!draft.trim() || busy} aria-label="Publicar comentario">
              <Send size={15} />
            </button>
          </form>
        </section>
      )}
    </article>
  );
}
