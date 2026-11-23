"""
AWS S3 service helpers for gameplay clip storage.
"""

from __future__ import annotations

import logging
import os
from typing import BinaryIO
from uuid import UUID

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

logger = logging.getLogger(__name__)


AWS_REGION: str = os.getenv("AWS_REGION", "us-east-1")
S3_BUCKET_NAME: str = os.getenv("S3_BUCKET_NAME", "")
S3_CLIPS_PREFIX: str = os.getenv("S3_CLIPS_PREFIX", "clips")
# How long (seconds) a presigned GET URL remains valid.
PRESIGNED_URL_EXPIRY: int = int(os.getenv("S3_PRESIGNED_URL_EXPIRY", "3600"))

# Custom endpoint for MinIO / S3-compatible storage (leave empty for AWS S3)
AWS_ENDPOINT_URL: str = os.getenv("AWS_ENDPOINT_URL", "")

# Optional: CloudFront distribution domain for public delivery.
# If set, playback URLs will use CloudFront instead of S3 presigned URLs.
CLOUDFRONT_DOMAIN: str = os.getenv("CLOUDFRONT_DOMAIN", "")

# Lazily-initialised singleton client.
_client: boto3.client | None = None


def _get_client() -> "boto3.client":
    """Return a configured boto3 S3 client (cached singleton).

    Credentials are resolved automatically by boto3 via the standard
    provider chain: environment variables -> ~/.aws/credentials -> IAM role.

    If AWS_ENDPOINT_URL is set (for MinIO), boto3 will connect to that
    endpoint instead of AWS S3.
    """
    global _client
    if _client is not None:
        return _client

    if not S3_BUCKET_NAME:
        raise RuntimeError(
            "S3_BUCKET_NAME environment variable is not set. "
            "Configure it before attempting video uploads."
        )

    # SigV4 is what Cloudflare R2 accepts for presigned URLs; MinIO and AWS
    # accept it too. On R2 set AWS_REGION=auto.
    config: dict = {
        "region_name": AWS_REGION,
        "config": Config(signature_version="s3v4"),
    }
    if AWS_ENDPOINT_URL:
        config["endpoint_url"] = AWS_ENDPOINT_URL

    _client = boto3.client("s3", **config)
    return _client


def clip_s3_key(clip_id: UUID) -> str:
    return f"{S3_CLIPS_PREFIX}/{clip_id}/gameplay.mp4"


def upload_clip(file_obj: BinaryIO, clip_id: UUID, content_length: int) -> str:
    key = clip_s3_key(clip_id)
    client = _get_client()

    logger.info("Uploading clip %s to s3://%s/%s (%d bytes)", clip_id, S3_BUCKET_NAME, key, content_length)

    client.upload_fileobj(
        file_obj,
        S3_BUCKET_NAME,
        key,
        ExtraArgs={
            "ContentType": "video/mp4",
            "ContentDisposition": "inline",
        },
    )

    logger.info("Upload complete for clip %s", clip_id)
    return key


def generate_playback_url(clip_id: UUID) -> str:
    key = clip_s3_key(clip_id)
    client = _get_client()
    url: str = client.generate_presigned_url(
        "get_object",
        Params={"Bucket": S3_BUCKET_NAME, "Key": key},
        ExpiresIn=PRESIGNED_URL_EXPIRY,
    )
    return url


def delete_clip(clip_id: UUID) -> None:
    key = clip_s3_key(clip_id)
    client = _get_client()

    logger.info("Deleting s3://%s/%s", S3_BUCKET_NAME, key)
    try:
        client.delete_object(Bucket=S3_BUCKET_NAME, Key=key)
    except ClientError as exc:
        logger.error("Failed to delete S3 object %s: %s", key, exc)
        raise
