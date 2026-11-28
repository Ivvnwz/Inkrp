import type { DiscoveryFilters, DiscoveryPage, DiscoveryProfile } from "../types/discovery";

async function readError(response: Response) {
  const body = await response.json().catch(() => null) as { error?: string } | null;
  return body?.error ?? `Request failed (${response.status}).`;
}

export async function fetchDiscoveryProfiles(
  filters: DiscoveryFilters,
  signal?: AbortSignal,
): Promise<DiscoveryPage> {
  const params = new URLSearchParams();
  if (filters.query) params.set("q", filters.query);
  if (filters.interests?.length) params.set("interests", filters.interests.join(","));
  params.set("sort", filters.sort ?? "recent");
  params.set("page", String(filters.page ?? 1));
  params.set("pageSize", String(filters.pageSize ?? 9));

  const response = await fetch(`/api/users/discover?${params}`, {
    credentials: "include",
    signal,
  });
  if (!response.ok) throw new Error(await readError(response));
  return response.json() as Promise<DiscoveryPage>;
}

export async function fetchRecommendedProfiles(
  limit = 6,
  signal?: AbortSignal,
): Promise<DiscoveryProfile[]> {
  const response = await fetch(`/api/users/recommended?limit=${limit}`, {
    credentials: "include",
    signal,
  });
  if (!response.ok) throw new Error(await readError(response));
  const data = await response.json() as { profiles: DiscoveryProfile[] };
  return data.profiles;
}
