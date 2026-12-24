#!/bin/zsh
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null && [[ -s "$HOME/.nvm/nvm.sh" ]]; then source "$HOME/.nvm/nvm.sh"; fi
url=http://localhost:3000
if curl -fsS "$url/api/config" 2>/dev/null | grep -q figureCount; then open "$url"; exit; fi
(sleep 1; open "$url") &
exec node server.js
