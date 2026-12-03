import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import config from '../../config';
import { pool } from '../../db';
import { ROLES, USER_ROLE, type Role } from '../../types';
import { AppError, type FieldError } from '../../utils/AppError';
import { ensureBodyObject, throwIfErrors, validateString } from '../../utils/validation';

const isRole = (value: unknown): value is Role =>
  typeof value === 'string' && (ROLES as readonly string[]).includes(value);

const parseSignupInput = (raw: unknown) => {
  const body = ensureBodyObject(raw);
  const errors: FieldError[] = [];

  const name = validateString(body.name, 'name', errors, { min: 1, max: 255 });
  const email = validateString(body.email, 'email', errors, {
    min: 1,
    max: 255,
    email: true,
    lowercase: true,
  });
  const password = validateString(body.password, 'password', errors, {
    min: 6,
    max: 72,
    trim: false,
  });

  let role: Role | undefined;
  if (body.role !== undefined) {
    if (!isRole(body.role)) {
      errors.push({ field: 'role', message: 'Must be either attendee or organizer' });
    } else {
      role = body.role;
    }
  }

  throwIfErrors(errors);

  return {
    name: name as string,
    email: email as string,
    password: password as string,
    role: role ?? USER_ROLE.attendee,
  };
};

const parseLoginInput = (raw: unknown) => {
  const body = ensureBodyObject(raw);
  const errors: FieldError[] = [];

  const email = validateString(body.email, 'email', errors, {
    min: 1,
    max: 255,
    email: true,
    lowercase: true,
  });
  const password = validateString(body.password, 'password', errors, {
    min: 1,
    max: 72,
    trim: false,
  });

  throwIfErrors(errors);

  return {
    email: email as string,
    password: password as string,
  };
};

const signupIntoDB = async (rawPayload: unknown) => {
  const { name, email, password, role } = parseSignupInput(rawPayload);

  const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
  if (existing.rowCount && existing.rowCount > 0) {
    throw new AppError(409, 'Email already registered');
  }

  const hashPassword = await bcrypt.hash(password, 10);

  try {
    const result = await pool.query(
      `INSERT INTO users (name, email, password, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, role, created_at, updated_at`,
      [name, email, hashPassword, role],
    );
    return result.rows[0];
  } catch (error: unknown) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
      throw new AppError(409, 'Email already registered');
    }
    throw error;
  }
};

const loginUserIntoDB = async (rawPayload: unknown) => {
  const { email, password } = parseLoginInput(rawPayload);

  const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
  const user = result.rows[0];

  if (!user) {
    throw new AppError(401, 'Invalid email or password');
  }

  const matchPassword = await bcrypt.compare(password, user.password);
  if (!matchPassword) {
    throw new AppError(401, 'Invalid email or password');
  }

  const jwtPayload = { id: user.id, role: user.role };
  const token = jwt.sign(jwtPayload, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn as SignOptions['expiresIn'],
  });

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  };
};

export const authService = {
  signupIntoDB,
  loginUserIntoDB,
};
