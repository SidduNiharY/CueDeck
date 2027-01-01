import {
  CreateBucketCommand,
  DeleteObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { loadConfig } from '../config/env';

export interface UploadedAsset {
  key: string;
  url: string;
  contentType: string;
  sizeBytes: number;
  blurhash: string | null;
}

const MIME_EXT_MAP: Record<string, string> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'image/avif': 'avif',
};

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private readonly config = loadConfig();
  private readonly s3: S3Client;

  constructor() {
    this.s3 = new S3Client({
      endpoint: this.config.minioEndpoint,
      region: this.config.minioRegion,
      forcePathStyle: true,
      credentials: {
        accessKeyId: this.config.minioAccessKey,
        secretAccessKey: this.config.minioSecretKey,
      },
    });
  }

  async onModuleInit(): Promise<void> {
    if (process.env.NODE_ENV === 'test') {
      return;
    }
    await this.ensureBucket().catch((err: Error) => {
      this.logger.warn(`MinIO bucket check skipped: ${err.message}`);
    });
  }

  async ensureBucket(): Promise<void> {
    try {
      await this.s3.send(
        new HeadBucketCommand({ Bucket: this.config.minioBucket }),
      );
    } catch {
      await this.s3.send(
        new CreateBucketCommand({ Bucket: this.config.minioBucket }),
      );
      this.logger.log(`Created MinIO bucket "${this.config.minioBucket}"`);
    }
  }

  resolvePublicUrl(keyOrUrl: string | null | undefined): string | null {
    if (!keyOrUrl) return null;
    if (
      keyOrUrl.startsWith('http://') ||
      keyOrUrl.startsWith('https://') ||
      keyOrUrl.startsWith('data:')
    ) {
      return keyOrUrl;
    }
    const base = this.config.minioPublicUrl.replace(/\/+$/, '');
    const normalizedKey = keyOrUrl.replace(/^\/+/, '');
    if (base.endsWith(`/${this.config.minioBucket}`)) {
      return `${base}/${normalizedKey}`;
    }
    return `${base}/${this.config.minioBucket}/${normalizedKey}`;
  }

  async uploadBuffer(
    userId: string,
    buffer: Buffer,
    contentType: string,
    prefix = 'media',
  ): Promise<UploadedAsset> {
    const ext = MIME_EXT_MAP[contentType.toLowerCase()] || 'bin';
    const key =
      prefix === 'media'
        ? `media/${userId}/uploads/${randomUUID()}.${ext}`
        : `${prefix}/${userId}/${randomUUID()}.${ext}`;

    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.config.minioBucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    );

    return {
      key,
      url: this.resolvePublicUrl(key) as string,
      contentType,
      sizeBytes: buffer.length,
      blurhash: null,
    };
  }

  async deleteObject(key: string): Promise<void> {
    if (!key || key.startsWith('http://') || key.startsWith('https://')) {
      return;
    }
    await this.s3
      .send(
        new DeleteObjectCommand({
          Bucket: this.config.minioBucket,
          Key: key,
        }),
      )
      .catch((err: Error) => {
        this.logger.warn(`Failed to delete object ${key}: ${err.message}`);
      });
  }
}
