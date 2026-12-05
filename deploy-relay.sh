#!/bin/bash

# Deploy script for the Node.js Voice Relay to Google Cloud Run
# IMPORTANT: --min-instances=1 is required. 
# Cold starts on Cloud Run break WebSocket connections for live voice interviews,
# causing them to intermittently fail with no obvious cause. 

PROJECT_ID="your-gcp-project-id"
REGION="us-central1"
SERVICE_NAME="interview-copilot-voice-relay"

echo "Deploying Voice Relay to Cloud Run..."

gcloud run deploy $SERVICE_NAME \
  --source . \
  --project $PROJECT_ID \
  --region $REGION \
  --allow-unauthenticated \
  --min-instances 1 \
  --command "npm" \
  --args "run,dev:openai-voice" \
  --set-env-vars="NODE_ENV=production"

echo "Deployment complete."
