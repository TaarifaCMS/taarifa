const express = require('express');
const configuratorService = require('./configurator.service');
const presetsService = require('./presets.service');
const ConfiguratorApiController = require('./configurator.api.controller');
const trRepo = require('../../core/i18n/translations.repository');
const { requireRole } = require('../../core/auth/auth.middleware');
const themesService = require('../../core/theme-engine/themes.service');
const { renderModuleAdminPage } = require('../../core/theme-engine/viewRenderer');
const { wrapController } = require('../../core/server/asyncHandler');

const webCtrl = wrapController({
  async configuratorPage(req, res) {
    const ctx = req.app?.locals?.context;
    const bannersSvc = ctx?.services?.get('banners');
    const lang = res.locals.currentLang || 'en';

    const [widgets, banners] = await Promise.all([
      configuratorService.listPositionModules(lang),
      bannersSvc && typeof bannersSvc.listBanners === 'function'
        ? bannersSvc.listBanners()
        : Promise.resolve([])
    ]);

    const activeTheme = res.locals.siteConfig?.active_theme || 'default';
    const layoutSlots = themesService.getThemeLayoutSlots(activeTheme, lang);
    const modules = configuratorService.getSystemModules(res.locals.siteConfig);
    const activeCode = res.locals.siteConfig?.active_config_preset || 'blog-portal';
    const presets = presetsService.listPresets(lang, activeCode);

    renderModuleAdminPage(req, res, 'configurator', 'index', {
      activeTab: 'configurator',
      widgets,
      banners,
      modules,
      layoutSlots,
      presets
    });
  }
});

const adminRouter = express.Router();
adminRouter.get('/configurator', requireRole('admin'), webCtrl.configuratorPage);

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function renderTopbarPresetSwitcher({ locals }) {
  const user = locals.adminUser || locals.currentUser;
  if (!user || user.role !== 'admin') return '';
  const lang = locals.currentLang || 'en';
  const activeCode = locals.siteConfig?.active_config_preset || '';
  const presetsList = presetsService.listPresets(lang, activeCode);
  if (!presetsList.length) return '';

  const activePreset = presetsList.find((p) => p.active) || presetsList.find((p) => p.downloaded) || null;
  const rowsHtml = presetsList
    .map((p) => {
      let actionBtn = '';
      if (p.downloaded && !p.active) {
        actionBtn = `<button type="button" class="ta-btn ta-btn-secondary ta-btn-sm" data-preset-apply="${esc(p.code)}">${esc(locals.t('admin.cfg_btn_apply'))}</button>`;
      } else if (!p.downloaded) {
        actionBtn = `<button type="button" class="ta-btn ta-btn-primary ta-btn-sm" data-preset-install="${esc(p.code)}">⬇ ${esc(locals.t('admin.cfg_btn_download_install'))}</button>`;
      }
      return `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:8px;background:${p.active ? '#eff6ff' : 'transparent'};">
        <div style="min-width:0;font-size:13px;font-weight:700;color:#0f172a;display:flex;align-items:center;gap:6px;">
          ${p.active ? '<span style="color:#2563eb;">✓</span>' : ''}
          <span>${esc(p.title)}</span>
        </div>
        ${actionBtn}
      </div>`;
    })
    .join('');

  return `<div class="admin-topbar-preset" id="topbarPresetDropdown" style="position:relative;">
    <button type="button" class="ta-btn ta-btn-secondary ta-btn-sm" id="topbarPresetToggleBtn" aria-expanded="false" style="display:inline-flex;align-items:center;gap:6px;">
      <span>🧩 ${esc(locals.t('admin.topbar_config_label'))}:</span>
      <strong>${activePreset ? esc(activePreset.title) : '—'}</strong>
      <span style="font-size:11px;">▾</span>
    </button>
    <div id="topbarPresetMenu" class="ta-hidden" style="position:absolute;right:0;top:calc(100% + 6px);min-width:310px;background:#ffffff;border:1px solid var(--ta-border,#cbd5e1);border-radius:10px;box-shadow:0 12px 28px rgba(15,23,42,0.14);padding:8px;z-index:200;">
      ${rowsHtml}
      <div style="border-top:1px solid var(--ta-border,#e2e8f0);margin-top:6px;padding-top:6px;text-align:right;">
        <a href="/admin/configurator" style="font-size:12px;font-weight:600;color:#2563eb;text-decoration:none;">${esc(locals.t('admin.topbar_open_configurator'))}</a>
      </div>
    </div>
  </div>
  <script>
    (() => {
      const wrap = document.getElementById('topbarPresetDropdown');
      const btn = document.getElementById('topbarPresetToggleBtn');
      const menu = document.getElementById('topbarPresetMenu');
      if (!wrap || !btn || !menu) return;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = !menu.classList.contains('ta-hidden');
        menu.classList.toggle('ta-hidden', isOpen);
        btn.setAttribute('aria-expanded', String(!isOpen));
      });
      document.addEventListener('click', (e) => {
        if (!wrap.contains(e.target)) {
          menu.classList.add('ta-hidden');
          btn.setAttribute('aria-expanded', 'false');
        }
      });
      menu.addEventListener('click', async (e) => {
        const applyBtn = e.target.closest('[data-preset-apply]');
        const installBtn = e.target.closest('[data-preset-install]');
        const targetBtn = applyBtn || installBtn;
        if (!targetBtn || !window.TaarifaApi) return;
        targetBtn.disabled = true;
        try {
          if (applyBtn) {
            await window.TaarifaApi.post('/api/v1/configurator/presets/' + encodeURIComponent(applyBtn.dataset.presetApply) + '/apply', {});
          } else if (installBtn) {
            await window.TaarifaApi.post('/api/v1/configurator/presets/' + encodeURIComponent(installBtn.dataset.presetInstall) + '/install', {});
          }
          location.reload();
        } catch (err) {
          targetBtn.disabled = false;
          if (window.TaarifaToast) window.TaarifaToast.error(err.message || 'Error');
        }
      });
    })();
  </script>`;
}

function init(app, context) {
  context.apiControllers.register('configurator.api.controller', ConfiguratorApiController);

  trRepo.registerTranslatableEntity('position_module', {
    table: 'position_module_translations',
    fk: 'module_id',
    hasSlug: false,
    hasSeo: false,
    fields: ['title']
  });

  if (context.registry) {
    context.registry.add('adminTopbarModules', 'configurator', renderTopbarPresetSwitcher);

    context.registry.add('shellData', 'configurator', async ({ res, lang, modulesByPos }) => {
      try {
        const { grouped, limits } = await configuratorService.listActiveGrouped(lang);
        const target = modulesByPos || res.locals.positionModules || {};
        for (const [pos, list] of Object.entries(grouped || {})) {
          if (!Array.isArray(target[pos])) target[pos] = [];
          target[pos].push(...list);
        }
        res.locals.positionModules = target;
        res.locals.widgetLimits = limits;
      } catch {
        res.locals.widgetLimits = { most_read: 5, recently_read: 4, most_discussed: 3 };
      }
    });
  }
}

module.exports = {
  init,
  adminRouter
};
