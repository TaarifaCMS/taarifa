// AUTO-GENERATED FILE FROM MODULAR OPENAPI SPECS. DO NOT EDIT MANUALLY.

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

