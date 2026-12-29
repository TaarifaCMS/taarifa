function parseUserAgent(uaRaw) {
  const ua = String(uaRaw || '');

  let deviceType = 'desktop';
  if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(ua)) {
    deviceType = 'tablet';
  } else if (/mobile|iphone|ipod|android.*mobile|windows phone|blackberry|opera mini|iemobile/i.test(ua)) {
    deviceType = 'mobile';
  }

  let osName = 'Other';
  if (/android/i.test(ua)) osName = 'Android';
  else if (/iphone|ipad|ipod/i.test(ua)) osName = 'iOS';
  else if (/windows/i.test(ua)) osName = 'Windows';
  else if (/mac os x|macintosh/i.test(ua)) osName = 'macOS';
  else if (/linux/i.test(ua)) osName = 'Linux';
  else if (deviceType !== 'desktop') osName = 'Other Mobile';

  let browserName = 'Other';
  if (/telegram/i.test(ua)) browserName = 'Telegram';
  else if (/edg\//i.test(ua)) browserName = 'Edge';
  else if (/opr\/|opera/i.test(ua)) browserName = 'Opera';
  else if (/yabrowser/i.test(ua)) browserName = 'Yandex Browser';
  else if (/firefox|fxios/i.test(ua)) browserName = 'Firefox';
  else if (/chrome|crios/i.test(ua) && !/edg/i.test(ua)) browserName = 'Chrome';
  else if (/safari/i.test(ua) && !/chrome|crios/i.test(ua)) browserName = 'Safari';

  return { deviceType, osName, browserName };
}

module.exports = { parseUserAgent };
