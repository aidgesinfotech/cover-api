/** Build nested tree from flat category rows (parent_id). */
export function buildCategoryTree(rows, parentId = null) {
  return rows
    .filter((r) => (r.parent_id == null && parentId == null) || Number(r.parent_id) === Number(parentId))
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name))
    .map((row) => ({
      ...row,
      children: buildCategoryTree(rows, row.id),
    }));
}

/** Flatten tree to list with depth for UI. */
export function flattenCategoryTree(nodes, depth = 0, out = []) {
  for (const node of nodes) {
    const { children, ...rest } = node;
    out.push({ ...rest, depth });
    if (children?.length) flattenCategoryTree(children, depth + 1, out);
  }
  return out;
}

/** Collect id + all descendant ids from flat rows. */
export function getDescendantIds(flatRows, rootId) {
  const ids = [Number(rootId)];
  let added = true;
  while (added) {
    added = false;
    for (const row of flatRows) {
      if (row.parent_id != null && ids.includes(Number(row.parent_id)) && !ids.includes(Number(row.id))) {
        ids.push(Number(row.id));
        added = true;
      }
    }
  }
  return ids;
}

/** Find node in tree by slug. */
export function findCategoryBySlug(nodes, slug) {
  for (const node of nodes) {
    if (node.slug === slug) return node;
    const found = findCategoryBySlug(node.children || [], slug);
    if (found) return found;
  }
  return null;
}
