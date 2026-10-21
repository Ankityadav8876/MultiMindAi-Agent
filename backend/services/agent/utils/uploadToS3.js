import { PutObjectCommand } from "@aws-sdk/client-s3"
import { s3 } from "../config/s3.js"

export const uploadToS3 = async (filename, buffer, contentType) => {
  const bucket = process.env.AWS_BUCKET_NAME?.trim();
  if (!bucket) {
    throw new Error(
      "AWS_BUCKET_NAME is not configured for the agent service. Set it to the name of an existing S3 bucket.",
    );
  }

  if (typeof filename !== "string" || !filename.trim()) {
    throw new TypeError("A non-empty S3 object filename is required.");
  }
  if (!Buffer.isBuffer(buffer) && !(buffer instanceof Uint8Array)) {
    throw new TypeError("S3 upload body must be a Buffer or Uint8Array.");
  }
  if (buffer.byteLength === 0) {
    throw new Error("Cannot upload an empty file to S3.");
  }
  if (typeof contentType !== "string" || !contentType.trim()) {
    throw new TypeError("A valid content type is required for the S3 upload.");
  }

  try {
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Body: buffer,
        Key: filename.trim(),
        ContentType: contentType.trim(),
      }),
    );
  } catch (error) {
    if (["InvalidBucketName", "NoSuchBucket", "PermanentRedirect", "AuthorizationHeaderMalformed"].includes(error?.name)) {
      throw new Error(
        `S3 could not upload to bucket "${bucket}". Check that AWS_BUCKET_NAME is the exact name of an existing bucket and AWS_REGION matches the bucket's region.`,
        { cause: error },
      );
    }
    if (["AccessDenied", "InvalidAccessKeyId", "SignatureDoesNotMatch"].includes(error?.name)) {
      throw new Error(
        "S3 rejected the upload credentials or permissions. Check the agent service AWS credentials and grant permission to put objects in this bucket.",
        { cause: error },
      );
    }
    throw error instanceof Error ? error : new Error("S3 upload failed.", { cause: error });
  }
  return filename.trim();
};
