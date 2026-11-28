export type ProfileBlock = {
  id?: string;
  type: string;
  position: number;
  visible: boolean;
  config: Record<string, unknown>;
};

export type ProfileTheme = Record<string, unknown>;

export type Interest = {
  id: string;
  name: string;
  slug: string;
};

export type ProfileData = {
  user: {
    id: string;
    email?: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    coverUrl: string | null;
    bio: string | null;
  };
  profile: {
    id?: string;
    theme: ProfileTheme;
    isPrivate: boolean;
    blocks: ProfileBlock[];
  };
  interests: Interest[];
};
