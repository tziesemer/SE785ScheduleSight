/**
 * @fileoverview Provides utility functions for initializing and managing a Socket.IO server with JWT authentication.
 * @module utils/socket
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */



import { Server as HttpServer } from 'http';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { Account } from '../models/Account';
import logger from './logger';

interface SocketJwtPayload {
  accountId: string;
  scope?: string;
}

let io: Server | null = null;

export const initSocketServer = (httpServer: HttpServer): Server => {
  io = new Server(httpServer, {
    cors: {
      origin: '*',
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const authToken =
        typeof socket.handshake.auth?.token === 'string'
          ? socket.handshake.auth.token
          : undefined;

      const headerToken =
        typeof socket.handshake.headers.authorization === 'string' &&
        socket.handshake.headers.authorization.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.split(' ')[1]
          : undefined;

      const token = authToken || headerToken;
      if (!token) {
        return next(new Error('Authentication required.'));
      }

      const decoded = jwt.verify(
        token,
        process.env.JWT_SECRET || 'fallback_secret'
      ) as SocketJwtPayload;

      if (decoded.scope === 'FORCE_PASSWORD_CHANGE') {
        return next(new Error('Password change required.'));
      }

      const account = await Account.findById(decoded.accountId).select('-password');
      if (!account || account.accountStatus === 'inactive' || !account.profile) {
        return next(new Error('Unauthorized account.'));
      }

      socket.data.profileId = account.profile.toString();
      socket.data.accountType = account.accountType;
      next();
    } catch {
      next(new Error('Invalid authentication token.'));
    }
  });

  io.on('connection', (socket) => {
    const profileId: string = socket.data.profileId;
    socket.join(profileId);
    logger.info('socket_connected', {
      socketId: socket.id,
      profileId,
      accountType: socket.data.accountType,
    });
  });

  return io;
};

export const emitToProfile = (profileId: string, event: string, payload: unknown): void => {
  if (!io) return;
  io.to(profileId).emit(event, payload);
};