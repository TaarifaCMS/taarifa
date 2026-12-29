const bannerRepo = require('./banner.repository');
const { BadRequestError, NotFoundError } = require('../../core/server/AppError');

function normalizeBannerPosition(pos) {
  const clean = String(pos || '').trim().toLowerCase();
  if (!/^[a-z0-9_-]{1,32}$/.test(clean)) {
    throw new BadRequestError({ code: 'banner_invalid_position' });
  }
  return clean;
}

async function listBanners() {
  return bannerRepo.findAll();
}

async function listActiveGrouped() {
  return bannerRepo.findActiveGrouped();
}

async function createBanner(data) {
  const payload = {
    ...data,
    position: normalizeBannerPosition(data.position)
  };
  return bannerRepo.create(payload);
}

async function updateBanner(id, data) {
  const payload = { ...data };
  if (payload.position !== undefined) {
    payload.position = normalizeBannerPosition(payload.position);
  }
  const updated = await bannerRepo.update(Number(id), payload);
  if (!updated) throw new NotFoundError({ code: 'banner_not_found' });
  return updated;
}

async function toggleBannerState(id, state) {
  const updated = await bannerRepo.updateState(Number(id), Number(state));
  if (!updated) throw new NotFoundError({ code: 'banner_not_found' });
  return updated;
}

async function deleteBanner(id) {
  await bannerRepo.remove(Number(id));
}

async function resolveBannerClick(id, visitorHash = '', events = null) {
  const all = await bannerRepo.findAll();
  const banner = all.find((b) => b.id === Number(id));
  if (!banner) return '/';

  if (events) {
    events.emit('analytics.event', {
      eventType: 'banner_click',
      targetId: banner.id,
      meta: banner.name,
      visitorHash
    });
  }

  return banner.click_url || '/';
}

module.exports = {
  normalizeBannerPosition,
  listBanners,
  listActiveGrouped,
  createBanner,
  updateBanner,
  toggleBannerState,
  deleteBanner,
  resolveBannerClick
};
