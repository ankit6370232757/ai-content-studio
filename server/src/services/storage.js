import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const region = process.env.S3_REGION;
const accessKeyId = process.env.S3_ACCESS_KEY_ID;
const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
const hasAccessKey = Boolean(accessKeyId && secretAccessKey);
const hasPartialCredentials = Boolean(accessKeyId) !== Boolean(secretAccessKey);
const isPlaceholder = value => /^(?:not-configured|your_|xxxxxxxx|AKIA\.\.\.|\.{3})/i.test(value || '');
const hasPlaceholderCredentials = isPlaceholder(accessKeyId) || isPlaceholder(secretAccessKey);
const client = region && !hasPartialCredentials && !hasPlaceholderCredentials
  ? new S3Client({
      region,
      ...(hasAccessKey ? { credentials: { accessKeyId, secretAccessKey } } : {})
    })
  : null;

export async function putObject({ bucket, key, body, contentType }) {
  if (!client || !bucket || isPlaceholder(bucket)) {
    const error = new Error('Media storage is not configured. Add a valid S3 region and bucket to the server environment.');
    error.code = 'STORAGE_NOT_CONFIGURED';
    throw error;
  }
  if (hasPartialCredentials) {
    const error = new Error('Configure both S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY, or omit both to use the AWS default credential provider.');
    error.code = 'STORAGE_NOT_CONFIGURED';
    throw error;
  }

  const uploader = new Upload({
    client,
    params: {
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: contentType
    },
  });
  await uploader.done();
  return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: 3600 });
}
