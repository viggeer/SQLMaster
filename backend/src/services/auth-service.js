import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { UniqueConstraintError } from 'sequelize';

import { ApiError } from '../middleware/errors.js';

const tokenLifetimeSeconds = 24 * 60 * 60;

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role
  };
}

export class AuthService {
  constructor({ User, jwtSecret, nodeEnv }) {
    this.User = User;
    this.jwtSecret = jwtSecret;
    this.nodeEnv = nodeEnv;
  }

  async register({ username, email, password }) {
    try {
      const user = await this.User.create({
        username,
        email: email.toLowerCase(),
        passwordHash: await bcrypt.hash(password, 12)
      });
      return { user: publicUser(user), token: this.createToken(user) };
    } catch (error) {
      if (error instanceof UniqueConstraintError || error?.name === 'SequelizeUniqueConstraintError') {
        throw new ApiError(409, 'USER_EXISTS', 'Пользователь с такими данными уже существует.');
      }
      throw error;
    }
  }

  async login({ email, password }) {
    const user = await this.User.findOne({ where: { email: email.toLowerCase() } });
    if (!user || user.isBlocked || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Неверный email или пароль.');
    }

    await user.update({ lastLoginAt: new Date() });
    return { user: publicUser(user), token: this.createToken(user) };
  }

  logout(response) {
    response.clearCookie('token', this.cookieOptions());
  }

  setSessionCookie(response, token) {
    response.cookie('token', token, {
      ...this.cookieOptions(),
      maxAge: tokenLifetimeSeconds * 1000
    });
  }

  createToken(user) {
    return jwt.sign({ sub: user.id, role: user.role }, this.jwtSecret, { expiresIn: tokenLifetimeSeconds });
  }

  cookieOptions() {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.nodeEnv === 'production',
      path: '/'
    };
  }
}
