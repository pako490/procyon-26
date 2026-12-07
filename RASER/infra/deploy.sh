#!/usr/bin/env bash

set -e

cd "$(dirname "$0")"

#==== SYNTHESIS ====#

echo "Synthesizing CDK stack..."
npm run synth

#==== INFRASTRUCTURE DIFF ====#

echo "Checking infrastructure changes..."
npx cdk diff

#==== DEPLOYMENT ====#

read -r -p "Proceed with deployment? (y/n): " confirm

if [[ "$confirm" != "y" && "$confirm" != "Y" ]]; then
    echo "Deployment cancelled."
    exit 0
fi

echo "Deploying to AWS..."
npx cdk deploy

echo "Deployment completed successfully."