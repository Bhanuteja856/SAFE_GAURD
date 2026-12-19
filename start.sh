#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/Backend"

if [ ! -f ".env" ]; then
  echo "Creating Backend/.env template — please add your MONGO_URI!"
  cat <<'EOF' > .env
PORT=5000
MONGO_URI=mongodb+srv://<user>:<password>@<cluster>/<db>?retryWrites=true&w=majority
AUTH_SECRET=change_me_to_a_random_secret
ADMIN_SETUP_KEY=change_me_to_a_random_hex_key
MODERATOR_KEY=change_me_to_a_moderator_key
EOF
fi

if [ ! -d "node_modules" ]; then
  npm install
fi

npm test
npm start
