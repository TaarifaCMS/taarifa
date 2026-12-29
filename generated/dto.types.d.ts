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

