import {
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { createHash } from 'crypto';
import { AuthService } from '../src/auth/auth.service';
import { DatabaseService } from '../src/database/database.service';

function makeChain(result: unknown) {
  const chain: Record<string, unknown> = {};
  const methods = [
    'from',
    'where',
    'limit',
    'orderBy',
    'values',
    'set',
    'returning',
  ];
  for (const m of methods) {
    chain[m] = jest.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) =>
    Promise.resolve(result).then(resolve);
  return chain;
}

describe('AuthService', () => {
  const now = new Date('2027-01-01T12:00:00.000Z');
  const mockUser = {
    id: '550e8400-e29b-41d4-a716-446655440000',
    email: 'alex@cuedeck.dev',
    passwordHash: '',
    displayName: 'Alex Rivera',
    avatarUrl: null,
    createdAt: now,
    updatedAt: now,
  };
  const mockDevice = {
    id: '660e8400-e29b-41d4-a716-446655440001',
    userId: mockUser.id,
    name: 'MacBook Pro',
    platform: 'macos' as const,
    refreshTokenHash: '',
    lastSeenAt: now,
    createdAt: now,
  };

  let jwtService: JwtService;
  let dbMock: {
    select: jest.Mock;
    insert: jest.Mock;
    update: jest.Mock;
    delete: jest.Mock;
  };
  let service: AuthService;

  beforeAll(async () => {
    mockUser.passwordHash = await bcrypt.hash('supersecret123', 4);
  });

  beforeEach(() => {
    jwtService = new JwtService({
      secret: 'cuedeck-dev-jwt-secret-change-in-production',
    });
    dbMock = {
      select: jest.fn(),
      insert: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    };
    service = new AuthService(
      { db: dbMock } as unknown as DatabaseService,
      jwtService,
    );
  });

  it('registers a new user, hashes password, creates device, and issues JWT + refresh token', async () => {
    dbMock.select.mockReturnValueOnce(makeChain([]));
    dbMock.insert
      .mockReturnValueOnce(makeChain([mockUser]))
      .mockReturnValueOnce(makeChain([mockDevice]));

    const res = await service.register({
      email: 'Alex@CueDeck.dev',
      password: 'supersecret123',
      displayName: 'Alex Rivera',
      deviceName: 'MacBook Pro',
      platform: 'macos',
    });

    expect(res.user.email).toBe('alex@cuedeck.dev');
    expect(res.device.platform).toBe('macos');
    expect(res.tokens.tokenType).toBe('Bearer');
    expect(res.tokens.accessToken).toBeTruthy();
    expect(res.tokens.refreshToken).toBeTruthy();

    const decoded = jwtService.decode(res.tokens.accessToken) as {
      sub: string;
      type: string;
      deviceId: string;
    };
    expect(decoded.sub).toBe(mockUser.id);
    expect(decoded.type).toBe('access');
    expect(decoded.deviceId).toBe(mockDevice.id);
  });

  it('rejects registration with duplicate email', async () => {
    dbMock.select.mockReturnValueOnce(makeChain([{ id: mockUser.id }]));

    await expect(
      service.register({
        email: 'alex@cuedeck.dev',
        password: 'supersecret123',
        displayName: 'Alex',
        platform: 'web',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('logs in valid user, rejects wrong password, and rejects OAuth-only user with null passwordHash', async () => {
    dbMock.select
      .mockReturnValueOnce(makeChain([mockUser]))
      .mockReturnValueOnce(makeChain([{ provider: 'google' }]));
    dbMock.insert.mockReturnValueOnce(makeChain([mockDevice]));

    const ok = await service.login({
      email: 'alex@cuedeck.dev',
      password: 'supersecret123',
      platform: 'ios',
    });
    expect(ok.tokens.accessToken).toBeTruthy();
    expect(ok.user.hasPassword).toBe(true);
    expect(ok.user.linkedProviders).toEqual(['google']);

    dbMock.select.mockReturnValueOnce(makeChain([mockUser]));
    await expect(
      service.login({
        email: 'alex@cuedeck.dev',
        password: 'wrong-password',
        platform: 'ios',
      }),
    ).rejects.toThrow(UnauthorizedException);

    // OAuth-only user with passwordHash = null must fail cleanly with 401
    dbMock.select.mockReturnValueOnce(
      makeChain([{ ...mockUser, passwordHash: null }]),
    );
    await expect(
      service.login({
        email: 'alex@cuedeck.dev',
        password: 'any-password',
        platform: 'web',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('returns linkedProviders and hasPassword from getMe', async () => {
    dbMock.select
      .mockReturnValueOnce(makeChain([{ ...mockUser, passwordHash: null }]))
      .mockReturnValueOnce(
        makeChain([{ provider: 'google' }, { provider: 'github' }]),
      );

    const me = await service.getMe(mockUser.id);
    expect(me.hasPassword).toBe(false);
    expect(me.linkedProviders).toEqual(['google', 'github']);
  });

  it('rotates refresh token and issues new AuthTokens on valid refresh', async () => {
    const rawRefresh = 'opaque-refresh-token-xyz';
    const hash = createHash('sha256').update(rawRefresh).digest('hex');

    dbMock.select
      .mockReturnValueOnce(
        makeChain([{ ...mockDevice, refreshTokenHash: hash }]),
      )
      .mockReturnValueOnce(makeChain([mockUser]));
    dbMock.update.mockReturnValueOnce(makeChain([mockDevice]));

    const tokens = await service.refresh({ refreshToken: rawRefresh });
    expect(tokens.accessToken).toBeTruthy();
    expect(tokens.refreshToken).not.toBe(rawRefresh);
    expect(tokens.tokenType).toBe('Bearer');
  });

  it('creates a long-lived device token for extension/mobile clients', async () => {
    dbMock.select.mockReturnValueOnce(makeChain([mockUser]));
    dbMock.insert.mockReturnValueOnce(
      makeChain([{ ...mockDevice, platform: 'extension', name: 'Chrome Ext' }]),
    );

    const res = await service.createDeviceToken(mockUser.id, {
      name: 'Chrome Ext',
      platform: 'extension',
    });

    expect(res.device.platform).toBe('extension');
    const decoded = jwtService.decode(res.token) as {
      sub: string;
      type: string;
    };
    expect(decoded.sub).toBe(mockUser.id);
    expect(decoded.type).toBe('device');
  });
});
