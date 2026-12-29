(() => {
  const t = (key) => (window.TaarifaI18n ? window.TaarifaI18n.t(key) : key);
  const esc = (s) => (window.TaarifaUI ? window.TaarifaUI.escapeHtml(s) : String(s ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"));

  function sanitizePastedHtml(rawHtml) {
    const doc = new DOMParser().parseFromString(String(rawHtml || ""), "text/html");
    const allowed = new Set([
      "P", "BR", "STRONG", "B", "EM", "I", "U", "S", "STRIKE",
      "H2", "H3", "H4", "BLOCKQUOTE", "PRE", "CODE",
      "UL", "OL", "LI", "A", "HR",
      "TABLE", "THEAD", "TBODY", "TR", "TH", "TD"
    ]);

    function cleanNode(node) {
      if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.textContent);
      if (node.nodeType !== Node.ELEMENT_NODE) return null;

      const tag = node.tagName.toUpperCase();
      if (tag === "IMG" || tag === "SCRIPT" || tag === "STYLE" || tag === "META" || tag === "LINK") {
        return null;
      }

      if (!allowed.has(tag)) {
        const frag = document.createDocumentFragment();
        Array.from(node.childNodes).forEach((ch) => {
          const cleaned = cleanNode(ch);
          if (cleaned) frag.appendChild(cleaned);
        });
        return frag;
      }

      const el = document.createElement(tag.toLowerCase());
      if (tag === "A") {
        const href = String(node.getAttribute("href") || "").trim();
        if (href && !/^javascript:/i.test(href)) {
          el.setAttribute("href", href);
          if (node.getAttribute("target") === "_blank") {
            el.setAttribute("target", "_blank");
            el.setAttribute("rel", "noopener noreferrer");
          }
        }
      }
      Array.from(node.childNodes).forEach((ch) => {
        const cleaned = cleanNode(ch);
        if (cleaned) el.appendChild(cleaned);
      });
      return el;
    }

    const out = document.createElement("div");
    Array.from(doc.body.childNodes).forEach((ch) => {
      const cleaned = cleanNode(ch);
      if (cleaned) out.appendChild(cleaned);
    });
    return out.innerHTML;
  }

  function hydrateVisualHtml(html) {
    return String(html || "").replace(
      /\[\[poll:(\d+)\]\]/gi,
      (_, id) => `<span class="ta-poll-embed" contenteditable="false" data-poll-id="${id}">📊 Poll #${id}</span>`
    );
  }

  function serializeVisualHtml(rootEl) {
    const clone = rootEl.cloneNode(true);
    clone.querySelectorAll(".ta-poll-embed[data-poll-id]").forEach((el) => {
      const id = el.getAttribute("data-poll-id");
      el.replaceWith(document.createTextNode(`[[poll:${id}]]`));
    });
    return clone.innerHTML;
  }

  function slugifyAnchor(raw) {
    return String(raw || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  let activeEditorInstance = null;

  const ICONS = {"undo":"<svg width=\"21\" height=\"21\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 7v6h6\"/><path d=\"M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13\"/></svg>","redo":"<svg width=\"21\" height=\"21\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M21 7v6h-6\"/><path d=\"M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7\"/></svg>","eraser":"<svg width=\"21\" height=\"21\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21\"/><path d=\"M22 21H7\"/><path d=\"m5 11 9 9\"/></svg>","alignLeft":"<svg width=\"21\" height=\"21\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\"><line x1=\"21\" y1=\"6\" x2=\"3\" y2=\"6\"/><line x1=\"15\" y1=\"12\" x2=\"3\" y2=\"12\"/><line x1=\"17\" y1=\"18\" x2=\"3\" y2=\"18\"/></svg>","alignCenter":"<svg width=\"21\" height=\"21\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\"><line x1=\"21\" y1=\"6\" x2=\"3\" y2=\"6\"/><line x1=\"18\" y1=\"12\" x2=\"6\" y2=\"12\"/><line x1=\"21\" y1=\"18\" x2=\"3\" y2=\"18\"/></svg>","alignRight":"<svg width=\"21\" height=\"21\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\"><line x1=\"21\" y1=\"6\" x2=\"3\" y2=\"6\"/><line x1=\"21\" y1=\"12\" x2=\"9\" y2=\"12\"/><line x1=\"21\" y1=\"18\" x2=\"7\" y2=\"18\"/></svg>","alignFull":"<svg width=\"21\" height=\"21\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\"><line x1=\"21\" y1=\"6\" x2=\"3\" y2=\"6\"/><line x1=\"21\" y1=\"12\" x2=\"3\" y2=\"12\"/><line x1=\"21\" y1=\"18\" x2=\"3\" y2=\"18\"/></svg>","ul":"<svg width=\"21\" height=\"21\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\"><line x1=\"8\" y1=\"6\" x2=\"21\" y2=\"6\"/><line x1=\"8\" y1=\"12\" x2=\"21\" y2=\"12\"/><line x1=\"8\" y1=\"18\" x2=\"21\" y2=\"18\"/><circle cx=\"4\" cy=\"6\" r=\"1\" fill=\"currentColor\"/><circle cx=\"4\" cy=\"12\" r=\"1\" fill=\"currentColor\"/><circle cx=\"4\" cy=\"18\" r=\"1\" fill=\"currentColor\"/></svg>","ol":"<svg width=\"21\" height=\"21\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\"><line x1=\"10\" y1=\"6\" x2=\"21\" y2=\"6\"/><line x1=\"10\" y1=\"12\" x2=\"21\" y2=\"12\"/><line x1=\"10\" y1=\"18\" x2=\"21\" y2=\"18\"/><path d=\"M4 6h1v4\"/><path d=\"M4 10h2\"/><path d=\"M6 18H4c0-1 2-2 2-3s-1-1.5-2-1\"/></svg>","link":"<svg width=\"21\" height=\"21\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71\"/><path d=\"M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71\"/></svg>","anchor":"<svg width=\"21\" height=\"21\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"5\" r=\"3\"/><line x1=\"12\" y1=\"22\" x2=\"12\" y2=\"8\"/><path d=\"M5 12H2a10 10 0 0 0 20 0h-3\"/></svg>","table":"<svg width=\"21\" height=\"21\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><line x1=\"3\" y1=\"9\" x2=\"21\" y2=\"9\"/><line x1=\"3\" y1=\"15\" x2=\"21\" y2=\"15\"/><line x1=\"9\" y1=\"3\" x2=\"9\" y2=\"21\"/><line x1=\"15\" y1=\"3\" x2=\"15\" y2=\"21\"/></svg>","media":"<svg width=\"21\" height=\"21\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><circle cx=\"8.5\" cy=\"8.5\" r=\"1.5\"/><polyline points=\"21 15 16 10 5 21\"/></svg>","poll":"<svg width=\"21\" height=\"21\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><line x1=\"18\" y1=\"20\" x2=\"18\" y2=\"10\"/><line x1=\"12\" y1=\"20\" x2=\"12\" y2=\"4\"/><line x1=\"6\" y1=\"20\" x2=\"6\" y2=\"14\"/></svg>","readmore":"<svg width=\"21\" height=\"21\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"6\" cy=\"6\" r=\"3\"/><circle cx=\"6\" cy=\"18\" r=\"3\"/><line x1=\"20\" y1=\"4\" x2=\"8.12\" y2=\"15.88\"/><line x1=\"14.47\" y1=\"14.48\" x2=\"20\" y2=\"20\"/><line x1=\"8.12\" y1=\"8.12\" x2=\"12\" y2=\"12\"/></svg>","hr":"<svg width=\"21\" height=\"21\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" stroke-linecap=\"round\"><line x1=\"3\" y1=\"12\" x2=\"21\" y2=\"12\"/></svg>","fullscreen":"<svg width=\"21\" height=\"21\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><polyline points=\"15 3 21 3 21 9\"/><polyline points=\"9 21 3 21 3 15\"/><line x1=\"21\" y1=\"3\" x2=\"14\" y2=\"10\"/><line x1=\"3\" y1=\"21\" x2=\"10\" y2=\"14\"/></svg>"};

  function create(selectorOrEl, options = {}) {
    const textarea = typeof selectorOrEl === "string"
      ? document.querySelector(selectorOrEl)
      : selectorOrEl;
    if (!textarea) return null;

    const wrap = document.createElement("div");
    wrap.className = "ta-ed-wrap";

    const toolbar = document.createElement("div");
    toolbar.className = "ta-ed-toolbar";
    toolbar.innerHTML = `
      <div class="ta-ed-group">
        <button type="button" class="ta-ed-btn" data-cmd="undo" title="${esc(t("taarifa_editor.undo"))}">${ICONS.undo}</button>
        <button type="button" class="ta-ed-btn" data-cmd="redo" title="${esc(t("taarifa_editor.redo"))}">${ICONS.redo}</button>
      </div>
      <div class="ta-ed-group">
        <select class="ta-ed-select" data-block-select aria-label="Block format">
          <option value="P">${esc(t("taarifa_editor.block_p"))}</option>
          <option value="H2">${esc(t("taarifa_editor.block_h2"))}</option>
          <option value="H3">${esc(t("taarifa_editor.block_h3"))}</option>
          <option value="H4">${esc(t("taarifa_editor.block_h4"))}</option>
          <option value="BLOCKQUOTE">${esc(t("taarifa_editor.block_quote"))}</option>
          <option value="PRE">${esc(t("taarifa_editor.block_pre"))}</option>
        </select>
        <select class="ta-ed-select" data-fontsize-select title="${esc(t("taarifa_editor.font_size"))}" aria-label="${esc(t("taarifa_editor.font_size"))}">
          <option value="">${esc(t("taarifa_editor.font_size"))}</option>
          <option value="12px">12 px</option>
          <option value="14px">14 px</option>
          <option value="16px">16 px</option>
          <option value="18px">18 px</option>
          <option value="20px">20 px</option>
          <option value="24px">24 px</option>
          <option value="28px">28 px</option>
          <option value="32px">32 px</option>
        </select>
      </div>
      <div class="ta-ed-group">
        <button type="button" class="ta-ed-btn" data-cmd="bold" title="${esc(t("taarifa_editor.bold"))}"><b>B</b></button>
        <button type="button" class="ta-ed-btn" data-cmd="italic" title="${esc(t("taarifa_editor.italic"))}"><i>I</i></button>
        <button type="button" class="ta-ed-btn" data-cmd="underline" title="${esc(t("taarifa_editor.underline"))}"><u>U</u></button>
        <button type="button" class="ta-ed-btn" data-cmd="strikeThrough" title="${esc(t("taarifa_editor.strike"))}"><s>S</s></button>
        <button type="button" class="ta-ed-btn" data-action="clearFormat" title="${esc(t("taarifa_editor.clear"))}">${ICONS.eraser}</button>
      </div>
      <div class="ta-ed-group">
        <button type="button" class="ta-ed-btn" data-cmd="justifyLeft" title="${esc(t("taarifa_editor.align_left"))}">${ICONS.alignLeft}</button>
        <button type="button" class="ta-ed-btn" data-cmd="justifyCenter" title="${esc(t("taarifa_editor.align_center"))}">${ICONS.alignCenter}</button>
        <button type="button" class="ta-ed-btn" data-cmd="justifyRight" title="${esc(t("taarifa_editor.align_right"))}">${ICONS.alignRight}</button>
        <button type="button" class="ta-ed-btn" data-cmd="justifyFull" title="${esc(t("taarifa_editor.align_justify"))}">${ICONS.alignFull}</button>
      </div>
      <div class="ta-ed-group">
        <button type="button" class="ta-ed-btn" data-cmd="insertUnorderedList" title="${esc(t("taarifa_editor.ul"))}">${ICONS.ul}</button>
        <button type="button" class="ta-ed-btn" data-cmd="insertOrderedList" title="${esc(t("taarifa_editor.ol"))}">${ICONS.ol}</button>
      </div>
      <div class="ta-ed-group">
        <button type="button" class="ta-ed-btn" data-action="link" title="${esc(t("taarifa_editor.link"))}">${ICONS.link}</button>
        <button type="button" class="ta-ed-btn" data-action="anchor" title="${esc(t("taarifa_editor.anchor"))}">${ICONS.anchor}</button>
        <button type="button" class="ta-ed-btn" data-action="table" title="${esc(t("taarifa_editor.table"))}">${ICONS.table}</button>
        <button type="button" class="ta-ed-btn" data-action="media" title="${esc(t("taarifa_editor.media"))}">${ICONS.media}</button>
        <button type="button" class="ta-ed-btn" data-action="poll" title="${esc(t("taarifa_editor.poll"))}">${ICONS.poll}</button>
      </div>
      <div class="ta-ed-group">
        ${options.hideReadMore ? "" : `<button type="button" class="ta-ed-btn" data-action="readmore" title="${esc(t("taarifa_editor.readmore"))}">${ICONS.readmore}</button>`}
        <button type="button" class="ta-ed-btn" data-action="hr" title="${esc(t("taarifa_editor.hr"))}">${ICONS.hr}</button>
      </div>
      <div class="ta-ed-group">
        <button type="button" class="ta-ed-btn" data-action="source" title="${esc(t("taarifa_editor.source"))}">&lt;/&gt;</button>
        <button type="button" class="ta-ed-btn" data-action="fullscreen" title="${esc(t("taarifa_editor.fullscreen"))}">${ICONS.fullscreen}</button>
      </div>
    `;

    const body = document.createElement("div");
    body.className = "ta-ed-body";

    const wysiwyg = document.createElement("div");
    wysiwyg.className = "ta-ed-wysiwyg";
    if (options.minHeight) wysiwyg.style.minHeight = Number(options.minHeight) + "px";
    wysiwyg.contentEditable = "true";
    wysiwyg.innerHTML = hydrateVisualHtml(textarea.value || "");

    const sourceArea = document.createElement("textarea");
    sourceArea.className = "ta-ed-source ta-hidden";
    if (options.minHeight) sourceArea.style.minHeight = Number(options.minHeight) + "px";

    const footer = document.createElement("div");
    footer.className = "ta-ed-footer";
    const statsEl = document.createElement("span");
    footer.appendChild(statsEl);

    body.append(wysiwyg, sourceArea);
    wrap.append(toolbar, body, footer);

    textarea.style.display = "none";
    textarea.parentNode.insertBefore(wrap, textarea.nextSibling);

    let isSourceMode = false;
    let savedRange = null;
    let activeFigure = null;

    function saveSelection() {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const rng = sel.getRangeAt(0);
        if (wysiwyg.contains(rng.commonAncestorContainer)) {
          savedRange = rng.cloneRange();
        }
      }
    }

    function restoreSelection() {
      wysiwyg.focus();
      const sel = window.getSelection();
      if (savedRange && wysiwyg.contains(savedRange.commonAncestorContainer)) {
        sel.removeAllRanges();
        sel.addRange(savedRange);
      } else {
        const rng = document.createRange();
        rng.selectNodeContents(wysiwyg);
        rng.collapse(false);
        sel.removeAllRanges();
        sel.addRange(rng);
        savedRange = rng.cloneRange();
      }
    }

    document.addEventListener("selectionchange", () => {
      if (document.activeElement === wysiwyg) saveSelection();
    });

    toolbar.addEventListener("mousedown", (e) => {
      if (e.target.closest("button")) {
        saveSelection();
        e.preventDefault();
      }
    });

    function updateStats() {
      const plain = (isSourceMode ? sourceArea.value.replace(/<[^>]+>/g, " ") : wysiwyg.innerText || "").trim();
      const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
      const chars = plain.length;
      statsEl.textContent = `${t("taarifa_editor.words")}: ${words}  |  ${t("taarifa_editor.chars")}: ${chars}`;
    }

    function getContents() {
      const html = isSourceMode ? sourceArea.value : serializeVisualHtml(wysiwyg);
      textarea.value = html;
      return html;
    }

    function setContents(html) {
      const val = String(html || "");
      textarea.value = val;
      if (isSourceMode) {
        sourceArea.value = val;
      } else {
        wysiwyg.innerHTML = hydrateVisualHtml(val);
      }
      updateStats();
    }

    function insertHTML(htmlFragment) {
      if (isSourceMode) {
        const s = sourceArea.selectionStart || 0;
        const e = sourceArea.selectionEnd || 0;
        sourceArea.value = sourceArea.value.slice(0, s) + htmlFragment + sourceArea.value.slice(e);
        textarea.value = sourceArea.value;
        updateStats();
        return;
      }
      restoreSelection();
      const sel = window.getSelection();
      const range = (sel && sel.rangeCount > 0 && wysiwyg.contains(sel.getRangeAt(0).commonAncestorContainer))
        ? sel.getRangeAt(0)
        : savedRange;

      const tpl = document.createElement("template");
      tpl.innerHTML = hydrateVisualHtml(htmlFragment);
      const frag = tpl.content;
      const lastNode = frag.lastChild;

      if (range && wysiwyg.contains(range.commonAncestorContainer)) {
        range.deleteContents();
        range.insertNode(frag);
        if (lastNode) {
          const nextRange = document.createRange();
          nextRange.setStartAfter(lastNode);
          nextRange.collapse(true);
          sel.removeAllRanges();
          sel.addRange(nextRange);
          savedRange = nextRange.cloneRange();
        }
      } else {
        wysiwyg.appendChild(frag);
      }

      getContents();
      updateStats();
    }

    function openDialog(titleText, bodyHtml, submitLabel, onSubmit) {
      const backdrop = document.createElement("div");
      backdrop.className = "ta-ed-modal-backdrop";
      backdrop.innerHTML = `
        <div class="ta-ed-modal" role="dialog" aria-modal="true">
          <div class="ta-ed-modal-head">
            <span>${esc(titleText)}</span>
            <button type="button" class="ta-ed-btn" data-ed-close>✕</button>
          </div>
          <div class="ta-ed-modal-body">${bodyHtml}</div>
          <div class="ta-ed-modal-foot">
            <button type="button" class="ta-btn ta-btn-secondary" data-ed-close>${esc(t("editor.cancel"))}</button>
            <button type="button" class="ta-btn ta-btn-primary" data-ed-ok>${esc(submitLabel)}</button>
          </div>
        </div>
      `;
      document.body.appendChild(backdrop);
      const close = () => backdrop.remove();
      backdrop.addEventListener("click", (ev) => {
        if (ev.target === backdrop || ev.target.closest("[data-ed-close]")) close();
        if (ev.target.closest("[data-ed-ok]")) {
          if (onSubmit(backdrop) !== false) close();
        }
      });
      return backdrop;
    }

    function collectPageAnchors() {
      const list = [];
      wysiwyg.querySelectorAll("[id]").forEach((el) => {
        const id = el.getAttribute("id");
        if (!id) return;
        const label = el.classList.contains("ta-anchor")
          ? `#${id}`
          : `#${id} (${el.textContent.trim().slice(0, 42)})`;
        list.push({ id, label });
      });
      return list;
    }

    function openLinkDialog() {
      saveSelection();
      const selText = savedRange ? savedRange.toString() : "";
      const anchors = collectPageAnchors();
      const opts = [`<option value="">${esc(t("taarifa_editor.link_anchor_none"))}</option>`]
        .concat(anchors.map((a) => `<option value="#${esc(a.id)}">${esc(a.label)}</option>`))
        .join("");

      const dlg = openDialog(
        t("taarifa_editor.link_title"),
        `
          <label class="ta-field">${esc(t("taarifa_editor.link_url"))}
            <input type="text" class="ta-input" data-f="url" placeholder="https://... или #anchor">
          </label>
          <label class="ta-field">${esc(t("taarifa_editor.link_anchor_pick"))}
            <select class="ta-input" data-f="anchorPick">${opts}</select>
          </label>
          <label class="ta-field">${esc(t("taarifa_editor.link_text"))}
            <input type="text" class="ta-input" data-f="text" value="${esc(selText)}">
          </label>
          <label class="ta-checkbox-label">
            <input type="checkbox" data-f="blank">
            <span>${esc(t("taarifa_editor.link_blank"))}</span>
          </label>
        `,
        t("taarifa_editor.insert"),
        (modal) => {
          const url = modal.querySelector("[data-f=url]").value.trim();
          if (!url) return false;
          const text = modal.querySelector("[data-f=text]").value.trim() || url;
          const blank = modal.querySelector("[data-f=blank]").checked;
          const targetAttr = blank ? ` target="_blank" rel="noopener noreferrer"` : "";
          insertHTML(`<a href="${esc(url)}"${targetAttr}>${esc(text)}</a>`);
        }
      );
      const pick = dlg.querySelector("[data-f=anchorPick]");
      const urlIn = dlg.querySelector("[data-f=url]");
      pick.addEventListener("change", () => {
        if (pick.value) urlIn.value = pick.value;
      });
    }

    function openAnchorDialog() {
      saveSelection();
      openDialog(
        t("taarifa_editor.anchor_title"),
        `
          <label class="ta-field">${esc(t("taarifa_editor.anchor_id"))}
            <input type="text" class="ta-input" data-f="id" placeholder="section-1">
          </label>
          <label class="ta-checkbox-label">
            <input type="checkbox" data-f="attach">
            <span>${esc(t("taarifa_editor.anchor_attach"))}</span>
          </label>
        `,
        t("taarifa_editor.insert"),
        (modal) => {
          const id = slugifyAnchor(modal.querySelector("[data-f=id]").value);
          if (!id) return false;
          const attach = modal.querySelector("[data-f=attach]").checked;
          restoreSelection();
          if (attach && savedRange) {
            let node = savedRange.startContainer;
            if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;
            const block = node && node.closest("h2,h3,h4,p,blockquote");
            if (block && wysiwyg.contains(block)) {
              block.id = id;
              getContents();
              return;
            }
          }
          insertHTML(`<span id="${esc(id)}" class="ta-anchor"></span>`);
        }
      );
    }

    function openTableDialog() {
      saveSelection();
      openDialog(
        t("taarifa_editor.table_title"),
        `
          <label class="ta-field">${esc(t("taarifa_editor.table_rows"))}
            <input type="number" class="ta-input" data-f="rows" min="1" max="30" value="3">
          </label>
          <label class="ta-field">${esc(t("taarifa_editor.table_cols"))}
            <input type="number" class="ta-input" data-f="cols" min="1" max="12" value="3">
          </label>
          <label class="ta-checkbox-label">
            <input type="checkbox" data-f="head" checked>
            <span>${esc(t("taarifa_editor.table_header"))}</span>
          </label>
        `,
        t("taarifa_editor.insert"),
        (modal) => {
          const rows = Math.max(1, Math.min(30, Number(modal.querySelector("[data-f=rows]").value) || 3));
          const cols = Math.max(1, Math.min(12, Number(modal.querySelector("[data-f=cols]").value) || 3));
          const hasHead = modal.querySelector("[data-f=head]").checked;
          let html = "<table>";
          for (let r = 0; r < rows; r++) {
            const tag = (r === 0 && hasHead) ? "th" : "td";
            html += "<tr>" + Array.from({ length: cols }, () => `<${tag}>&nbsp;</${tag}>`).join("") + "</tr>";
          }
          html += "</table><p><br></p>";
          insertHTML(html);
        }
      );
    }

    function applyContourStyle(fig, enabled, marginPx = 14) {
      const img = fig.querySelector("img");
      if (!img) return;
      if (enabled) {
        const src = img.getAttribute("src") || "";
        fig.classList.add("has-contour");
        fig.style.shapeOutside = `url("${src.replace(/"/g, "")}")`;
        fig.style.shapeImageThreshold = "0.5";
        fig.style.shapeMargin = `${Math.max(0, Number(marginPx) || 14)}px`;
      } else {
        fig.classList.remove("has-contour");
        fig.style.shapeOutside = "";
        fig.style.shapeImageThreshold = "";
        fig.style.shapeMargin = "";
      }
    }

    function openCaptionAndContourDialog(fig) {
      const capEl = fig.querySelector("figcaption");
      const curText = capEl ? capEl.textContent : "";
      const curWidth = capEl && capEl.style.width ? parseInt(capEl.style.width, 10) : 100;
      const curOverlay = fig.classList.contains("caption-overlay");
      const curContour = fig.classList.contains("has-contour");
      const curMargin = fig.style.shapeMargin ? parseInt(fig.style.shapeMargin, 10) : 14;

      openDialog(
        t("taarifa_editor.cap_modal_title"),
        `
          <label class="ta-field">${esc(t("taarifa_editor.cap_text"))}
            <input type="text" class="ta-input" data-f="capText" value="${esc(curText)}">
          </label>
          <label class="ta-field">${esc(t("taarifa_editor.cap_width"))}
            <input type="number" class="ta-input" data-f="capWidth" min="20" max="100" value="${curWidth || 100}">
          </label>
          <label class="ta-field">${esc(t("taarifa_editor.cap_pos"))}
            <select class="ta-input" data-f="capPos">
              <option value="below" ${!curOverlay ? "selected" : ""}>${esc(t("taarifa_editor.cap_pos_below"))}</option>
              <option value="overlay" ${curOverlay ? "selected" : ""}>${esc(t("taarifa_editor.cap_pos_overlay"))}</option>
            </select>
          </label>
          <label class="ta-field">${esc(t("taarifa_editor.shape_mode"))}
            <select class="ta-input" data-f="shapeMode">
              <option value="rect" ${!curContour ? "selected" : ""}>${esc(t("taarifa_editor.shape_rect"))}</option>
              <option value="contour" ${curContour ? "selected" : ""}>${esc(t("taarifa_editor.shape_contour"))}</option>
            </select>
          </label>
          <label class="ta-field">${esc(t("taarifa_editor.shape_margin"))}
            <input type="number" class="ta-input" data-f="shapeMargin" min="0" max="60" value="${curMargin || 14}">
          </label>
        `,
        t("taarifa_editor.apply"),
        (modal) => {
          const text = modal.querySelector("[data-f=capText]").value.trim();
          const width = Math.max(20, Math.min(100, Number(modal.querySelector("[data-f=capWidth]").value) || 100));
          const pos = modal.querySelector("[data-f=capPos]").value;
          const shape = modal.querySelector("[data-f=shapeMode]").value;
          const margin = Math.max(0, Math.min(60, Number(modal.querySelector("[data-f=shapeMargin]").value) || 14));

          fig.classList.toggle("caption-overlay", pos === "overlay");
          let cap = fig.querySelector("figcaption");
          if (text) {
            if (!cap) {
              cap = document.createElement("figcaption");
              fig.appendChild(cap);
            }
            cap.textContent = text;
            cap.style.width = width + "%";
          } else if (cap) {
            cap.remove();
          }

          if (shape === "contour" && !fig.classList.contains("float-left") && !fig.classList.contains("float-right")) {
            fig.classList.add("float-left");
          }
          applyContourStyle(fig, shape === "contour", margin);
          getContents();
        }
      );
    }

    const popover = document.createElement("div");
    popover.className = "ta-ed-img-popover ta-hidden";
    popover.innerHTML = `
      <button type="button" data-img-act="left">◧ ${esc(t("taarifa_editor.img_left"))}</button>
      <button type="button" data-img-act="center">▣ ${esc(t("taarifa_editor.img_center"))}</button>
      <button type="button" data-img-act="right">◨ ${esc(t("taarifa_editor.img_right"))}</button>
      <button type="button" data-img-act="contour">〰 ${esc(t("taarifa_editor.img_contour"))}</button>
      <button type="button" data-img-act="caption">💬 ${esc(t("taarifa_editor.img_caption"))}</button>
      <button type="button" data-img-act="delete" class="is-danger">🗑 ${esc(t("taarifa_editor.img_delete"))}</button>
    `;
    body.appendChild(popover);

    function showImagePopover(fig) {
      activeFigure = fig;
      popover.classList.remove("ta-hidden");
      const rect = fig.getBoundingClientRect();
      const bodyRect = body.getBoundingClientRect();
      popover.style.top = Math.max(6, rect.top - bodyRect.top - 38) + "px";
      popover.style.left = Math.max(6, rect.left - bodyRect.left) + "px";
      popover.querySelector("[data-img-act=left]").classList.toggle("is-active", fig.classList.contains("float-left"));
      popover.querySelector("[data-img-act=right]").classList.toggle("is-active", fig.classList.contains("float-right"));
      popover.querySelector("[data-img-act=center]").classList.toggle("is-active", !fig.classList.contains("float-left") && !fig.classList.contains("float-right"));
      popover.querySelector("[data-img-act=contour]").classList.toggle("is-active", fig.classList.contains("has-contour"));
    }

    function hideImagePopover() {
      activeFigure = null;
      popover.classList.add("ta-hidden");
    }

    popover.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-img-act]");
      if (!btn || !activeFigure) return;
      const act = btn.dataset.imgAct;
      if (act === "left") {
        activeFigure.classList.remove("float-right");
        activeFigure.classList.add("float-left");
      } else if (act === "right") {
        activeFigure.classList.remove("float-left");
        activeFigure.classList.add("float-right");
      } else if (act === "center") {
        activeFigure.classList.remove("float-left", "float-right");
        applyContourStyle(activeFigure, false);
      } else if (act === "contour") {
        if (!activeFigure.classList.contains("float-left") && !activeFigure.classList.contains("float-right")) {
          activeFigure.classList.add("float-left");
        }
        applyContourStyle(activeFigure, !activeFigure.classList.contains("has-contour"), 14);
      } else if (act === "caption") {
        openCaptionAndContourDialog(activeFigure);
      } else if (act === "delete") {
        activeFigure.remove();
        hideImagePopover();
      }
      getContents();
      if (activeFigure) showImagePopover(activeFigure);
    });

    wysiwyg.addEventListener("click", (e) => {
      const img = e.target.closest("img");
      if (img && wysiwyg.contains(img)) {
        let fig = img.closest("figure.ta-media");
        if (!fig) {
          fig = document.createElement("figure");
          fig.className = "ta-media";
          img.parentNode.insertBefore(fig, img);
          fig.appendChild(img);
        }
        showImagePopover(fig);
      } else {
        hideImagePopover();
      }
      saveSelection();
    });

    toolbar.addEventListener("click", (e) => {
      const cmdBtn = e.target.closest("[data-cmd]");
      if (cmdBtn) {
        if (isSourceMode) return;
        restoreSelection();
        document.execCommand(cmdBtn.dataset.cmd, false, null);
        saveSelection();
        getContents();
        updateStats();
        return;
      }

      const actBtn = e.target.closest("[data-action]");
      if (!actBtn) return;
      const act = actBtn.dataset.action;

      if (act === "clearFormat") {
        if (isSourceMode) return;
        restoreSelection();
        document.execCommand("removeFormat", false, null);
        if (savedRange) {
          wysiwyg.querySelectorAll("span[style]").forEach((sp) => {
            if (savedRange.intersectsNode(sp)) {
              sp.style.fontSize = "";
              if (!sp.getAttribute("style")) sp.replaceWith(...sp.childNodes);
            }
          });
        }
        document.execCommand("justifyLeft", false, null);
        document.execCommand("formatBlock", false, "<P>");
        saveSelection();
        getContents();
        updateStats();
        return;
      }
      if (act === "link") openLinkDialog();
      else if (act === "anchor") openAnchorDialog();
      else if (act === "table") openTableDialog();
      else if (act === "media") {
        saveSelection();
        if (typeof options.onOpenMedia === "function") options.onOpenMedia();
      } else if (act === "poll") {
        saveSelection();
        if (typeof options.onOpenPoll === "function") options.onOpenPoll();
      } else if (act === "readmore") {
        wysiwyg.querySelectorAll("hr.ta-readmore").forEach((el) => el.remove());
        insertHTML(`<hr class="ta-readmore"><p><br></p>`);
      } else if (act === "hr") {
        insertHTML("<hr><p><br></p>");
      } else if (act === "source") {
        isSourceMode = !isSourceMode;
        actBtn.classList.toggle("is-active", isSourceMode);
        if (isSourceMode) {
          sourceArea.value = serializeVisualHtml(wysiwyg);
          wysiwyg.classList.add("ta-hidden");
          sourceArea.classList.remove("ta-hidden");
          hideImagePopover();
        } else {
          wysiwyg.innerHTML = hydrateVisualHtml(sourceArea.value);
          sourceArea.classList.add("ta-hidden");
          wysiwyg.classList.remove("ta-hidden");
        }
        getContents();
        updateStats();
      } else if (act === "fullscreen") {
        const next = !wrap.classList.contains("is-fullscreen");
        wrap.classList.toggle("is-fullscreen", next);
        actBtn.classList.toggle("is-active", next);
      }
    });


    const fontSizeSel = toolbar.querySelector("[data-fontsize-select]");
    if (fontSizeSel) {
      fontSizeSel.addEventListener("change", () => {
        const size = fontSizeSel.value;
        fontSizeSel.value = "";
        if (!size || isSourceMode) return;
        restoreSelection();
        if (savedRange && !savedRange.collapsed) {
          const span = document.createElement("span");
          span.style.fontSize = size;
          try {
            savedRange.surroundContents(span);
          } catch (_) {
            const frag = savedRange.extractContents();
            span.appendChild(frag);
            savedRange.insertNode(span);
          }
          saveSelection();
          getContents();
          updateStats();
        }
      });
    }

    const blockSel = toolbar.querySelector("[data-block-select]");
    if (blockSel) {
      blockSel.addEventListener("change", () => {
        if (isSourceMode) return;
        restoreSelection();
        document.execCommand("formatBlock", false, `<${blockSel.value}>`);
        saveSelection();
        getContents();
      });
    }

    wysiwyg.addEventListener("paste", (ev) => {
      const items = ev.clipboardData && ev.clipboardData.items ? Array.from(ev.clipboardData.items) : [];
      const hasImageFile = items.some((it) => it.kind === "file" && it.type.startsWith("image/"));
      const htmlData = ev.clipboardData ? ev.clipboardData.getData("text/html") : "";
      const hasImgTag = /<img\b/i.test(htmlData);

      if (hasImageFile || hasImgTag) {
        ev.preventDefault();
        if (window.TaarifaToast) window.TaarifaToast.error(t("editor.err_paste_image"));
        return;
      }

      if (htmlData) {
        ev.preventDefault();
        const cleaned = sanitizePastedHtml(htmlData);
        insertHTML(cleaned);
      } else {
        setTimeout(() => { saveSelection(); getContents(); updateStats(); }, 0);
      }
    });

    wysiwyg.addEventListener("input", () => {
      getContents();
      updateStats();
    });
    wysiwyg.addEventListener("keyup", saveSelection);
    sourceArea.addEventListener("input", () => {
      textarea.value = sourceArea.value;
      updateStats();
    });

    updateStats();

    const api = {
      getContents,
      setContents,
      insertHTML,
      focus() { wysiwyg.focus(); activeEditorInstance = api; },
      getSplitContents() {
        const raw = getContents();
        const parts = raw.split(/<hr\b[^>]*>/i);
        return {
          introtext: (parts[0] || "").trim(),
          fulltext: parts.slice(1).join("").trim()
        };
      }
    };

    wysiwyg.addEventListener("focus", () => {
      activeEditorInstance = api;
      if (typeof options.onFocus === "function") options.onFocus(api);
    });
    toolbar.addEventListener("mousedown", () => {
      activeEditorInstance = api;
    });

    return api;
  }

  window.TaarifaEditor = {
    create,
    getActiveInstance: () => activeEditorInstance,
    sanitizePastedHtml,
    hydrateVisualHtml
  };
})();
