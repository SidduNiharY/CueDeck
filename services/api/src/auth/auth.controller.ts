import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { OAuthProvider } from '../database/schema';
import {
  CreateDeviceTokenDto,
  createDeviceTokenSchema,
  LoginDto,
  loginSchema,
  OAuthExchangeDto,
  oauthExchangeSchema,
  oauthProviderSchema,
  OAuthStartQueryDto,
  oauthStartQuerySchema,
  RefreshDto,
  refreshSchema,
  RegisterDto,
  registerSchema,
} from './auth.dto';
import { AuthService } from './auth.service';
import { OAuthService } from './oauth.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly oauthService: OAuthService,
  ) {}

  @Post('register')
  register(@Body(new ZodValidationPipe(registerSchema)) dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body(new ZodValidationPipe(loginSchema)) dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh(@Body(new ZodValidationPipe(refreshSchema)) dto: RefreshDto) {
    return this.authService.refresh(dto);
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  async logout(@CurrentUser() user: AuthenticatedUser) {
    await this.authService.logout(user.userId, user.deviceId);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getMe(user.userId);
  }

  @Get('devices')
  @UseGuards(JwtAuthGuard)
  listDevices(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.listDevices(user.userId);
  }

  @Post('devices/token')
  @UseGuards(JwtAuthGuard)
  createDeviceTokenCanonical(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createDeviceTokenSchema))
    dto: CreateDeviceTokenDto,
  ) {
    return this.authService.createDeviceToken(user.userId, dto);
  }

  @Post('device-token')
  @UseGuards(JwtAuthGuard)
  createDeviceToken(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createDeviceTokenSchema))
    dto: CreateDeviceTokenDto,
  ) {
    return this.authService.createDeviceToken(user.userId, dto);
  }

  @Delete('devices/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  async revokeDevice(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    await this.authService.revokeDevice(user.userId, id);
  }

  // --- OAuth 2.0 (Google & GitHub) ---
  // Static routes declared before parameterized :provider routes

  @Get('oauth/providers')
  getOAuthProviders() {
    return this.oauthService.getProvidersStatus();
  }

  @Post('oauth/exchange')
  @HttpCode(HttpStatus.OK)
  exchangeOAuthCode(
    @Body(new ZodValidationPipe(oauthExchangeSchema)) dto: OAuthExchangeDto,
  ) {
    return this.oauthService.exchangeCode(dto);
  }

  @Get('oauth/:provider')
  async startOAuth(
    @Param('provider') rawProvider: string,
    @Query(new ZodValidationPipe(oauthStartQuerySchema))
    query: OAuthStartQueryDto,
    @Res() res: Response,
  ) {
    const provider = this.parseProvider(rawProvider);
    const { redirectUrl } = await this.oauthService.buildAuthorizationRedirect(
      provider,
      query,
    );
    res.redirect(HttpStatus.FOUND, redirectUrl);
  }

  @Get('oauth/:provider/callback')
  async oauthCallback(
    @Param('provider') rawProvider: string,
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res() res: Response,
  ) {
    const provider = this.parseProvider(rawProvider);
    const { redirectUrl } = await this.oauthService.handleCallback(provider, {
      code,
      state,
      error,
    });
    res.redirect(HttpStatus.FOUND, redirectUrl);
  }

  private parseProvider(raw: string): OAuthProvider {
    const parsed = oauthProviderSchema.safeParse(raw);
    if (!parsed.success) {
      throw new BadRequestException(
        `Unsupported OAuth provider "${raw}". Supported providers: google, github`,
      );
    }
    return parsed.data;
  }
}
