const { getDictionary } = require('../i18n/loader');

function getLocale(lang = 'en') {
  const dict = getDictionary(lang);
  return dict?.meta?.bcp47 || 'en-US';
}

function formatNewspaperDate(dateInput, lang = 'en') {
  if (!dateInput) return '';
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '';
  const locale = getLocale(lang);

  const weekday = date.toLocaleDateString(locale, { weekday: 'long' });
  const day = date.toLocaleDateString(locale, { day: '2-digit' });
  const month = date.toLocaleDateString(locale, { month: 'long' });
  const year = date.getFullYear();
  const time = date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });

  const cap = (str) => str.charAt(0).toUpperCase() + str.slice(1);
  return `${cap(weekday)}, ${day} ${cap(month)} ${year} ${time}`;
}

function formatShortDate(dateInput, lang = 'en') {
  if (!dateInput) return '';
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(getLocale(lang), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
}

function formatDateTime(dateInput, lang = 'en') {
  if (!dateInput) return '';
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(getLocale(lang), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatNumber(num, lang = 'en', options = {}) {
  const n = Number(num);
  if (!Number.isFinite(n)) return '';
  return new Intl.NumberFormat(getLocale(lang), options).format(n);
}

module.exports = {
  getLocale,
  formatNewspaperDate,
  formatShortDate,
  formatDateTime,
  formatNumber
};
