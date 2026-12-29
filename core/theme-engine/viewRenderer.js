const fs = require('fs');
const path = require('path');
const { THEMES_DIR, resolveActiveTheme, resolveModuleView } = require('./themeResolver');

function renderWithLayout(req, res, { template, layout, data = {}, errorPrefix = 'Template error' }) {
  const viewData = { ...res.locals, ...data };
  req.app.render(template, viewData, (err, bodyHtml) => {
    if (err) {
      return res.status(500).send(`${errorPrefix}: ${err.message}`);
    }
    res.render(layout, { ...viewData, body: bodyHtml });
  });
}

function renderThemePage(req, res, pageTemplate, data = {}) {
  const theme = resolveActiveTheme(res.locals.activeTheme);
  const themeTplPath = path.join(THEMES_DIR, theme, 'pages', `${pageTemplate}.ejs`);
  const resolvedTheme = (theme !== 'default' && fs.existsSync(themeTplPath)) ? theme : 'default';

  return renderWithLayout(req, res, {
    template: `${resolvedTheme}/pages/${pageTemplate}`,
    layout: `${theme}/layouts/main`,
    data,
    errorPrefix: 'Template error'
  });
}

function renderModulePublicPage(req, res, moduleName, viewRelPath, data = {}) {
  const theme = resolveActiveTheme(res.locals.activeTheme);
  const templatePath = resolveModuleView(theme, moduleName, path.join('public', viewRelPath));

  return renderWithLayout(req, res, {
    template: templatePath,
    layout: `${theme}/layouts/main`,
    data,
    errorPrefix: 'Module template error'
  });
}

function renderModuleAdminPage(req, res, moduleName, viewRelPath, data = {}) {
  const templatePath = resolveModuleView('default', moduleName, path.join('admin', viewRelPath));

  return renderWithLayout(req, res, {
    template: templatePath,
    layout: 'admin/layouts/main',
    data: { activeTab: moduleName, ...data },
    errorPrefix: 'Admin template error'
  });
}

function renderAdminPage(req, res, page, data = {}) {
  return renderWithLayout(req, res, {
    template: `admin/${page}`,
    layout: 'admin/layouts/main',
    data: { activeTab: page, ...data },
    errorPrefix: 'Admin template error'
  });
}

module.exports = {
  renderWithLayout,
  renderThemePage,
  renderModulePublicPage,
  renderModuleAdminPage,
  renderAdminPage
};
