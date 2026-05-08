export interface Link {
  id: string;
  url: string;
  originalUrl?: string;
  status: 'ok' | 'dead' | 'unknown';
  title: string;
  description: string;
  domain: string;
  platform?: string;
  platformIcon?: string;
  image?: string;
  favicon?: string;
  createdAt: string;
  lastCheckedAt?: string;
  pinned?: boolean;
  state?: 'unread' | 'archived';
  tags?: string[];
  author?: string;
  ignored?: boolean;
  collectionId?: string;
}

export interface Collection {
  id: string;
  name: string;
  color?: string;
  sortOrder?: number;
  createdAt: string;
}
