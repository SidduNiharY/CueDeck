package storage

import (
	"bytes"
	"context"
	"fmt"

	"github.com/minio/minio-go/v7"
	"github.com/minio/minio-go/v7/pkg/credentials"
)

// ObjectStore abstracts MinIO/S3 uploads for testability.
type ObjectStore interface {
	Ping(ctx context.Context) error
	PutObject(ctx context.Context, key string, data []byte, contentType string) error
	Bucket() string
}

// MinIOStore implements ObjectStore using minio-go/v7.
type MinIOStore struct {
	client *minio.Client
	bucket string
	region string
}

// NewMinIOStore creates a MinIO client and ensures the target bucket exists.
func NewMinIOStore(ctx context.Context, endpoint, accessKey, secretKey, bucket, region string, useSSL bool) (*MinIOStore, error) {
	client, err := minio.New(endpoint, &minio.Options{
		Creds:  credentials.NewStaticV4(accessKey, secretKey, ""),
		Secure: useSSL,
		Region: region,
	})
	if err != nil {
		return nil, fmt.Errorf("create minio client: %w", err)
	}

	s := &MinIOStore{
		client: client,
		bucket: bucket,
		region: region,
	}

	exists, err := client.BucketExists(ctx, bucket)
	if err != nil {
		return nil, fmt.Errorf("check minio bucket %q: %w", bucket, err)
	}
	if !exists {
		if err := client.MakeBucket(ctx, bucket, minio.MakeBucketOptions{Region: region}); err != nil {
			// Ignore race if minio-init created the bucket simultaneously.
			if existsAfter, err2 := client.BucketExists(ctx, bucket); err2 != nil || !existsAfter {
				return nil, fmt.Errorf("create minio bucket %q: %w", bucket, err)
			}
		}
	}
	return s, nil
}

// Bucket returns the configured bucket name.
func (s *MinIOStore) Bucket() string {
	return s.bucket
}

// Ping verifies bucket accessibility.
func (s *MinIOStore) Ping(ctx context.Context) error {
	exists, err := s.client.BucketExists(ctx, s.bucket)
	if err != nil {
		return err
	}
	if !exists {
		return fmt.Errorf("bucket %q does not exist", s.bucket)
	}
	return nil
}

// PutObject uploads bytes permanently with long-lived immutable cache headers.
func (s *MinIOStore) PutObject(ctx context.Context, key string, data []byte, contentType string) error {
	reader := bytes.NewReader(data)
	opts := minio.PutObjectOptions{
		ContentType:  contentType,
		CacheControl: "public, max-age=31536000, immutable",
	}
	_, err := s.client.PutObject(ctx, s.bucket, key, reader, int64(len(data)), opts)
	if err != nil {
		return fmt.Errorf("put object %s/%s: %w", s.bucket, key, err)
	}
	return nil
}
