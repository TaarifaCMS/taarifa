function buildCategoryTree(flatList) {
  const map = new Map();
  const roots = [];

  flatList.forEach(cat => {
    map.set(cat.id, { ...cat, children: [] });
  });

  map.forEach(node => {
    if (node.parent_id && node.parent_id !== node.id && map.has(node.parent_id)) {
      map.get(node.parent_id).children.push(node);
    } else {
      roots.push(node);
    }
  });

  return roots;
}

function flattenWithDepth(tree, depth = 0, acc = []) {
  for (const node of tree) {
    acc.push({ ...node, depth });
    if (node.children && node.children.length > 0) {
      flattenWithDepth(node.children, depth + 1, acc);
    }
  }
  return acc;
}

module.exports = {
  buildCategoryTree,
  flattenWithDepth
};
