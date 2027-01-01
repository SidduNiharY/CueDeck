import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  CreateDeviceTokenDto,
  createDeviceTokenSchema,
  LoginDto,
  loginSchema,
  RefreshDto,
  refreshSchema,
  RegisterDto,
  registerSchema,
} from './auth.dto';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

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
}
