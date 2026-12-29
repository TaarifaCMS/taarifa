(() => {
  function extractCellValue(tr, colIndex, type) {
    const td = tr.children[colIndex];
    if (!td) return type === "number" || type === "date" ? 0 : "";
    const raw = td.hasAttribute("data-sort-val") ? td.getAttribute("data-sort-val") : td.textContent;
    const str = String(raw || "").trim();

    if (type === "number") {
      const num = parseFloat(str.replace(/[^0-9.-]+/g, ""));
      return Number.isNaN(num) ? 0 : num;
    }
    if (type === "date") {
      const ts = Date.parse(str);
      return Number.isNaN(ts) ? 0 : ts;
    }
    return str.toLowerCase();
  }

  function makeRowComparator(colIndex, type, dir) {
    const mult = dir === "desc" ? -1 : 1;
    return (rowA, rowB) => {
      const valA = extractCellValue(rowA, colIndex, type);
      const valB = extractCellValue(rowB, colIndex, type);

      if (type === "number" || type === "date") {
        if (valA === valB) return 0;
        return valA > valB ? mult : -mult;
      }
      return String(valA).localeCompare(String(valB), undefined, { numeric: true, sensitivity: "base" }) * mult;
    };
  }

  function sortTreeRows(rows, comparator) {
    const nodeIds = new Set(rows.map((tr) => String(tr.dataset.nodeId || "")));
    const childrenByParent = new Map();

    for (const tr of rows) {
      const rawParent = String(tr.dataset.parentId || "0");
      const parentKey = (rawParent !== "0" && nodeIds.has(rawParent)) ? rawParent : "0";
      if (!childrenByParent.has(parentKey)) childrenByParent.set(parentKey, []);
      childrenByParent.get(parentKey).push(tr);
    }

    for (const list of childrenByParent.values()) {
      list.sort(comparator);
    }

    const ordered = [];
    const visited = new Set();
    function visit(parentKey) {
      const list = childrenByParent.get(parentKey) || [];
      for (const tr of list) {
        const id = String(tr.dataset.nodeId || "");
        if (visited.has(id)) continue;
        visited.add(id);
        ordered.push(tr);
        if (id) visit(id);
      }
    }

    visit("0");
    for (const tr of rows) {
      const id = String(tr.dataset.nodeId || "");
      if (!visited.has(id)) ordered.push(tr);
    }
    return ordered;
  }

  function sortTableByColumn(table, colIndex, type, dir) {
    const tbody = table.tBodies[0];
    if (!tbody) return;

    const allRows = Array.from(tbody.rows);
    const pinnedBottom = allRows.filter((tr) => tr.id === "articlesEmptyRow" || tr.hasAttribute("data-no-sort"));
    const sortableRows = allRows.filter((tr) => !pinnedBottom.includes(tr));
    const comparator = makeRowComparator(colIndex, type, dir);

    const sortedRows = table.hasAttribute("data-tree-table")
      ? sortTreeRows(sortableRows, comparator)
      : [...sortableRows].sort(comparator);

    const frag = document.createDocumentFragment();
    for (const tr of sortedRows) frag.appendChild(tr);
    for (const tr of pinnedBottom) frag.appendChild(tr);
    tbody.appendChild(frag);
  }

  function initSortableTable(table) {
    if (!table || table.dataset.sortInit === "1") return;
    table.dataset.sortInit = "1";

    const headers = Array.from(table.querySelectorAll("thead th[data-sort-type]"));
    headers.forEach((th) => {
      const colIndex = Array.from(th.parentNode.children).indexOf(th);
      const type = th.dataset.sortType || "text";
      const baseLabel = th.textContent.trim();

      th.style.cursor = "pointer";
      th.style.userSelect = "none";

      const indicator = document.createElement("span");
      indicator.className = "ta-sort-ind";
      indicator.style.marginLeft = "4px";
      indicator.style.fontSize = "11px";
      indicator.style.opacity = "0.45";
      indicator.textContent = "⇅";
      th.textContent = baseLabel;
      th.appendChild(indicator);

      th.addEventListener("click", () => {
        const currentDir = th.dataset.sortDir || "";
        const nextDir = currentDir === "asc" ? "desc" : "asc";

        headers.forEach((other) => {
          other.dataset.sortDir = "";
          const ind = other.querySelector(".ta-sort-ind");
          if (ind) {
            ind.textContent = "⇅";
            ind.style.opacity = "0.45";
          }
        });

        th.dataset.sortDir = nextDir;
        indicator.textContent = nextDir === "asc" ? "▲" : "▼";
        indicator.style.opacity = "1";

        sortTableByColumn(table, colIndex, type, nextDir);
      });
    });
  }

  function initAll() {
    document.querySelectorAll("table[data-sortable-table]").forEach(initSortableTable);
  }

  window.TaarifaTableSort = { initAll, initTable: initSortableTable };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAll);
  } else {
    initAll();
  }
})();
