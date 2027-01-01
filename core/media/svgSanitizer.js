function sanitizeSvgContent(rawSvg) {
  let svg = String(rawSvg || '');
  // Удаляем опасные теги вместе с содержимым
  svg = svg.replace(/<(script|foreignObject|iframe|object|embed|applet|meta|link)\b[\s\S]*?<\/\1>/gi, '');
  svg = svg.replace(/<(script|foreignObject|iframe|object|embed|applet|meta|link)\b[^>]*\/?>/gi, '');
  // Удаляем обработчики событий on* (onload, onclick, onerror и др.)
  svg = svg.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  // Удаляем javascript: и data:text/html в href / xlink:href / src
  svg = svg.replace(/\s+(?:xlink:)?(?:href|src)\s*=\s*(?:"\s*(?:javascript:|data:text\/html)[^"]*"|'\s*(?:javascript:|data:text\/html)[^']*')/gi, '');
  return svg;
}

module.exports = { sanitizeSvgContent };
