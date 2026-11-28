export type SocialUser = {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
};

export type Relationship = {
  followers: number;
  following: number;
  isFollowing: boolean;
};

export type SocialPost = {
  id: string;
  content: string;
  createdAt: string;
  author: SocialUser;
  _count: { comments: number };
};

export type SocialComment = {
  id: string;
  content: string;
  createdAt: string;
  author: SocialUser;
};

export type GuestbookEntry = {
  id: string;
  content: string;
  createdAt: string;
  author: SocialUser;
};

export type SocialPage<T> = {
  page: number;
  pageSize: number;
  total: number;
  [key: string]: T[] | number;
};
