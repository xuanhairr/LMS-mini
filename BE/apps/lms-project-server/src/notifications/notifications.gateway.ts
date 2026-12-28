import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayInit,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { Logger } from '@nestjs/common';

@WebSocketGateway({
  cors: {
    origin: '*',
  },
  namespace: '/notifications',
})
export class NotificationsGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(NotificationsGateway.name);
  // Map userId -> socketId
  private connectedUsers = new Map<string, string>();

  constructor(private readonly jwtService: JwtService) {}

  afterInit(server: Server) {
    server.use((client: Socket, next) => {
      try {
        const token =
          client.handshake.auth?.token ||
          client.handshake.headers?.authorization?.replace('Bearer ', '');

        if (!token) {
          return next(new Error('Unauthorized: missing token'));
        }

        const payload = this.jwtService.verify(token, {
          secret: process.env.JWT_SECRET_KEY || 'secret',
        });

        client.data.userId = payload.id;
        return next();
      } catch (err) {
        this.logger.warn(`Unauthorized WS handshake attempt: ${(err as Error).message}`);
        return next(new Error('Unauthorized: invalid token'));
      }
    });
  }

  async handleConnection(client: Socket) {
    const userId = client.data.userId;
    if (!userId) {
      client.disconnect();
      return;
    }

    // Join room riêng của user
    client.join(`user:${userId}`);
    this.connectedUsers.set(userId, client.id);

    this.logger.log(`User ${userId} connected (socketId: ${client.id})`);
  }

  handleDisconnect(client: Socket) {
    const userId = client.data.userId;
    if (userId) {
      this.connectedUsers.delete(userId);
      this.logger.log(`User ${userId} disconnected`);
    }
  }

  /**
   * Gửi thông báo tới một user cụ thể theo userId
   */
  emitToUser(userId: string, event: string, payload: any) {
    this.server.to(`user:${userId}`).emit(event, payload);
  }

  /**
   * Kiểm tra user có đang online không
   */
  isOnline(userId: string): boolean {
    return this.connectedUsers.has(userId);
  }
}
