import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { and, desc, eq } from 'drizzle-orm';
import { loadConfig } from '../config/env';
import { DatabaseService } from '../database/database.service';
import {
  DeviceRow,
  devices,
  oauthAccounts,
  OAuthProvider,
  UserRow,
  users,
} from '../database/schema';
import {
  CreateDeviceTokenDto,
  LoginDto,
  RefreshDto,
  RegisterDto,
} from './auth.dto';

export interface AuthUserView {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  linkedProviders: OAuthProvider[];
  hasPassword: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DeviceView {
  id: string;
  userId: string;
  name: string;
  platform: DeviceRow['platform'];
  lastSeenAt: string;
  createdAt: string;
}

export interface AuthResponseView {
  user: AuthUserView;
  device: DeviceView;
  deviceId: string;
  tokens: {
    accessToken: string;
    refreshToken: string;
    expiresInSeconds: number;
    tokenType: 'Bearer';
  };
}

@Injectable()
export class AuthService {
  private readonly config = loadConfig();

  constructor(
    private readonly database: DatabaseService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponseView> {
    const email = dto.email.toLowerCase();
    const existing = await this.database.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existing.length > 0) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const [user] = await this.database.db
      .insert(users)
      .values({
        email,
        passwordHash,
        displayName: dto.displayName,
      })
      .returning();

    return this.issueSessionForUser(
      user,
      dto.deviceName || `${dto.platform} client`,
      dto.platform,
      [],
    );
  }

  async login(dto: LoginDto): Promise<AuthResponseView> {
    const email = dto.email.toLowerCase();
    const [user] = await this.database.db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    // Reject cleanly when user does not exist or is an OAuth-only user (password_hash IS NULL)
    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const linkedProviders = await this.getLinkedProviders(user.id);

    return this.issueSessionForUser(
      user,
      dto.deviceName || `${dto.platform} client`,
      dto.platform,
      linkedProviders,
    );
  }

  async refresh(dto: RefreshDto): Promise<AuthResponseView['tokens']> {
    const incomingHash = this.hashToken(dto.refreshToken);

    const conditions = [eq(devices.refreshTokenHash, incomingHash)];
    if (dto.deviceId) {
      conditions.push(eq(devices.id, dto.deviceId));
    }

    const [device] = await this.database.db
      .select()
      .from(devices)
      .where(and(...conditions))
      .limit(1);

    if (!device) {
      throw new UnauthorizedException('Invalid or revoked refresh token');
    }

    const [user] = await this.database.db
      .select()
      .from(users)
      .where(eq(users.id, device.userId))
      .limit(1);

    if (!user) {
      throw new UnauthorizedException('User account no longer exists');
    }

    // Rotate refresh token
    const nextRefreshToken = this.generateOpaqueToken();
    const nextRefreshHash = this.hashToken(nextRefreshToken);
    const now = new Date();

    const [updatedDevice] = await this.database.db
      .update(devices)
      .set({
        refreshTokenHash: nextRefreshHash,
        lastSeenAt: now,
      })
      .where(eq(devices.id, device.id))
      .returning();

    const accessToken = await this.signAccessToken(user, updatedDevice.id);

    return {
      accessToken,
      refreshToken: nextRefreshToken,
      expiresInSeconds: this.parseExpiresInSeconds(
        this.config.jwtAccessExpiresIn,
      ),
      tokenType: 'Bearer',
    };
  }

  async logout(userId: string, deviceId?: string): Promise<{ ok: boolean }> {
    if (deviceId) {
      await this.database.db
        .delete(devices)
        .where(and(eq(devices.id, deviceId), eq(devices.userId, userId)));
    }
    return { ok: true };
  }

  async getMe(userId: string): Promise<AuthUserView> {
    const [user] = await this.database.db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const linkedProviders = await this.getLinkedProviders(user.id);
    return this.serializeUser(user, linkedProviders);
  }

  async listDevices(userId: string): Promise<DeviceView[]> {
    const rows = await this.database.db
      .select()
      .from(devices)
      .where(eq(devices.userId, userId))
      .orderBy(desc(devices.lastSeenAt));

    return rows.map((d) => this.serializeDevice(d));
  }

  async revokeDevice(
    userId: string,
    deviceId: string,
  ): Promise<{ deleted: boolean }> {
    const deleted = await this.database.db
      .delete(devices)
      .where(and(eq(devices.id, deviceId), eq(devices.userId, userId)))
      .returning({ id: devices.id });

    if (deleted.length === 0) {
      throw new NotFoundException('Device not found');
    }

    return { deleted: true };
  }

  async createDeviceToken(
    userId: string,
    dto: CreateDeviceTokenDto,
  ): Promise<{
    device: DeviceView;
    token: string;
    expiresAt: string;
  }> {
    const [user] = await this.database.db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const opaque = this.generateOpaqueToken();
    const [device] = await this.database.db
      .insert(devices)
      .values({
        userId,
        name: dto.name,
        platform: dto.platform,
        refreshTokenHash: this.hashToken(opaque),
      })
      .returning();

    const expiresInDays = 365;
    const token = await this.jwtService.signAsync(
      {
        sub: user.id,
        email: user.email,
        deviceId: device.id,
        type: 'device',
      },
      {
        secret: this.config.jwtSecret,
        expiresIn: `${expiresInDays}d`,
      },
    );

    const expiresAt = new Date(
      Date.now() + expiresInDays * 24 * 60 * 60 * 1000,
    ).toISOString();

    return {
      device: this.serializeDevice(device),
      token,
      expiresAt,
    };
  }

  async getLinkedProviders(userId: string): Promise<OAuthProvider[]> {
    const rows = await this.database.db
      .select({ provider: oauthAccounts.provider })
      .from(oauthAccounts)
      .where(eq(oauthAccounts.userId, userId));

    return Array.from(new Set(rows.map((r) => r.provider)));
  }

  async issueSessionForUser(
    user: UserRow,
    deviceName: string,
    platform: DeviceRow['platform'],
    linkedProviders?: OAuthProvider[],
  ): Promise<AuthResponseView> {
    const refreshToken = this.generateOpaqueToken();
    const refreshTokenHash = this.hashToken(refreshToken);

    const [device] = await this.database.db
      .insert(devices)
      .values({
        userId: user.id,
        name: deviceName,
        platform,
        refreshTokenHash,
      })
      .returning();

    const accessToken = await this.signAccessToken(user, device.id);
    const providers =
      linkedProviders ?? (await this.getLinkedProviders(user.id));

    return {
      user: this.serializeUser(user, providers),
      device: this.serializeDevice(device),
      deviceId: device.id,
      tokens: {
        accessToken,
        refreshToken,
        expiresInSeconds: this.parseExpiresInSeconds(
          this.config.jwtAccessExpiresIn,
        ),
        tokenType: 'Bearer',
      },
    };
  }

  private async signAccessToken(
    user: UserRow,
    deviceId: string,
  ): Promise<string> {
    return this.jwtService.signAsync(
      {
        sub: user.id,
        email: user.email,
        deviceId,
        type: 'access',
      },
      {
        secret: this.config.jwtSecret,
        expiresIn: this.config.jwtAccessExpiresIn,
      },
    );
  }

  private generateOpaqueToken(): string {
    return randomBytes(48).toString('base64url');
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private parseExpiresInSeconds(expr: string): number {
    const match = /^(\d+)([smhd]?)$/i.exec(expr.trim());
    if (!match) return 900;
    const val = parseInt(match[1], 10);
    const unit = match[2].toLowerCase();
    if (unit === 'm') return val * 60;
    if (unit === 'h') return val * 3600;
    if (unit === 'd') return val * 86400;
    return val;
  }

  private serializeUser(
    user: UserRow,
    linkedProviders: OAuthProvider[],
  ): AuthUserView {
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl ?? null,
      linkedProviders,
      hasPassword: Boolean(user.passwordHash),
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    };
  }

  private serializeDevice(device: DeviceRow): DeviceView {
    return {
      id: device.id,
      userId: device.userId,
      name: device.name,
      platform: device.platform,
      lastSeenAt: device.lastSeenAt.toISOString(),
      createdAt: device.createdAt.toISOString(),
    };
  }
}
