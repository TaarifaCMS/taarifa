// AUTO-GENERATED FILE FROM MODULAR OPENAPI SPECS. DO NOT EDIT MANUALLY.

export interface MediaFileDto {
  id: string;
  filename: string;
  category: string;
  storageGroup: string;
  url: string;
  ext: string;
  size: number;
  sizeFormatted: string;
  updatedAt: string;
}

export interface BannerDto {
  id: number;
  name: string;
  position: string;
  banner_type: 'image' | 'html';
  image_url: string;
  click_url: string;
  custom_html: string;
  max_width: number;
  max_height: number;
  state: number;
  ordering: number;
}

export interface CreateBannerRequest {
  name: string;
  position: string;
  banner_type?: 'image' | 'html';
  image_url?: string;
  click_url?: string;
  custom_html?: string;
  max_width?: number;
  max_height?: number;
  state?: number;
  ordering?: number;
}

export interface PollOptionInput any

export interface CreatePollRequest {
  scope?: 'general' | 'article';
  article_id?: number;
  title: string;
  alias?: string;
  description?: string;
  language?: string;
  position?: string;
  access_mode?: 'all' | 'auth_only';
  allow_multiple?: '0' | '1';
  allow_revote?: '0' | '1';
  results_visibility?: 'always' | 'after_vote' | 'after_close';
  state?: '0' | '1';
  is_closed?: '0' | '1';
  closes_at?: string;
  ordering?: number;
  meta_title?: string;
  meta_description?: string;
  meta_keywords?: string;
  options: PollOptionInput[];
}

export interface UpdatePollRequest {
  scope?: 'general' | 'article';
  article_id?: number;
  title?: string;
  alias?: string;
  description?: string;
  language?: string;
  position?: string;
  access_mode?: 'all' | 'auth_only';
  allow_multiple?: '0' | '1';
  allow_revote?: '0' | '1';
  results_visibility?: 'always' | 'after_vote' | 'after_close';
  state?: '0' | '1';
  is_closed?: '0' | '1';
  closes_at?: string;
  ordering?: number;
  meta_title?: string;
  meta_description?: string;
  meta_keywords?: string;
  options?: PollOptionInput[];
}

export interface TogglePollClosedRequest {
  is_closed: '0' | '1';
}

export interface VotePollRequest {
  option_ids: number[];
}

