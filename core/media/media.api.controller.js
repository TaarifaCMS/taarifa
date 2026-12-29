const { wrapController } = require('../server/asyncHandler');
const { NotFoundError } = require('../server/AppError');

const MediaApiController = wrapController({
  async listMediaFiles(req, res) {
    res.json(await req.app.locals.context.media.listFiles());
  },

  async deleteMediaFile(req, res) {
    try {
      await req.app.locals.context.media.delete(req.params.filename, req.query.category || '');
      res.json({ ok: true });
    } catch (err) {
      if (err.code === 'ENOENT') {
        throw new NotFoundError({ code: 'media_file_not_found' });
      }
      throw err;
    }
  }
});

module.exports = MediaApiController;
