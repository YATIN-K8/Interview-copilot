from typing import BinaryIO
import os
import logging
from google.cloud import storage
from app.config import get_settings

logger = logging.getLogger(__name__)

def get_gcs_client():
    try:
        # Tries standard Application Default Credentials (ADC)
        return storage.Client()
    except Exception as e:
        logger.warning(f"Failed to initialize GCS client with ADC: {e}")
        return None

def upload_file_to_gcs(bucket_name: str, destination_blob_name: str, content: bytes | BinaryIO) -> str | None:
    """
    Uploads a file's bytes to Google Cloud Storage.
    Returns the gcs path (gs://bucket/blob) if successful, else None.
    """
    settings = get_settings()
    # In development, fail gracefully if GCP credentials are not present
    if settings.app_env == "development" and not os.getenv("GOOGLE_APPLICATION_CREDENTIALS"):
        logger.info("Skipping GCS upload in development due to missing GOOGLE_APPLICATION_CREDENTIALS.")
        return None

    client = get_gcs_client()
    if not client:
        return None

    try:
        bucket = client.bucket(bucket_name)
        # Ensure bucket exists (optional, usually bucket is pre-provisioned on GCP)
        blob = bucket.blob(destination_blob_name)
        if isinstance(content, bytes):
            blob.upload_from_string(content)
        else:
            blob.upload_from_file(content, rewind=True)
        gcs_path = f"gs://{bucket_name}/{destination_blob_name}"
        logger.info(f"Successfully uploaded file to GCS: {gcs_path}")
        return gcs_path
    except Exception as e:
        logger.error(f"Error uploading file to GCS: {e}", exc_info=True)
        return None

def download_file_from_gcs(gcs_path: str) -> bytes | None:
    """
    Downloads file bytes from Google Cloud Storage path (gs://bucket/blob).
    """
    if not gcs_path.startswith("gs://"):
        return None

    client = get_gcs_client()
    if not client:
        return None

    try:
        path_parts = gcs_path[5:].split("/", 1)
        if len(path_parts) < 2:
            return None
        bucket_name = path_parts[0]
        blob_name = path_parts[1]

        bucket = client.bucket(bucket_name)
        blob = bucket.blob(blob_name)
        return blob.download_as_bytes()
    except Exception as e:
        logger.error(f"Error downloading file from GCS {gcs_path}: {e}", exc_info=True)
        return None
