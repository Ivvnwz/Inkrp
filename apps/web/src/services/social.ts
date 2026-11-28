import type {
  GuestbookEntry,
  Relationship,
  SocialComment,
  SocialPage,
  SocialPost,
  SocialUser,
} from "../types/social";

type ApiError = { error?: string };

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    credentials: "include",
    ...options,
  });
  const body = response.status === 204
    ? undefined
    : await response.json().catch(() => undefined) as (ApiError & T) | undefined;
  if (!response.ok) {
    throw new Error(body?.error ?? `La solicitud falló (${response.status}).`);
  }
  return body as T;
}

function jsonBody(value: unknown): Pick<RequestInit, "headers" | "body"> {
  return {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(value),
  };
}

export function fetchRelationship(username: string, signal?: AbortSignal) {
  return request<Relationship>(`/api/users/${encodeURIComponent(username)}/relationship`, { signal });
}

export function changeFollow(username: string, following: boolean) {
  return request<Relationship>(`/api/users/${encodeURIComponent(username)}/follow`, {
    method: following ? "POST" : "DELETE",
  });
}

export function fetchFollowList(username: string, relation: "followers" | "following", page = 1, signal?: AbortSignal) {
  return request<SocialPage<SocialUser> & { users: SocialUser[] }>(
    `/api/users/${encodeURIComponent(username)}/${relation}?page=${page}`,
    { signal },
  );
}

export function fetchFollowingFeed(page = 1, signal?: AbortSignal) {
  return request<SocialPage<SocialPost> & { posts: SocialPost[] }>(
    `/api/posts/following?page=${page}`,
    { signal },
  );
}

export function fetchUserPosts(username: string, signal?: AbortSignal) {
  return request<SocialPage<SocialPost> & { posts: SocialPost[] }>(
    `/api/users/${encodeURIComponent(username)}/posts`,
    { signal },
  );
}

export function createPost(content: string) {
  return request<{ post: SocialPost }>("/api/posts", {
    method: "POST",
    ...jsonBody({ content }),
  });
}

export function deletePost(postId: string) {
  return request<void>(`/api/posts/${encodeURIComponent(postId)}`, { method: "DELETE" });
}

export function fetchComments(postId: string, signal?: AbortSignal) {
  return request<SocialPage<SocialComment> & { comments: SocialComment[] }>(
    `/api/posts/${encodeURIComponent(postId)}/comments`,
    { signal },
  );
}

export function createComment(postId: string, content: string) {
  return request<{ comment: SocialComment }>(
    `/api/posts/${encodeURIComponent(postId)}/comments`,
    { method: "POST", ...jsonBody({ content }) },
  );
}

export function deleteComment(postId: string, commentId: string) {
  return request<void>(
    `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
    { method: "DELETE" },
  );
}

export function fetchGuestbook(username: string, signal?: AbortSignal) {
  return request<SocialPage<GuestbookEntry> & { entries: GuestbookEntry[] }>(
    `/api/users/${encodeURIComponent(username)}/guestbook`,
    { signal },
  );
}

export function createGuestbookEntry(username: string, content: string) {
  return request<{ entry: GuestbookEntry }>(
    `/api/users/${encodeURIComponent(username)}/guestbook`,
    { method: "POST", ...jsonBody({ content }) },
  );
}

export function deleteGuestbookEntry(entryId: string) {
  return request<void>(`/api/guestbook/${encodeURIComponent(entryId)}`, { method: "DELETE" });
}
