const bannersService = require('./banners.service');
const { wrapController } = require('../../core/server/asyncHandler');

const BannersApiController = wrapController({
  async listBanners(req, res) {
    res.json(await bannersService.listBanners());
  },

  async createBanner(req, res) {
    const created = await bannersService.createBanner(req.body);
    res.status(201).json(created);
  },

  async toggleBannerState(req, res) {
    res.json(await bannersService.toggleBannerState(req.params.id, req.body.state));
  },

  async deleteBanner(req, res) {
    await bannersService.deleteBanner(req.params.id);
    res.json({ ok: true });
  },

  async updateBanner(req, res) {
    res.json(await bannersService.updateBanner(req.params.id, req.body));
  }
});

module.exports = BannersApiController;
