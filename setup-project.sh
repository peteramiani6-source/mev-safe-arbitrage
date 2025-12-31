#!/bin/bash

# MEV-Safe Arbitrage Project Setup Script
# Run: bash setup-project.sh

set -e

echo "🚀 Setting up MEV-Safe Arbitrage Project..."

# Create directory structure
echo "📁 Creating directories..."

mkdir -p .github/workflows
mkdir -p .github/ISSUE_TEMPLATE
mkdir -p contracts/interfaces
mkdir -p contracts/mocks
mkdir -p scripts
mkdir -p src/core
mkdir -p src/services
mkdir -p src/monitors
mkdir -p src/config
mkdir -p src/utils
mkdir -p src/types
mkdir -p test/unit
mkdir -p test/integration
mkdir -p test/e2e
mkdir -p docs
mkdir -p logs
mkdir -p data/cache
mkdir -p data/backups
mkdir -p data/analytics

echo "✅ Directories created"

# Create empty placeholder files
echo "📄 Creating placeholder files..."

# Contracts
touch contracts/interfaces/IUniswapV2Factory.sol
touch contracts/interfaces/IUniswapV2Pair.sol
touch contracts/mocks/MockERC20.sol
touch contracts/mocks/MockDEX.sol

# Scripts
touch scripts/verify.ts
touch scripts/emergency-withdraw.ts
touch scripts/update-config.ts
touch scripts/setup-wallets.ts

# Source files
touch src/core/ArbitrageEngine.ts
touch src/core/PriceOracle.ts
touch src/core/GasEstimator.ts
touch src/core/ProfitCalculator.ts
touch src/core/TransactionBuilder.ts

touch src/services/FlashbotsService.ts
touch src/services/AaveService.ts
touch src/services/DEXService.ts
touch src/services/WalletService.ts

touch src/monitors/MetricsCollector.ts
touch src/monitors/LogAggregator.ts

touch src/config/dex-config.ts
touch src/config/token-config.ts
touch src/config/network-config.ts

touch src/utils/constants.ts
touch src/utils/helpers.ts
touch src/utils/validation.ts
touch src/utils/formatters.ts
touch src/utils/retry.ts

touch src/types/arbitrage.types.ts
touch src/types/dex.types.ts
touch src/types/wallet.types.ts
touch src/types/index.ts

# Tests
touch test/unit/ArbitrageEngine.test.ts
touch test/unit/PriceOracle.test.ts
touch test/unit/GasEstimator.test.ts
touch test/unit/ProfitCalculator.test.ts

touch test/integration/FlashLoanArbitrage.test.ts
touch test/integration/DEXIntegration.test.ts
touch test/integration/WalletFlow.test.ts

touch test/e2e/arbitrage-flow.test.ts
touch test/e2e/gas-refill-flow.test.ts

# Docs
touch docs/API.md
touch docs/TROUBLESHOOTING.md
touch docs/CHANGELOG.md

# GitHub
touch .github/workflows/security.yml
touch .github/ISSUE_TEMPLATE/bug_report.md

# Root config files
touch .solhint.json
touch CONTRIBUTING.md
touch LICENSE

echo "✅ Placeholder files created"

# Create .gitignore
echo "📝 Creating .gitignore..."
cat > .gitignore << 'EOF'
# Dependencies
node_modules/
package-lock.json
yarn.lock

# Environment
.env
.env.local
.env.*.local
*.pem
keystore*.json

# Build outputs
dist/
build/
artifacts/
cache/
typechain-types/

# Logs
logs/
*.log
npm-debug.log*
yarn-debug.log*

# Data
data/
*.db
*.sqlite

# IDE
.idea/
.vscode/
*.swp
*.swo
*~
.DS_Store

# Hardhat
coverage/
coverage.json
.openzeppelin/

# Deployment
deployment.json
deployment-*.json

# PM2
.pm2/

# Temporary
tmp/
temp/
*.tmp
EOF

echo "✅ .gitignore created"

# Create tsconfig.json
echo "📝 Creating tsconfig.json..."
cat > tsconfig.json << 'EOF'
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "commonjs",
    "lib": ["ES2020"],
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "moduleResolution": "node",
    "allowSyntheticDefaultImports": true
  },
  "include": ["src/**/*", "scripts/**/*"],
  "exclude": ["node_modules", "dist", "test"]
}
EOF

echo "✅ tsconfig.json created"

# Create .eslintrc.js
echo "📝 Creating .eslintrc.js..."
cat > .eslintrc.js << 'EOF'
module.exports = {
  parser: '@typescript-eslint/parser',
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
  ],
  parserOptions: {
    ecmaVersion: 2020,
    sourceType: 'module',
  },
  env: {
    node: true,
    es6: true,
  },
  rules: {
    '@typescript-eslint/no-explicit-any': 'warn',
    '@typescript-eslint/explicit-function-return-type': 'off',
    '@typescript-eslint/no-unused-vars': ['warn', { 
      argsIgnorePattern: '^_',
      varsIgnorePattern: '^_'
    }],
    'no-console': 'off',
    'prefer-const': 'error',
    'no-var': 'error',
  },
};
EOF

echo "✅ .eslintrc.js created"

# Create .prettierrc
echo "📝 Creating .prettierrc..."
cat > .prettierrc << 'EOF'
{
  "semi": true,
  "trailingComma": "es5",
  "singleQuote": true,
  "printWidth": 100,
  "tabWidth": 2,
  "useTabs": false,
  "arrowParens": "avoid",
  "endOfLine": "lf"
}
EOF

echo "✅ .prettierrc created"

# Create README.md
echo "📝 Creating README.md..."
cat > README.md << 'EOF'
# MEV-Safe Flash Loan Arbitrage System

Production-grade, MEV-resistant flash loan arbitrage system for Polygon.

## Quick Start

```bash
# Install dependencies
npm install

# Setup environment
cp .env.example .env
# Edit .env with your configuration

# Compile contracts
npm run compile

# Run tests
npm test

# Deploy
npm run deploy

# Start system
npm start
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Deployment Guide](docs/DEPLOYMENT_GUIDE.md)
- [Security Checklist](docs/SECURITY_CHECKLIST.md)

## License

MIT
EOF

echo "✅ README.md created"

# Create LICENSE
echo "📝 Creating LICENSE..."
cat > LICENSE << 'EOF'
MIT License

Copyright (c) 2024

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
EOF

echo "✅ LICENSE created"

# Initialize git
echo "🔧 Initializing git repository..."
if [ ! -d .git ]; then
    git init
    echo "✅ Git initialized"
else
    echo "⚠️  Git already initialized"
fi

# Create initial commit message
cat > .git/commit-template.txt << 'EOF'
# Type: feat, fix, docs, style, refactor, test, chore
# Scope: (optional) component affected
# Subject: Brief description (50 chars)

# Body: Detailed explanation (optional)

# Footer: Issue references (optional)
EOF

git config commit.template .git/commit-template.txt

echo ""
echo "✨ Setup complete!"
echo ""
echo "Next steps:"
echo "1. npm install                  # Install dependencies"
echo "2. cp .env.example .env         # Create environment file"
echo "3. nano .env                    # Configure your settings"
echo "4. npm run compile              # Compile contracts"
echo "5. npm test                     # Run tests"
echo ""
echo "📚 Check docs/ folder for guides"
echo ""