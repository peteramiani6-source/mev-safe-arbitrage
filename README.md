# MEV-Safe Flash Loan Arbitrage System

Production-grade, MEV-resistant flash loan arbitrage system for Polygon with three-wallet architecture.

## 🚀 Features

- ✅ **MEV Protection**: Private transaction submission via Flashbots
- ✅ **Three-Wallet Architecture**: Strict separation of execution, gas reserve, and treasury
- ✅ **Auto-Withdraw**: Automatic profit transfers to cold wallet
- ✅ **Multi-DEX**: QuickSwap, SushiSwap, ApeSwap (easily extensible)
- ✅ **Smart Gas Management**: Automatic gas refills with rate limiting
- ✅ **Real-time Monitoring**: Health checks, alerts, and metrics
- ✅ **Emergency Controls**: Pause mechanism and emergency withdrawal

## 📋 Prerequisites

- Node.js 18+ LTS
- npm or yarn
- 3 Polygon wallets (Executor, Gas Reserve, Treasury)
- ~115 MATIC for initial setup

## 🔧 Installation

\`\`\`bash
# Clone repository
git clone <repository-url>
cd mev-safe-arbitrage

# Install dependencies
npm install

# Copy environment template
cp .env.example .env

# Edit .env with your configuration
nano .env
\`\`\`

## 📖 Documentation

- [Architecture Documentation](docs/ARCHITECTURE.md)
- [Deployment Guide](docs/DEPLOYMENT_GUIDE.md)
- [Security Checklist](docs/SECURITY_CHECKLIST.md)

## 🚀 Quick Start

\`\`\`bash
# Compile contracts
npm run compile

# Run tests
npm test

# Deploy to Mumbai testnet
npm run deploy -- --network mumbai

# Deploy to Polygon mainnet
npm run deploy -- --network polygon

# Check system status
npm run status

# Start arbitrage scanner
npm start

# Start gas refill manager
npm run start:gas
\`\`\`

## 🏗️ Project Structure

\`\`\`
mev-safe-arbitrage/
├── contracts/          # Solidity smart contracts
├── scripts/            # Deployment and utility scripts
├── src/                # TypeScript source code
│   ├── core/          # Core arbitrage logic
│   ├── services/      # External services
│   ├── monitors/      # Health monitoring & alerts
│   ├── config/        # Configuration management
│   └── utils/         # Utility functions
├── test/              # Test files
├── docs/              # Documentation
└── logs/              # Log files
\`\`\`

## 📊 Monitoring

\`\`\`bash
# View status dashboard
npm run status

# Check logs
tail -f logs/arbitrage.log
tail -f logs/gas-refill.log

# PM2 monitoring
pm2 status
pm2 logs
pm2 monit
\`\`\`

## 🚨 Emergency Commands

\`\`\`bash
# Pause contract immediately
npm run emergency-pause

# Withdraw accumulated profits
npm run emergency-withdraw

# Stop all processes
pm2 stop all
\`\`\`

## 🔐 Security

- Never commit `.env` file
- Use hardware wallet for Treasury (Wallet C)
- Rotate Executor wallet every 3-6 months
- Monitor logs and alerts continuously
- Keep Gas Reserve adequately funded

## 📝 License

MIT

## ⚠️ Disclaimer

This software is for educational and research purposes. Use at your own risk. 
Always test thoroughly on testnets before mainnet deployment. DeFi arbitrage 
is highly competitive and profits are not guaranteed.

## 🤝 Contributing

Contributions welcome! Please read CONTRIBUTING.md first.

## 📞 Support

For issues and questions, please open a GitHub issue.
\`\`\`

---

## .solhint.json (Solidity Linting)
```json
{
  "extends": "solhint:recommended",
  "rules": {
    "compiler-version": ["error", "^0.8.20"],
    "func-visibility": ["warn", { "ignoreConstructors": true }],
    "not-rely-on-time": "off",
    "avoid-low-level-calls": "warn",
    "avoid-sha3": "warn",
    "avoid-suicide": "error",
    "avoid-throw": "error",
    "bracket-align": "error",
    "code-complexity": ["warn", 10],
    "const-name-snakecase": "error",
    "contract-name-camelcase": "error",
    "event-name-camelcase": "error",
    "func-name-mixedcase": "error",
    "func-param-name-mixedcase": "error",
    "modifier-name-mixedcase": "error",
    "use-forbidden-name": "error",
    "var-name-mixedcase": "error",
    "imports-on-top": "error",
    "no-console": "warn",
    "no-empty-blocks": "error",
    "no-unused-vars": "warn",
    "quotes": ["error", "double"],
    "visibility-modifier-order": "error"
  }
}
```

---

## package.json (Updated with all scripts)
```json
{
  "name": "mev-safe-arbitrage",
  "version": "1.0.0",
  "description": "Production-grade MEV-safe flash loan arbitrage system for Polygon",
  "main": "dist/scanner.js",
  "scripts": {
    "build": "tsc",
    "start": "node dist/scanner.js",
    "start:gas": "node dist/gasRefillManager.js",
    "dev": "ts-node src/scanner.ts",
    "dev:gas": "ts-node src/gasRefillManager.ts",
    "compile": "hardhat compile",
    "deploy": "hardhat run scripts/deploy.ts --network polygon",
    "deploy:mumbai": "hardhat run scripts/deploy.ts --network mumbai",
    "test": "hardhat test",
    "test:coverage": "hardhat coverage",
    "verify": "hardhat verify --network polygon",
    "status": "ts-node scripts/check-status.ts",
    "emergency-pause": "ts-node scripts/emergency-pause.ts",
    "emergency-withdraw": "ts-node scripts/emergency-withdraw.ts",
    "lint": "eslint . --ext .ts && solhint 'contracts/**/*.sol'",
    "lint:fix": "eslint . --ext .ts --fix && solhint 'contracts/**/*.sol' --fix",
    "format": "prettier --write \"**/*.{ts,js,json,md,sol}\"",
    "format:check": "prettier --check \"**/*.{ts,js,json,md,sol}\"",
    "clean": "rm -rf dist artifacts cache typechain-types coverage",
    "pm2:start": "pm2 start ecosystem.config.js",
    "pm2:stop": "pm2 stop ecosystem.config.js",
    "pm2:restart": "pm2 restart ecosystem.config.js",
    "pm2:logs": "pm2 logs",
    "test-alerts": "ts-node -e \"import('./src/monitors/AlertManager').then(m => m.default.testAlerts())\""
  },
  "keywords": [
    "arbitrage",
    "flash-loan",
    "mev",
    "defi",
    "polygon",
    "ethereum"
  ],
  "author": "",
  "license": "MIT",
  "dependencies": {
    "ethers": "^6.9.0",
    "@flashbots/ethers-provider-bundle": "^1.0.0",
    "dotenv": "^16.3.1",
    "axios": "^1.6.2",
    "winston": "^3.11.0"
  },
  "devDependencies": {
    "@aave/core-v3": "^1.19.1",
    "@openzeppelin/contracts": "^5.0.1",
    "@nomicfoundation/hardhat-toolbox": "^4.0.0",
    "@nomicfoundation/hardhat-ethers": "^3.0.5",
    "@typechain/ethers-v6": "^0.5.1",
    "@typechain/hardhat": "^9.1.0",
    "@types/node": "^20.10.5",
    "hardhat": "^2.19.4",
    "hardhat-gas-reporter": "^1.0.9",
    "solidity-coverage": "^0.8.5",
    "solhint": "^4.0.0",
    "ts-node": "^10.9.2",
    "typescript": "^5.3.3",
    "eslint": "^8.56.0",
    "@typescript-eslint/eslint-plugin": "^6.15.0",
    "@typescript-eslint/parser": "^6.15.0",
    "prettier": "^3.1.1",
    "prettier-plugin-solidity": "^1.3.0"
  },
  "engines": {
    "node": ">=18.0.0"
  }
}
```

---

## CONTRIBUTING.md
```markdown
# Contributing to MEV-Safe Arbitrage

Thank you for your interest in contributing!

## How to Contribute

1. **Fork the repository**
2. **Create a feature branch**: \`git checkout -b feature/your-feature\`
3. **Make your changes**
4. **Run tests**: \`npm test\`
5. **Run linter**: \`npm run lint\`
6. **Commit**: \`git commit -m "feat: add your feature"\`
7. **Push**: \`git push origin feature/your-feature\`
8. **Open a Pull Request**

## Development Guidelines

- Follow TypeScript and Solidity style guides
- Write tests for new features
- Update documentation
- Keep commits atomic and well-described
- Ensure all CI checks pass

## Code Style

- Use Prettier for formatting
- Follow ESLint rules
- Use meaningful variable names
- Add comments for complex logic

## Testing

\`\`\`bash
npm test              # Run all tests
npm run test:coverage # Generate coverage report
\`\`\`

## Security

If you discover a security issue, please email [security@example.com] 
instead of opening a public issue.

## Questions?

Open a GitHub issue or discussion.
\`\`\`
```

These configuration files complete the professional project structure!