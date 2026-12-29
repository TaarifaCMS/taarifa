// AUTO-GENERATED FILE FROM MODULAR OPENAPI SPECS. DO NOT EDIT MANUALLY.
import { Request, Response, NextFunction } from 'express';

export interface MediaControllerInterface {
  listMediaFiles(req: Request<any, MediaFileDto[], any>, res: Response<MediaFileDto[]>, next: NextFunction): Promise<any>;

  deleteMediaFile(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

}

export interface BannersControllerInterface {
  listBanners(req: Request<any, BannerDto[], any>, res: Response<BannerDto[]>, next: NextFunction): Promise<any>;

  createBanner(req: Request<any, BannerDto, CreateBannerRequest>, res: Response<BannerDto>, next: NextFunction): Promise<any>;

  updateBanner(req: Request<any, BannerDto, CreateBannerRequest>, res: Response<BannerDto>, next: NextFunction): Promise<any>;

  toggleBannerState(req: Request<any, BannerDto, {
  state: '0' | '1';
}>, res: Response<BannerDto>, next: NextFunction): Promise<any>;

  deleteBanner(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

}

export interface StatsControllerInterface {
  getStatsOverview(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  exportStatsReport(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  trackPageDuration(req: Request<any, any, {
  view_id: number;
  duration_sec: number;
  page_title?: string;
}>, res: Response<any>, next: NextFunction): Promise<any>;

  trackShareEvent(req: Request<any, any, {
  article_id: number;
  network?: string;
}>, res: Response<any>, next: NextFunction): Promise<any>;

}

