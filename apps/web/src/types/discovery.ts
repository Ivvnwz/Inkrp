export type DiscoveryProfile = {
  id: string;
  username: string;
  displayName: string;
  bio: string | null;
  avatarUrl: string | null;
  coverUrl: string | null;
  followers: number;
  interests: string[];
  compatibility: number | null;
  sharedInterests: string[];
  isNew: boolean;
  profilePreview: {
    background: string | null;
    backgroundImageUrl: string | null;
    layoutMode: "columns" | "freeform";
    columns: 1 | 2 | 3;
    featuredBlock: {
      type: string;
      title: string | null;
      text: string | null;
      imageUrl: string | null;
    } | null;
  } | null;
};

export type DiscoveryPage = {
  profiles: DiscoveryProfile[];
  page: number;
  pageSize: number;
  total: number;
  truncated: boolean;
};

export type DiscoveryFilters = {
  query?: string;
  interests?: string[];
  sort?: "recent" | "followers" | "compatibility" | "random";
  page?: number;
  pageSize?: number;
};
