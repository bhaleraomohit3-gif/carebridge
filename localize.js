// Auto-localize location names to clear Pune areas & distances
(() => {
  const LOC_MAP = {
    Downtown: "Central · Camp (2 km)",
    Eastview: "East · Viman Nagar (8 km)",
    Northside: "North · Aundh (9 km)",
    Riverdale: "South · Bibwewadi (1 km)",
    Westgate: "West · Kothrud (5 km)",
  };
  const regex = /\b(Downtown|Eastview|Northside|Riverdale|Westgate)\b/g;

  function relabelLocations(root = document.body) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (regex.test(node.nodeValue)) {
        node.nodeValue = node.nodeValue.replace(regex, (m) => LOC_MAP[m] || m);
      }
    }
  }

  relabelLocations();
  new MutationObserver(() => relabelLocations()).observe(document.body, {
    childList: true,
    subtree: true,
  });
})();
