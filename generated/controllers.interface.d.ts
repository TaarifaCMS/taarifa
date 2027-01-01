// AUTO-GENERATED FILE FROM MODULAR OPENAPI SPECS. DO NOT EDIT MANUALLY.
import { Request, Response, NextFunction } from 'express';

export interface AuthControllerInterface {
  registerReader(req: Request<any, any, {
  name?: string;
  email?: string;
  phone?: string;
  password: string;
}>, res: Response<any>, next: NextFunction): Promise<any>;

  loginReader(req: Request<any, any, {
  email?: string;
  phone?: string;
  password: string;
}>, res: Response<any>, next: NextFunction): Promise<any>;

  logoutReader(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  listUsers(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  patchUserRole(req: Request<any, any, Record<string, any>>, res: Response<any>, next: NextFunction): Promise<any>;

  updateUserRole(req: Request<any, any, Record<string, any>>, res: Response<any>, next: NextFunction): Promise<any>;

  deleteUser(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  forgotPassword(req: Request<any, any, {
  login: string;
}>, res: Response<any>, next: NextFunction): Promise<any>;

  resetPassword(req: Request<any, any, {
  token: string;
  password: string;
}>, res: Response<any>, next: NextFunction): Promise<any>;

  updateProfile(req: Request<any, any, Record<string, any>>, res: Response<any>, next: NextFunction): Promise<any>;

  verifyProfileContact(req: Request<any, any, Record<string, any>>, res: Response<any>, next: NextFunction): Promise<any>;

  uploadProfileAvatar(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

}

export interface CategoriesControllerInterface {
  listCategories(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  createCategory(req: Request<any, any, {
  title: string;
  alias?: string;
  parent_id?: number;
  language?: string;
  extension?: string;
  icon?: string;
  ordering?: number;
  published?: number;
  intro_text?: string;
  description?: string;
  meta_title?: string;
  metadesc?: string;
  metakey?: string;
  meta_description?: string;
  meta_keywords?: string;
}>, res: Response<any>, next: NextFunction): Promise<any>;

  updateCategory(req: Request<any, any, Record<string, any>>, res: Response<any>, next: NextFunction): Promise<any>;

  deleteCategory(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  deleteCategoryTranslation(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  publishCategoryTranslation(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

}

export interface MediaControllerInterface {
  listMediaFiles(req: Request<any, MediaFileDto[], any>, res: Response<MediaFileDto[]>, next: NextFunction): Promise<any>;

  deleteMediaFile(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

}

export interface SettingsControllerInterface {
  getSiteSettings(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  updateSiteSettings(req: Request<any, any, Record<string, any>>, res: Response<any>, next: NextFunction): Promise<any>;

  sendTestEmail(req: Request<any, any, {
  to?: string;
}>, res: Response<any>, next: NextFunction): Promise<any>;

}

export interface ThemesControllerInterface {
  activateTheme(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  getThemeFile(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  saveThemeFile(req: Request<any, any, {
  filePath: string;
  content: string;
}>, res: Response<any>, next: NextFunction): Promise<any>;

  cloneTheme(req: Request<any, any, {
  sourceTheme: string;
  targetTheme: string;
}>, res: Response<any>, next: NextFunction): Promise<any>;

  exportThemeZip(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  importThemeZip(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

}

export interface AI SEOControllerInterface {
  getAiSeoAudit(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  generateHomepageSeoByAi(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  generateArticleSeoByAi(req: Request<any, any, Record<string, any>>, res: Response<any>, next: NextFunction): Promise<any>;

  generateCategorySeoByAi(req: Request<any, any, Record<string, any>>, res: Response<any>, next: NextFunction): Promise<any>;

  generatePollSeoByAi(req: Request<any, any, Record<string, any>>, res: Response<any>, next: NextFunction): Promise<any>;

  batchGenerateSeoByAi(req: Request<any, any, {
  items: Record<string, any>[];
}>, res: Response<any>, next: NextFunction): Promise<any>;

}

export interface AIControllerInterface {
  getAiTranslatorSettings(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  updateAiTranslatorSettings(req: Request<any, any, Record<string, any>>, res: Response<any>, next: NextFunction): Promise<any>;

  testAiTranslatorConnection(req: Request<any, any, Record<string, any>>, res: Response<any>, next: NextFunction): Promise<any>;

  listAiProviderModels(req: Request<any, any, Record<string, any>>, res: Response<any>, next: NextFunction): Promise<any>;

  listAiTranslationJobs(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  clearCompletedAiJobs(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  cancelAiTranslationJob(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  retryAiTranslationJob(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  listUntranslatedContent(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  translateArticleByAi(req: Request<any, any, {
  target_languages: string[];
  force_overwrite?: boolean;
  async?: boolean;
}>, res: Response<any>, next: NextFunction): Promise<any>;

  publishArticleTranslation(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  translateCategoryByAi(req: Request<any, any, {
  target_languages: string[];
  force_overwrite?: boolean;
  async?: boolean;
}>, res: Response<any>, next: NextFunction): Promise<any>;

  translateMenuItemByAi(req: Request<any, any, {
  target_languages: string[];
  force_overwrite?: boolean;
  async?: boolean;
}>, res: Response<any>, next: NextFunction): Promise<any>;

  translatePollByAi(req: Request<any, any, {
  target_languages: string[];
  force_overwrite?: boolean;
  async?: boolean;
}>, res: Response<any>, next: NextFunction): Promise<any>;

}

export interface ArticlesControllerInterface {
  listArticles(req: Request<any, ArticleListResponse, any>, res: Response<ArticleListResponse>, next: NextFunction): Promise<any>;

  createArticle(req: Request<any, ArticleDto, CreateArticleRequest>, res: Response<ArticleDto>, next: NextFunction): Promise<any>;

  getArticleById(req: Request<any, ArticleDto, any>, res: Response<ArticleDto>, next: NextFunction): Promise<any>;

  updateArticle(req: Request<any, ArticleDto, CreateArticleRequest>, res: Response<ArticleDto>, next: NextFunction): Promise<any>;

  deleteArticle(req: Request<any, {
  deleted?: boolean;
}, any>, res: Response<{
  deleted?: boolean;
}>, next: NextFunction): Promise<any>;

  setArticleState(req: Request<any, ArticleDto, {
  state: '-2' | '0' | '1';
}>, res: Response<ArticleDto>, next: NextFunction): Promise<any>;

  deleteArticleTranslation(req: Request<any, {
  deleted?: boolean;
}, any>, res: Response<{
  deleted?: boolean;
}>, next: NextFunction): Promise<any>;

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

export interface CommentsControllerInterface {
  listComments(req: Request<any, CommentDto[], any>, res: Response<CommentDto[]>, next: NextFunction): Promise<any>;

  createComment(req: Request<any, CommentDto, CreateCommentRequest>, res: Response<CommentDto>, next: NextFunction): Promise<any>;

  setCommentState(req: Request<any, any, {
  state: '0' | '1';
}>, res: Response<any>, next: NextFunction): Promise<any>;

  deleteComment(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

}

export interface ConfiguratorControllerInterface {
  listPositionModules(req: Request<any, PositionModuleDto[], any>, res: Response<PositionModuleDto[]>, next: NextFunction): Promise<any>;

  updatePositionModule(req: Request<any, PositionModuleDto, UpdatePositionModuleRequest>, res: Response<PositionModuleDto>, next: NextFunction): Promise<any>;

  listPresets(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  savePreset(req: Request<any, any, {
  title: string;
  code?: string;
  description?: string;
}>, res: Response<any>, next: NextFunction): Promise<any>;

  applyPreset(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  installPreset(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  updatePresetJson(req: Request<any, any, {
  json: string;
}>, res: Response<any>, next: NextFunction): Promise<any>;

  exportConfigZip(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  importConfigZip(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

}

export interface ExtensionsControllerInterface {
  getExtensionsCatalog(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  updateRegistryUrl(req: Request<any, any, {
  registry_url?: string;
}>, res: Response<any>, next: NextFunction): Promise<any>;

  installRemoteExtension(req: Request<any, any, {
  downloadUrl: string;
  overwrite?: boolean;
}>, res: Response<any>, next: NextFunction): Promise<any>;

  installZipExtension(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  toggleInstalledModule(req: Request<any, any, {
  enabled: boolean;
}>, res: Response<any>, next: NextFunction): Promise<any>;

  uninstallModule(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  uninstallTheme(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

}

export interface IssuesControllerInterface {
  listIssues(req: Request<any, IssueDto[], any>, res: Response<IssueDto[]>, next: NextFunction): Promise<any>;

  createIssue(req: Request<any, IssueDto, CreateIssueRequest>, res: Response<IssueDto>, next: NextFunction): Promise<any>;

  updateIssue(req: Request<any, any, CreateIssueRequest>, res: Response<any>, next: NextFunction): Promise<any>;

  deleteIssue(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  setCurrentIssue(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  toggleIssueModule(req: Request<any, any, {
  enabled: boolean;
}>, res: Response<any>, next: NextFunction): Promise<any>;

  setIssueState(req: Request<any, any, {
  state: '0' | '1';
}>, res: Response<any>, next: NextFunction): Promise<any>;

}

export interface MenusControllerInterface {
  listMenuTypes(req: Request<any, MenuTypeDto[], any>, res: Response<MenuTypeDto[]>, next: NextFunction): Promise<any>;

  createMenuType(req: Request<any, MenuTypeDto, CreateMenuTypeRequest>, res: Response<MenuTypeDto>, next: NextFunction): Promise<any>;

  updateMenuType(req: Request<any, any, UpdateMenuTypeRequest>, res: Response<any>, next: NextFunction): Promise<any>;

  deleteMenuType(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  listMenuItems(req: Request<any, MenuItemDto[], any>, res: Response<MenuItemDto[]>, next: NextFunction): Promise<any>;

  createMenuItem(req: Request<any, MenuItemDto, CreateMenuItemRequest>, res: Response<MenuItemDto>, next: NextFunction): Promise<any>;

  updateMenuItem(req: Request<any, any, UpdateMenuItemRequest>, res: Response<any>, next: NextFunction): Promise<any>;

  patchMenuItem(req: Request<any, any, UpdateMenuItemRequest>, res: Response<any>, next: NextFunction): Promise<any>;

  deleteMenuItem(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

}

export interface PollsControllerInterface {
  listPollsAdmin(req: Request<any, Record<string, any>[], any>, res: Response<Record<string, any>[]>, next: NextFunction): Promise<any>;

  createPoll(req: Request<any, Record<string, any>, CreatePollRequest>, res: Response<Record<string, any>>, next: NextFunction): Promise<any>;

  getPollPublic(req: Request<any, Record<string, any>, any>, res: Response<Record<string, any>>, next: NextFunction): Promise<any>;

  updatePoll(req: Request<any, Record<string, any>, UpdatePollRequest>, res: Response<Record<string, any>>, next: NextFunction): Promise<any>;

  deletePoll(req: Request<any, Record<string, any>, any>, res: Response<Record<string, any>>, next: NextFunction): Promise<any>;

  togglePollClosed(req: Request<any, Record<string, any>, TogglePollClosedRequest>, res: Response<Record<string, any>>, next: NextFunction): Promise<any>;

  votePoll(req: Request<any, Record<string, any>, VotePollRequest>, res: Response<Record<string, any>>, next: NextFunction): Promise<any>;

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

export interface SystemLogsControllerInterface {
  getSystemLogs(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  updateSystemLogSettings(req: Request<any, any, Record<string, any>>, res: Response<any>, next: NextFunction): Promise<any>;

  cleanupSystemLogs(req: Request<any, any, Record<string, any>>, res: Response<any>, next: NextFunction): Promise<any>;

}

export interface TrashControllerInterface {
  listTrashedItems(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  emptyTrash(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  restoreTrashedItem(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

  purgeTrashedItem(req: Request<any, any, any>, res: Response<any>, next: NextFunction): Promise<any>;

}

