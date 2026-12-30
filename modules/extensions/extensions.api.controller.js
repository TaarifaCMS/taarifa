const { wrapController } = require('../../core/server/asyncHandler');
const { BadRequestError } = require('../../core/server/AppError');
const extService = require('./extensions.service');

const ExtensionsApiController = wrapController({
  async getExtensionsCatalog(req, res) {
    res.json(await extService.fetchCatalog());
  },

  async updateRegistryUrl(req, res) {
    res.json(await extService.setRegistryUrl(req.body?.registry_url));
  },

  async installRemoteExtension(req, res) {
    const result = await extService.installFromRemoteUrl(req.body?.downloadUrl, {
      overwrite: Boolean(req.body?.overwrite)
    });
    res.json({ installed: true, ...result });
  },

  async installZipExtension(req, res) {
    if (!req.file || !req.file.buffer) {
      throw new BadRequestError({ code: 'ext_zip_empty' });
    }
    const overwrite = req.body?.overwrite === '1' || req.body?.overwrite === 'true' || req.body?.overwrite === true;
    const result = extService.installFromZipBuffer(req.file.buffer, { overwrite });
    res.json({ installed: true, ...result });
  },

  async toggleInstalledModule(req, res) {
    res.json(extService.toggleModuleEnabled(req.params.name, req.body?.enabled));
  },

  async uninstallModule(req, res) {
    res.json(extService.uninstallModule(req.params.name));
  },

  async uninstallTheme(req, res) {
    res.json(await extService.uninstallTheme(req.params.name));
  }
});

module.exports = ExtensionsApiController;
