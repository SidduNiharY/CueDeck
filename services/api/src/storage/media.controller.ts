import {
  BadRequestException,
  Body,
  Controller,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { z } from 'zod';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { StorageService } from './storage.service';

const ALLOWED_MIME = new Set([
  'image/webp',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
  'image/avif',
  'image/svg+xml',
]);

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

const base64UploadSchema = z.object({
  dataBase64: z.string().min(1),
  contentType: z.string().default('image/png'),
  prefix: z.enum(['media', 'covers', 'avatars']).optional(),
});

@Controller('media')
@UseGuards(JwtAuthGuard)
export class MediaController {
  constructor(private readonly storage: StorageService) {}

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_UPLOAD_BYTES },
    }),
  )
  async uploadMedia(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file?: Express.Multer.File,
    @Body() body?: Record<string, unknown>,
  ) {
    if (file) {
      if (!ALLOWED_MIME.has(file.mimetype.toLowerCase())) {
        throw new BadRequestException(
          `Unsupported image MIME type: ${file.mimetype}`,
        );
      }
      return this.storage.uploadBuffer(
        user.userId,
        file.buffer,
        file.mimetype,
        'media',
      );
    }

    // Fallback for Browser Extension / Mobile JSON base64 capture
    const parsed = base64UploadSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        'Provide either multipart "file" or JSON { dataBase64, contentType }',
      );
    }

    const { dataBase64, contentType, prefix } = parsed.data;
    if (!ALLOWED_MIME.has(contentType.toLowerCase())) {
      throw new BadRequestException(
        `Unsupported image MIME type: ${contentType}`,
      );
    }

    const cleaned = dataBase64.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(cleaned, 'base64');
    if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      throw new BadRequestException('Invalid or oversized base64 image payload');
    }

    return this.storage.uploadBuffer(
      user.userId,
      buffer,
      contentType,
      prefix || 'media',
    );
  }
}
