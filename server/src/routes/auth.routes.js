import { Router } from 'express';
import { z } from 'zod';
import User from '../models/User.js';
import { createSession, destroySession, hashPassword, isAdminEmail, publicUser, requireAuth, verifyPassword } from '../auth.js';

const router = Router();
const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254).transform(value => value.toLowerCase()),
  password: z.string().min(10).max(128)
});
const loginSchema = z.object({
  email: z.string().trim().email().max(254).transform(value => value.toLowerCase()),
  password: z.string().min(1).max(128)
});

router.post('/auth/register', async (req, res, next) => {
  try {
    const body = registerSchema.parse(req.body);
    const { salt, hash } = await hashPassword(body.password);
    const user = await User.create({
      name: body.name,
      email: body.email,
      passwordSalt: salt,
      passwordHash: hash,
      role: isAdminEmail(body.email) ? 'admin' : 'user'
    });
    await createSession(user, res);
    res.status(201).json({ user: publicUser(user) });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    next(error);
  }
});

router.post('/auth/login', async (req, res, next) => {
  try {
    const body = loginSchema.parse(req.body);
    const user = await User.findOne({ email: body.email });
    if (!user || !(await verifyPassword(body.password, user.passwordSalt, user.passwordHash))) {
      return res.status(401).json({ error: 'Email or password is incorrect.' });
    }
    user.role = isAdminEmail(user.email) ? 'admin' : 'user';
    await user.save();
    await createSession(user, res);
    res.json({ user: publicUser(user) });
  } catch (error) {
    next(error);
  }
});

router.post('/auth/logout', async (req, res, next) => {
  try {
    await destroySession(req, res);
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

router.get('/auth/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

router.patch('/auth/profile', requireAuth, async (req, res, next) => {
  try {
    const body = z.object({ name: z.string().trim().min(2).max(80) }).parse(req.body);
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: body },
      { new: true, runValidators: true }
    );
    if (!user) return res.status(404).json({ error: 'Account not found.' });
    res.json({ user: publicUser(user) });
  } catch (error) {
    next(error);
  }
});

export default router;
