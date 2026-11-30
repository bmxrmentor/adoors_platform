import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Logger } from '@nestjs/common';
import { assertSafeKey, FileStorage, UploadInstructions } from './file-storage';

export interface S3Config {
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

/** S3 privado: sube con presigned POST y se ve con presigned GET de pocos minutos. */
export class S3Storage implements FileStorage {
  readonly provider = 'S3' as const;
  private readonly logger = new Logger('S3');
  readonly client: S3Client;

  constructor(private readonly cfg: S3Config, client?: S3Client) {
    this.client =
      client ?? new S3Client({ region: cfg.region, credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey } });
  }

  async createUpload(input: { key: string; mime: string; maxBytes: number }): Promise<UploadInstructions> {
    const { url, fields } = await createPresignedPost(this.client, {
      Bucket: this.cfg.bucket,
      Key: assertSafeKey(input.key),
      Conditions: [['content-length-range', 1, input.maxBytes], ['eq', '$Content-Type', input.mime]],
      Fields: { 'Content-Type': input.mime },
      Expires: 15 * 60,
    });
    return { method: 'POST_FORM', uploadUrl: url, fields };
  }

  async put(input: { key: string; body: Buffer; mime: string }) {
    await this.client.send(new PutObjectCommand({ Bucket: this.cfg.bucket, Key: assertSafeKey(input.key), Body: input.body, ContentType: input.mime }));
  }

  async head(key: string) {
    try {
      const out = await this.client.send(new HeadObjectCommand({ Bucket: this.cfg.bucket, Key: assertSafeKey(key) }));
      return { sizeBytes: Number(out.ContentLength ?? 0), contentType: out.ContentType ?? null };
    } catch (error: any) {
      if (error?.$metadata?.httpStatusCode === 404 || error?.name === 'NotFound') return null;
      throw error;
    }
  }

  async readStart(key: string, bytes: number) {
    const out = await this.client.send(new GetObjectCommand({ Bucket: this.cfg.bucket, Key: assertSafeKey(key), Range: `bytes=0-${bytes - 1}` }));
    return Buffer.from((await out.Body?.transformToByteArray()) ?? []);
  }

  signedUrl(input: { key: string; mime: string; ttlSeconds: number }) {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.cfg.bucket, Key: assertSafeKey(input.key), ResponseContentType: input.mime, ResponseContentDisposition: 'inline' }),
      { expiresIn: input.ttlSeconds },
    );
  }

  async remove(key: string) {
    try {
      await this.client.send(new DeleteObjectCommand({ Bucket: this.cfg.bucket, Key: assertSafeKey(key) }));
    } catch (error: any) {
      this.logger.warn(`No se pudo borrar ${key}: ${error?.message}`);
    }
  }
}
