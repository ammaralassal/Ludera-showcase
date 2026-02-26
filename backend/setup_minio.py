#!/usr/bin/env python3
"""
Setup script for MinIO local S3 storage.

Run this after starting docker-compose to create the required bucket.

Usage:
    python setup_minio.py
"""

import os
import sys

import boto3
from botocore.exceptions import ClientError
from dotenv import load_dotenv

load_dotenv()


def main():
    endpoint_url = os.getenv("AWS_ENDPOINT_URL", "http://localhost:9000")
    access_key = os.getenv("AWS_ACCESS_KEY_ID", "minioadmin")
    secret_key = os.getenv("AWS_SECRET_ACCESS_KEY", "minioadmin")
    region = os.getenv("AWS_REGION", "us-east-1")
    bucket_name = os.getenv("S3_BUCKET_NAME", "gameplay-clips")

    print(f"🔧 Setting up MinIO at {endpoint_url}")
    print(f"📦 Creating bucket: {bucket_name}")

    try:
        client = boto3.client(
            "s3",
            endpoint_url=endpoint_url,
            aws_access_key_id=access_key,
            aws_secret_access_key=secret_key,
            region_name=region,
        )

        # Check if bucket already exists
        try:
            client.head_bucket(Bucket=bucket_name)
            print(f"✅ Bucket '{bucket_name}' already exists")
        except ClientError:
            # Bucket doesn't exist, create it
            client.create_bucket(Bucket=bucket_name)
            print(f"✅ Bucket '{bucket_name}' created successfully")

        # Set bucket policy to allow public read (optional for dev)
        # Uncomment if you want direct access without presigned URLs
        # policy = {
        #     "Version": "2012-10-17",
        #     "Statement": [
        #         {
        #             "Effect": "Allow",
        #             "Principal": {"AWS": "*"},
        #             "Action": ["s3:GetObject"],
        #             "Resource": [f"arn:aws:s3:::{bucket_name}/*"],
        #         }
        #     ],
        # }
        # client.put_bucket_policy(Bucket=bucket_name, Policy=json.dumps(policy))
        # print(f"✅ Public read policy applied to '{bucket_name}'")

        print("\n✨ MinIO setup complete!")
        print(f"   • MinIO Console: http://localhost:9001")
        print(f"   • API Endpoint: {endpoint_url}")
        print(f"   • Username: {access_key}")
        print(f"   • Password: {secret_key}")
        print(f"\nYou can now upload clips via the API.")

    except Exception as e:
        print(f"❌ Error setting up MinIO: {e}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
