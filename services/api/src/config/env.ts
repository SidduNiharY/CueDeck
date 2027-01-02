export interface AppConfig {
  nodeEnv: string;
  port: number;
  corsOrigins: string[];
  databaseUrl: string;
  redisUrl: string;
  rabbitmqUrl: string;
  meilisearchUrl: string;
  meilisearchKey: string;
  minioEndpoint: string;
  minioPublicUrl: string;
  minioAccessKey: string;
  minioSecretKey: string;
  minioBucket: string;
  minioRegion: string;
  jwtSecret: string;
  jwtRefreshSecret: string;
  jwtAccessExpiresIn: string;
  jwtRefreshExpiresIn: string;
  otelServiceName: string;
  otelExporterEndpoint: string;
  rateLimitWindowSec: number;
  rateLimitMaxRequests: number;
  apiPublicUrl: string;
  webAppUrl: string;
  googleClientId: string;
  googleClientSecret: string;
  githubClientId: string;
  githubClientSecret: string;
  oauthAllowedExtensions: string[];
}

export function loadConfig(): AppConfig {
  const corsRaw = process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:1420,tauri://localhost';
  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: parseInt(process.env.PORT || '4000', 10),
    corsOrigins: corsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    databaseUrl:
      process.env.DATABASE_URL ||
      'postgresql://cuedeck:cuedeck_dev_password@localhost:5432/cuedeck',
    redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
    rabbitmqUrl:
      process.env.RABBITMQ_URL ||
      'amqp://cuedeck:cuedeck_dev_password@localhost:5672',
    meilisearchUrl: process.env.MEILISEARCH_URL || 'http://localhost:7700',
    meilisearchKey:
      process.env.MEILISEARCH_KEY ||
      process.env.MEILI_MASTER_KEY ||
      'cuedeck_meili_master_key',
    minioEndpoint:
      process.env.MINIO_ENDPOINT ||
      process.env.S3_ENDPOINT ||
      'http://localhost:9000',
    minioPublicUrl:
      process.env.MINIO_PUBLIC_URL ||
      process.env.MINIO_ENDPOINT ||
      process.env.S3_ENDPOINT ||
      'http://localhost:9000',
    minioAccessKey:
      process.env.MINIO_ACCESS_KEY || process.env.S3_ACCESS_KEY || 'cuedeck',
    minioSecretKey:
      process.env.MINIO_SECRET_KEY ||
      process.env.S3_SECRET_KEY ||
      'cuedeck_dev_password',
    minioBucket:
      process.env.MINIO_BUCKET || process.env.S3_BUCKET || 'cuedeck-media',
    minioRegion: process.env.MINIO_REGION || 'us-east-1',
    jwtSecret:
      process.env.JWT_SECRET || 'cuedeck-dev-jwt-secret-change-in-production',
    jwtRefreshSecret:
      process.env.JWT_REFRESH_SECRET ||
      'cuedeck-dev-refresh-secret-change-in-production',
    jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
    otelServiceName: process.env.OTEL_SERVICE_NAME || 'cuedeck-api',
    otelExporterEndpoint: process.env.OTEL_EXPORTER_OTLP_ENDPOINT || '',
    rateLimitWindowSec: parseInt(process.env.RATE_LIMIT_WINDOW_SEC || '60', 10),
    rateLimitMaxRequests: parseInt(
      process.env.RATE_LIMIT_MAX_REQUESTS || '300',
      10,
    ),
    apiPublicUrl: (
      process.env.API_PUBLIC_URL || 'http://localhost:4000'
    ).replace(/\/+$/, ''),
    webAppUrl: (process.env.WEB_APP_URL || 'http://localhost:3000').replace(
      /\/+$/,
      '',
    ),
    googleClientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
    googleClientSecret: (process.env.GOOGLE_CLIENT_SECRET || '').trim(),
    githubClientId: (process.env.GITHUB_CLIENT_ID || '').trim(),
    githubClientSecret: (process.env.GITHUB_CLIENT_SECRET || '').trim(),
    oauthAllowedExtensions: (process.env.OAUTH_ALLOWED_EXTENSIONS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  };
}
