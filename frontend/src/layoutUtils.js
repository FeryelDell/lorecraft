const START_X = 60;
const START_Y = 80;
const COL_GAP = 390; // Horizontal distance between story depths
const ROW_GAP = 54;  // Vertical breathing room between sibling branches

function estimateNodeHeight(node) {
  let height = 108;
  const beatCount = Array.isArray(node.data?.beats) ? Math.min(node.data.beats.length, 3) : 1;
  height += Math.max(1, beatCount) * 56;
  if (Array.isArray(node.data?.beats) && node.data.beats.length > 3) height += 28;
  if (node.data?.image) height += 126;
  if (node.data?.location || node.data?.audioCue) height += 30;
  if (node.data?.tags?.length > 0) height += 28;
  if (node.data?.notes) height += 36;
  const choiceCount = node.data?.choices?.length || 0;
  if (choiceCount > 0) height += choiceCount * 34 + 14;
  return height;
}

export function autoLayoutHorizontal(nodes, edges) {
  if (!nodes.length) return nodes;

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const inDegree = new Map(nodes.map((n) => [n.id, 0]));
  const outgoingEdges = new Map(nodes.map((n) => [n.id, []]));

  edges.forEach((e) => {
    if (nodeMap.has(e.source) && nodeMap.has(e.target)) {
      outgoingEdges.get(e.source).push(e);
      inDegree.set(e.target, inDegree.get(e.target) + 1);
    }
  });

  // Sort outgoing edges to match the top-to-bottom order of choices on the parent card
  outgoingEdges.forEach((edgeList, parentId) => {
    const choices = nodeMap.get(parentId)?.data?.choices || [];
    const choiceOrder = new Map(choices.map((c, idx) => [c.id, idx]));
    edgeList.sort((a, b) => {
      const idxA = choiceOrder.has(a.sourceHandle) ? choiceOrder.get(a.sourceHandle) : 999;
      const idxB = choiceOrder.has(b.sourceHandle) ? choiceOrder.get(b.sourceHandle) : 999;
      return idxA - idxB;
    });
  });

  // 1. Build a cycle-safe spanning forest from roots (nodes with 0 incoming wires)
  const roots = nodes.filter((n) => inDegree.get(n.id) === 0).map((n) => n.id);
  const visited = new Set();
  const treeChildren = new Map(nodes.map((n) => [n.id, []]));

  function buildTree(rootId) {
    const queue = [rootId];
    visited.add(rootId);
    while (queue.length > 0) {
      const curr = queue.shift();
      for (const edge of outgoingEdges.get(curr) || []) {
        if (!visited.has(edge.target)) {
          visited.add(edge.target);
          treeChildren.get(curr).push(edge.target);
          queue.push(edge.target);
        }
      }
    }
  }

  roots.forEach((r) => {
    if (!visited.has(r)) buildTree(r);
  });

  // Catch any nodes trapped in pure loops with no root
  const allRoots = [...roots];
  nodes.forEach((n) => {
    if (!visited.has(n.id)) {
      allRoots.push(n.id);
      buildTree(n.id);
    }
  });

  // 2. Measure each subtree's total vertical height bottom-up
  const subtreeHeight = new Map();
  function measure(id) {
    const ownHeight = estimateNodeHeight(nodeMap.get(id));
    const kids = treeChildren.get(id) || [];
    if (kids.length === 0) {
      subtreeHeight.set(id, ownHeight);
      return ownHeight;
    }
    const kidsTotal =
      kids.reduce((sum, kidId) => sum + measure(kidId), 0) + ROW_GAP * (kids.length - 1);
    const total = Math.max(ownHeight, kidsTotal);
    subtreeHeight.set(id, total);
    return total;
  }

  allRoots.forEach((r) => measure(r));

  // 3. Assign (x, y) coordinates top-down, centering parents against their branches
  const positions = new Map();
  function place(id, depth, topY) {
    const totalH = subtreeHeight.get(id);
    const ownH = estimateNodeHeight(nodeMap.get(id));
    const x = START_X + depth * COL_GAP;
    const y = Math.round(topY + (totalH - ownH) / 2);
    positions.set(id, { x, y });

    const kids = treeChildren.get(id) || [];
    if (kids.length === 0) return;

    const kidsTotal =
      kids.reduce((sum, kidId) => sum + subtreeHeight.get(kidId), 0) +
      ROW_GAP * (kids.length - 1);
    let cursorY = topY + (totalH - kidsTotal) / 2;

    kids.forEach((kidId) => {
      place(kidId, depth + 1, cursorY);
      cursorY += subtreeHeight.get(kidId) + ROW_GAP;
    });
  }

  let currentTopY = START_Y;
  allRoots.forEach((rootId) => {
    place(rootId, 0, currentTopY);
    currentTopY += subtreeHeight.get(rootId) + ROW_GAP * 1.5;
  });

  return nodes.map((n) => ({
    ...n,
    position: positions.get(n.id) || n.position,
  }));
}