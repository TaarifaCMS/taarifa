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

export interface ArticleDto {
  id: number;
  title: string;
  alias: string;
  introtext: string;
  fulltext?: string;
  state: number;
  catid: number;
  rubric?: string;
  created: string;
  publish_up?: string;
  publish_down?: string;
  created_by_alias?: string;
  hits: number;
  images?: string;
  language?: string;
  featured?: '0' | '1';
  issue_id?: number;
  allow_comments?: '0' | '1';
  meta_title?: string;
  meta_description?: string;
  meta_keywords?: string;
}

export interface CreateArticleRequest {
  title: string;
  alias?: string;
  introtext: string;
  fulltext?: string;
  catid: number;
  state?: '-2' | '0' | '1';
  publish_up?: string;
  publish_down?: string;
  created_by_alias?: string;
  images?: string;
  language?: string;
  featured?: '0' | '1';
  issue_id?: number;
  allow_comments?: '0' | '1';
  meta_title?: string;
  meta_description?: string;
  meta_keywords?: string;
}

export interface ArticleListResponse {
  items: ArticleDto[];
  total: number;
  page: number;
  limit: number;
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

export interface CommentDto {
  id: number;
  article_id: number;
  article_title?: string;
  article_alias?: string;
  author_name: string;
  author_email?: string;
  body: string;
  state: number;
  created: string;
}

export interface CreateCommentRequest {
  article_id: number;
  body: string;
}

export interface PositionModuleDto {
  id: number;
  code: string;
  title: string;
  position: string;
  ordering: number;
  items_limit: number;
  state: '0' | '1';
}

export interface UpdatePositionModuleRequest {
  title: string;
  position: string;
  ordering: number;
  items_limit: number;
  state: '0' | '1';
}

export interface IssueDto {
  id: number;
  number: string;
  title: string;
  published_date: string;
  period_type?: 'daily' | 'weekly' | 'monthly' | 'yearly' | 'special';
  is_current: boolean;
  state: number;
  articles_count?: number;
}

export interface CreateIssueRequest {
  number: string;
  title?: string;
  published_date?: string;
  period_type?: 'daily' | 'weekly' | 'monthly' | 'yearly' | 'special';
  is_current?: boolean;
}

export interface MenuTypeDto {
  id: number;
  menutype: string;
  title: string;
  description?: string;
  position?: string;
  ordering?: number;
  items_count?: number;
  show_home?: number;
  show_articles?: number;
  show_subcategories?: number;
}

export interface CreateMenuTypeRequest {
  menutype: string;
  title: string;
  description?: string;
  position?: string;
  ordering?: number;
  show_home?: number;
  show_articles?: number;
  show_subcategories?: number;
}

export interface UpdateMenuTypeRequest {
  menutype?: string;
  title: string;
  description?: string;
  position?: string;
  ordering?: number;
  show_home?: number;
  show_articles?: number;
  show_subcategories?: number;
}

export interface MenuItemDto {
  id: number;
  menutype: string;
  title: string;
  alias?: string;
  link?: string;
  type: string;
  target_id?: number;
  parent_id: number;
  level?: number;
  depth?: number;
  ordering: number;
  published: number;
  browser_nav?: number;
  icon?: string;
  language?: string;
}

export interface CreateMenuItemRequest {
  menutype: string;
  title: string;
  alias?: string;
  link?: string;
  type: string;
  target_id?: number;
  parent_id?: number;
  ordering?: number;
  published?: number;
  browser_nav?: number;
  icon?: string;
  language?: string;
}

export interface UpdateMenuItemRequest {
  menutype?: string;
  title?: string;
  alias?: string;
  link?: string;
  type?: string;
  target_id?: number;
  parent_id?: number;
  ordering?: number;
  published?: number;
  browser_nav?: number;
  icon?: string;
  language?: string;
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

