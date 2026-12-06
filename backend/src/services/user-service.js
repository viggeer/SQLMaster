import bcrypt from 'bcrypt';
import { UniqueConstraintError } from 'sequelize';

import { ApiError } from '../middleware/errors.js';

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt
  };
}

export class UserService {
  constructor({ User }) {
    this.User = User;
  }

  async profile(userId) {
    const user = await this.requireUser(userId);
    return publicUser(user);
  }

  async updateProfile(userId, attributes) {
    const user = await this.requireUser(userId);
    const updates = { ...attributes };
    if (updates.email) {
      updates.email = updates.email.toLowerCase();
    }

    try {
      await user.update(updates);
      return publicUser(user);
    } catch (error) {
      if (error instanceof UniqueConstraintError || error?.name === 'SequelizeUniqueConstraintError') {
        throw new ApiError(409, 'USER_EXISTS', 'Пользователь с такими данными уже существует.');
      }
      throw error;
    }
  }

  async changePassword(userId, { currentPassword, password }) {
    const user = await this.requireUser(userId);
    if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
      throw new ApiError(400, 'INVALID_CURRENT_PASSWORD', 'Текущий пароль указан неверно.');
    }

    await user.update({ passwordHash: await bcrypt.hash(password, 12) });
  }

  async requireUser(userId) {
    const user = await this.User.findByPk(userId);
    if (!user) {
      throw new ApiError(401, 'UNAUTHENTICATED', 'Требуется войти в систему.');
    }
    return user;
  }
}
