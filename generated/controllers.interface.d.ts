// AUTO-GENERATED FILE FROM MODULAR OPENAPI SPECS. DO NOT EDIT MANUALLY.
import { Request, Response, NextFunction } from 'express';

export interface BannersControllerInterface {
  listBanners(req: Request<any, BannerDto[], any>, res: Response<BannerDto[]>, next: NextFunction): Promise<any>;

  createBanner(req: Request<any, BannerDto, CreateBannerRequest>, res: Response<BannerDto>, next: NextFunction): Promise<any>;

  updateBanner(req: Request<any, BannerDto, CreateBannerRequest>, res: Response<BannerDto>, next: NextFunction): Promise<any>;

  toggleBannerState(req: Request<any, BannerDto, {
  state: '0' | '1';
}>, res: Response<BannerDto>, next: NextFunction): Promise<any>;

  deleteBanner(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

}

