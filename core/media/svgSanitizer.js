function sanitizeSvgContent(rawSvg) {
  let svg = String(rawSvg || '');
  // Remove dangerous tags together with their content
  svg = svg.replace(/<(script|foreignObject|iframe|object|embed|applet|meta|link)\b[\s\S]*?<\/\1>/gi, '');
  svg = svg.replace(/<(script|foreignObject|iframe|object|embed|applet|meta|link)\b[^>]*\/?>/gi, '');
  // Remove on* event handlers (onload, onclick, onerror, etc.)
  svg = svg.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  // Remove javascript: and data:text/html in href / xlink:href / src
  svg = svg.replace(/\s+(?:xlink:)?(?:href|src)\s*=\s*(?:"\s*(?:javascript:|data:text\/html)[^"]*"|'\s*(?:javascript:|data:text\/html)[^']*')/gi, '');
  return svg;
}

module.exports = { sanitizeSvgContent };
