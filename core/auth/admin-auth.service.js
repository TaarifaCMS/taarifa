const bcrypt = require('bcryptjs');
const userRepo = require('./user.repository');
const { STAFF_ROLES } = require('./auth.middleware');

async function authenticate(username, password) {
  const user = await userRepo.findByUsername(username);
  if (!user || Number(user.block) === 1 || !STAFF_ROLES.includes(user.role)) {
    return null;
  }

  const isValid = await bcrypt.compare(password, user.password);
  if (!isValid) return null;

  await userRepo.updateLastVisit(user.id);
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    role: user.role
  };
}

module.exports = { authenticate };
