#!/usr/bin/env python3
"""Debug script to test the upload flow step by step."""

import sys
import io
from uuid import UUID
from dotenv import load_dotenv

load_dotenv()

# Test imports
print("Testing imports...")
try:
    from services.video_validation import validate_clip
    print("✅ video_validation imported")
except Exception as e:
    print(f"❌ Failed to import video_validation: {e}")
    sys.exit(1)

try:
    from services import s3 as s3_service
    print("✅ s3 service imported")
except Exception as e:
    print(f"❌ Failed to import s3 service: {e}")
    import traceback
    traceback.print_exc()
    sys.exit(1)

# Test S3 configuration
print("\n📋 S3 Configuration:")
print(f"  S3_BUCKET_NAME: {s3_service.S3_BUCKET_NAME}")
print(f"  AWS_ENDPOINT_URL: {s3_service.AWS_ENDPOINT_URL}")
print(f"  AWS_REGION: {s3_service.AWS_REGION}")

# Test S3 client creation
print("\n🔧 Testing S3 client creation...")
try:
    client = s3_service._get_client()
    print("✅ S3 client created")

    # Test bucket access
    print("\n📦 Testing bucket access...")
    client.head_bucket(Bucket=s3_service.S3_BUCKET_NAME)
    print(f"✅ Bucket '{s3_service.S3_BUCKET_NAME}' is accessible")
except Exception as e:
    print(f"❌ S3 client/bucket error: {e}")
    import traceback
    traceback.print_exc()
    sys.exit(1)

# Test upload to S3
print("\n📤 Testing S3 upload...")
try:
    test_clip_id = UUID("99999999-9999-9999-9999-999999999999")
    test_data = b"test video data"
    test_file = io.BytesIO(test_data)

    s3_key = s3_service.upload_clip(
        file_obj=test_file,
        clip_id=test_clip_id,
        content_length=len(test_data)
    )
    print(f"✅ Test file uploaded to: {s3_key}")

    # Clean up test file
    s3_service.delete_clip(test_clip_id)
    print("✅ Test file cleaned up")

except Exception as e:
    print(f"❌ Upload test failed: {e}")
    import traceback
    traceback.print_exc()
    sys.exit(1)

print("\n✨ All tests passed!")
