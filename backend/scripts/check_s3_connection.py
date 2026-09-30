#!/usr/bin/env python3
"""Test S3/MinIO connection with current environment."""

import sys
from dotenv import load_dotenv
load_dotenv()

import os
import boto3
from botocore.exceptions import ClientError

def main():
    print("🔍 Testing S3/MinIO connection...")
    print(f"AWS_ACCESS_KEY_ID: {os.getenv('AWS_ACCESS_KEY_ID')}")
    print(f"AWS_SECRET_ACCESS_KEY: {'***' + os.getenv('AWS_SECRET_ACCESS_KEY', '')[-4:] if os.getenv('AWS_SECRET_ACCESS_KEY') else 'NOT SET'}")
    print(f"AWS_REGION: {os.getenv('AWS_REGION')}")
    print(f"AWS_ENDPOINT_URL: {os.getenv('AWS_ENDPOINT_URL')}")
    print(f"S3_BUCKET_NAME: {os.getenv('S3_BUCKET_NAME')}")
    print()

    try:
        # Try to create S3 client
        config = {"region_name": os.getenv("AWS_REGION", "us-east-1")}
        endpoint = os.getenv("AWS_ENDPOINT_URL")
        if endpoint:
            config["endpoint_url"] = endpoint

        print(f"Creating boto3 client with config: {config}")
        client = boto3.client("s3", **config)
        print("boto3 client created successfully")
        print()

        # List buckets
        print("Listing buckets...")
        response = client.list_buckets()
        buckets = [b["Name"] for b in response["Buckets"]]
        print(f"Found buckets: {buckets}")
        print()

        # Check specific bucket
        bucket_name = os.getenv("S3_BUCKET_NAME", "gameplay-clips")
        print(f"Checking bucket '{bucket_name}'...")
        try:
            client.head_bucket(Bucket=bucket_name)
            print(f"Bucket '{bucket_name}' exists and is accessible")

            # List objects
            result = client.list_objects_v2(Bucket=bucket_name, MaxKeys=10)
            count = result.get("KeyCount", 0)
            print(f"Bucket contains {count} objects")

        except ClientError as e:
            print(f"Bucket check failed: {e}")
            return 1

        print("\nAll S3/MinIO connection tests passed!")
        return 0

    except Exception as e:
        print(f"\nError: {type(e).__name__}: {e}")
        import traceback
        traceback.print_exc()
        return 1


if __name__ == "__main__":
    sys.exit(main())
