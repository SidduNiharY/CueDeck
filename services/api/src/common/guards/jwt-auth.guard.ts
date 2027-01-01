import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { loadConfig } from '../../config/env';
import { AuthenticatedUser } from '../decorators/current-user.decorator';

export interface JwtPayload {
  sub: string;
  email: string;
  deviceId?: string;
  type: 'access' | 'device';
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  private readonly jwtSecret = loadConfig().jwtSecret;

  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();
    const token = this.extractToken(request);

    if (!token) {
      throw new UnauthorizedException('Missing authorization token');
    }

    try {
      const payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret: this.jwtSecret,
      });
      if (payload.type !== 'access' && payload.type !== 'device') {
        throw new UnauthorizedException('Invalid token type');
      }
      request.user = {
        userId: payload.sub,
        email: payload.email,
        deviceId: payload.deviceId,
      };
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired authorization token');
    }
  }

  private extractToken(request: Request): string | undefined {
    const authHeader = request.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.slice(7).trim();
    }
    const apiKey = request.headers['x-cuedeck-token'];
    if (typeof apiKey === 'string' && apiKey.trim()) {
      return apiKey.trim();
    }
    return undefined;
  }
}
