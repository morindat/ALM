import { S3Client } from "@aws-sdk/client-s3";

const encodeKey = (key: string): string =>
  key
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");

export function s3Region(): string {
  return process.env.S3_REGION || process.env.AWS_REGION || "ap-south-1";
}

export function s3Bucket(): string {
  const bucket = process.env.S3_BUCKET?.trim();
  if (!bucket) throw new Error("S3 storage is not configured.");
  return bucket;
}

export function s3Client(): S3Client {
  const endpoint = process.env.S3_ENDPOINT?.trim();
  const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim();

  return new S3Client({
    region: s3Region(),
    // On ECS, omit these and let the SDK use the task role from the default
    // provider chain. Static keys are only for local S3-compatible storage.
    ...(accessKeyId && secretAccessKey
      ? { credentials: { accessKeyId, secretAccessKey } }
      : {}),
    ...(endpoint
      ? {
          endpoint,
          forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== "false",
        }
      : {}),
  });
}

export function publicObjectUrl(key: string): string {
  const base = process.env.S3_PUBLIC_BASE_URL?.trim();
  if (!base) throw new Error("S3_PUBLIC_BASE_URL is not configured.");
  return `${base.replace(/\/+$/, "")}/${encodeKey(key)}`;
}
