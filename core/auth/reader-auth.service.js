const localProvider = require('./providers/local.provider');
const googleProvider = require('./providers/google.provider');
const facebookProvider = require('./providers/facebook.provider');
const telegramProvider = require('./providers/telegram.provider');

module.exports = {
  ...localProvider,
  ...googleProvider,
  ...facebookProvider,
  ...telegramProvider
};
