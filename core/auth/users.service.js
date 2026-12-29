const userRepo = require('./user.repository');
const { BadRequestError, ForbiddenError, NotFoundError } = require('../server/AppError');

async function listUsers(staff, limit = 200) {
  if (!staff || !['admin', 'moderator'].includes(staff.role)) {
    throw new ForbiddenError({ code: 'forbidden' });
  }
  return userRepo.findAllUsers(limit);
}

async function updateUserModeration(staff, targetIdRaw, body) {
  if (!staff || !['admin', 'moderator'].includes(staff.role)) {
    throw new ForbiddenError({ code: 'forbidden' });
  }
  const targetId = Number(targetIdRaw);
  if (targetId === staff.id) {
    throw new BadRequestError({ code: 'user_self_action' });
  }

  const targetUser = await userRepo.findById(targetId);
  if (!targetUser) throw new NotFoundError({ code: 'user_not_found' });

  if (staff.role === 'moderator') {
    if (['admin', 'moderator'].includes(targetUser.role)) {
      throw new ForbiddenError({ code: 'moderator_cannot_ban_staff' });
    }
    return userRepo.updateUserModeration(targetId, {
      ban_hours: body.ban_hours,
      ban_reason: body.ban_reason || ''
    });
  }

  return userRepo.updateUserModeration(targetId, body);
}

async function deleteUser(staff, targetIdRaw) {
  if (!staff || staff.role !== 'admin') {
    throw new ForbiddenError({ code: 'admin_only_delete_user' });
  }
  const targetId = Number(targetIdRaw);
  if (targetId === staff.id) {
    throw new BadRequestError({ code: 'user_self_delete' });
  }
  await userRepo.removeUser(targetId);
}

module.exports = {
  listUsers,
  updateUserModeration,
  deleteUser
};
