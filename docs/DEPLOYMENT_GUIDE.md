# Complete Deployment Guide
## MEV-Safe Flash Loan Arbitrage System

---

## 📋 PREREQUISITES

### System Requirements
- **Node.js**: v18+ LTS
- **NPM/Yarn**: Latest version
- **Operating System**: Linux/MacOS (recommended) or WSL2
- **Memory**: 4GB+ RAM
- **Storage**: 10GB+ available

### Knowledge Requirements
- Understanding of DeFi mechanics
- Basic Solidity knowledge
- TypeScript/JavaScript proficiency
- Command line experience
- Blockchain fundamentals

### Financial Requirements
- **Wallet A (Executor)**: 5-10 MATIC (~$5-10)
- **Wallet B (Gas Reserve)**: 100+ MATIC (~$100)
- **Wallet C (Treasury)**: Hardware wallet recommended
- **Deployment**: 5+ MATIC for gas
- **Flash loan fees**: Built into profit calculation

---

## STEP 1: ENVIRONMENT SETUP

### 1.1 Clone/Create Project

```bash
# Create project directory
mkdir mev-safe-arbitrage && cd mev-safe-arbitrage

# Initialize project
npm init -y

# Create directory structure
mkdir -p contracts scripts src test
```

### 1.2 Install Dependencies

```bash
# Install production dependencies
npm install ethers@^6.9.0 \
  @flashbots/ethers-provider-bundle@^1.0.0 \
  dotenv@^16.3.1 \
  axios@^1.6.2 \
  winston@^3.11.0

# Install development dependencies
npm install --save-dev \
  @aave/core-v3@^1.19.1 \
  @openzeppelin/contracts@^5.0.1 \
  @nomicfoundation/hardhat-toolbox@^4.0.0 \
  @nomicfoundation/hardhat-ethers@^3.0.5 \
  @typechain/ethers-v6@^0.5.1 \
  @typechain/hardhat@^9.1.0 \
  @types/node@^20.10.5 \
  hardhat@^2.19.4 \
  hardhat-gas-reporter@^1.0.9 \
  solidity-coverage@^0.8.5 \
  ts-node@^10.9.2 \
  typescript@^5.3.3
```

### 1.3 Create Configuration Files

Copy all artifact files to your project:
- `hardhat.config.ts` → root directory
- `package.json` → root directory
- `FlashLoanArbitrage.sol` → contracts/
- `scanner.ts` → src/
- `gasRefillManager.ts` → src/
- `deploy.ts` → scripts/
- `.env.example` → root directory

### 1.4 Configure TypeScript

Create `tsconfig.json`:

```json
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
    "sourceMap": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

---

## STEP 2: WALLET CREATION & SECURITY

### 2.1 Generate Three Wallets

**SECURITY CRITICAL**: Never reuse wallets from other projects.

```bash
# Using Node.js console
node
```

```javascript
const { ethers } = require('ethers');

// Generate Wallet A (Executor)
const walletA = ethers.Wallet.createRandom();
console.log('Wallet A (Executor):');
console.log('  Address:', walletA.address);
console.log('  Private Key:', walletA.privateKey);
console.log('');

// Generate Wallet B (Gas Reserve)
const walletB = ethers.Wallet.createRandom();
console.log('Wallet B (Gas Reserve):');
console.log('  Address:', walletB.address);
console.log('  Private Key:', walletB.privateKey);
console.log('');

// Wallet C: Use hardware wallet or create offline
console.log('Wallet C (Treasury): Use hardware wallet address');
```

**⚠️ CRITICAL**: 
- Write down private keys OFFLINE
- Never store in plaintext on computer
- Use hardware wallet for Wallet C
- Verify addresses are all different

### 2.2 Secure Storage

```bash
# Create encrypted keystore (recommended over raw private keys)
# For Wallet A and B only (Wallet C is hardware)

# Option 1: Using ethers
node
```

```javascript
const { ethers } = require('ethers');
const fs = require('fs');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

rl.question('Enter private key: ', async (privateKey) => {
  rl.question('Enter strong password: ', async (password) => {
    const wallet = new ethers.Wallet(privateKey);
    const encrypted = await wallet.encrypt(password);
    
    fs.writeFileSync('keystore.json', encrypted);
    console.log('Keystore created: keystore.json');
    
    rl.close();
  });
});
```

### 2.3 Configure Environment

```bash
# Copy example env
cp .env.example .env

# Edit .env with your values
nano .env  # or vim, code, etc.
```

**Fill in all values carefully:**
- Paste wallet addresses and private keys
- Set RPC URLs (use Alchemy/Infura/QuickNode)
- Configure thresholds based on your risk tolerance
- Double-check treasury address

---

## STEP 3: SMART CONTRACT DEPLOYMENT

### 3.1 Compile Contract

```bash
# Compile Solidity
npm run compile

# Verify compilation
ls artifacts/contracts/FlashLoanArbitrage.sol/
# Should see: FlashLoanArbitrage.json
```

### 3.2 Test on Fork (Optional but Recommended)

Create `test/FlashLoanArbitrage.test.ts`:

```typescript
import { expect } from "chai";
import { ethers } from "hardhat";

describe("FlashLoanArbitrage", function () {
  it("Should deploy with correct configuration", async function () {
    const [owner, executor, treasury] = await ethers.getSigners();
    
    const aaveProvider = "0xa97684ead0e402dC232d5A977953DF7ECBaB3CDb";
    const threshold = ethers.parseEther("50");
    const minProfit = 30;
    
    const FlashLoan = await ethers.getContractFactory("FlashLoanArbitrage");
    const contract = await FlashLoan.deploy(
      aaveProvider,
      executor.address,
      treasury.address,
      threshold,
      minProfit
    );
    
    const config = await contract.getConfig();
    expect(config.executor).to.equal(executor.address);
    expect(config.treasury).to.equal(treasury.address);
  });
});
```

```bash
# Run tests
npm test
```

### 3.3 Deploy to Mumbai Testnet (Testing)

```bash
# Get Mumbai testnet MATIC from faucet
# https://faucet.polygon.technology/

# Update .env
USE_TESTNET=true

# Deploy
npm run deploy -- --network mumbai

# Verify
npm run verify -- --network mumbai [CONTRACT_ADDRESS] [ARGS]
```

### 3.4 Deploy to Polygon Mainnet

**⚠️ Final checks before mainnet:**
- [ ] Tested successfully on Mumbai
- [ ] All wallets verified
- [ ] Sufficient MATIC in deployer wallet
- [ ] Treasury address is cold wallet
- [ ] .env configuration reviewed

```bash
# Update .env
USE_TESTNET=false

# Deploy
npm run deploy -- --network polygon

# Save output - you'll need contract address
```

**Expected output:**
```
✅ Contract deployed successfully!
   Address: 0x1234...5678

📝 Post-Deployment Checklist:
1. ✅ Contract deployed and verified
2. ⏳ Update .env with contract address:
   ARBITRAGE_CONTRACT_ADDRESS=0x1234...5678
...
```

### 3.5 Verify on PolygonScan

```bash
# Verify contract source
npx hardhat verify --network polygon \
  [CONTRACT_ADDRESS] \
  "0xa97684ead0e402dC232d5A977953DF7ECBaB3CDb" \
  "[EXECUTOR_ADDRESS]" \
  "[TREASURY_ADDRESS]" \
  "[THRESHOLD_IN_WEI]" \
  30
```

---

## STEP 4: FUND WALLETS

### 4.1 Fund Wallet B (Gas Reserve)

```bash
# Send 100 MATIC to Wallet B address
# Use your exchange or existing wallet

# Verify receipt
npx hardhat console --network polygon
```

```javascript
const balance = await ethers.provider.getBalance('[WALLET_B_ADDRESS]');
console.log('Balance:', ethers.formatEther(balance), 'MATIC');
```

### 4.2 Fund Wallet A (Executor)

```bash
# Send 5-10 MATIC to Wallet A address
# This will be automatically refilled by Wallet B
```

### 4.3 Verify Wallet C (Treasury)

```bash
# Wallet C should be EMPTY initially
# It will receive profits automatically
# Confirm you control this wallet (hardware wallet)
```

---

## STEP 5: START OPERATIONS

### 5.1 Build TypeScript

```bash
# Compile TypeScript to JavaScript
npm run build

# Verify build
ls dist/
# Should see: scanner.js, gasRefillManager.js
```

### 5.2 Start Gas Refill Manager

Open **first terminal**:

```bash
# Start gas refill monitor
npm run start:gas
```

**Expected output:**
```
💰 Gas Refill Manager Initializing...
   Gas Reserve Wallet (B): 0xBBBB...
   Executor Wallet (A): 0xAAAA...
   Gas Reserve Balance: 100.0 MATIC
   Executor Balance: 5.0 MATIC

✅ Gas Refill Manager ready

🏃 Starting continuous gas monitoring...
```

**Leave this running** - it will monitor Wallet A and auto-refill when needed.

### 5.3 Start Arbitrage Scanner

Open **second terminal**:

```bash
# Start main arbitrage scanner
npm start
```

**Expected output:**
```
🚀 Initializing Arbitrage Scanner...
📍 Executor Wallet: 0xAAAA...
📄 Contract Address: 0x1234...5678
✅ Flashbots provider initialized

⚙️  Contract Configuration:
   Executor: 0xAAAA...
   Treasury: 0xCCCC...
   Auto-Withdraw Threshold: 50.0 MATIC
   Min Profit: 30 basis points
   Paused: false

✅ Initialization complete

🏃 Starting continuous scan...

🔍 Scanning WMATIC <-> USDC
   📊 Not profitable (-0.05 MATIC)

🔍 Scanning WMATIC <-> WETH
   📊 Not profitable (-0.12 MATIC)
...
```

---

## STEP 6: MONITORING & MAINTENANCE

### 6.1 Watch Logs

```bash
# Terminal 1: Gas refill logs
# Terminal 2: Arbitrage scanner logs

# Optional: Save logs to file
npm start > arbitrage.log 2>&1 &
npm run start:gas > gas-refill.log 2>&1 &

# Monitor logs
tail -f arbitrage.log
tail -f gas-refill.log
```

### 6.2 Check System Status

Create `scripts/status.ts`:

```typescript
import { ethers } from 'ethers';
import dotenv from 'dotenv';

dotenv.config();

const ARBITRAGE_ABI = [
  'function getAccumulatedProfit() external view returns (uint256)',
  'function getConfig() external view returns (address, address, uint256, uint256, bool)'
];

async function checkStatus() {
  const provider = new ethers.JsonRpcProvider(process.env.POLYGON_RPC_URL);
  const contract = new ethers.Contract(
    process.env.ARBITRAGE_CONTRACT_ADDRESS!,
    ARBITRAGE_ABI,
    provider
  );

  console.log('\n📊 System Status Report\n');
  
  // Wallet balances
  const balanceA = await provider.getBalance(process.env.EXECUTOR_WALLET_ADDRESS!);
  const balanceB = await provider.getBalance(process.env.GAS_RESERVE_WALLET_ADDRESS!);
  const balanceC = await provider.getBalance(process.env.TREASURY_WALLET_ADDRESS!);
  
  console.log('💰 Wallet Balances:');
  console.log(`   Executor (A): ${ethers.formatEther(balanceA)} MATIC`);
  console.log(`   Gas Reserve (B): ${ethers.formatEther(balanceB)} MATIC`);
  console.log(`   Treasury (C): ${ethers.formatEther(balanceC)} MATIC`);
  
  // Contract status
  const profit = await contract.getAccumulatedProfit();
  const config = await contract.getConfig();
  
  console.log('\n📄 Contract Status:');
  console.log(`   Accumulated Profit: ${ethers.formatEther(profit)} MATIC`);
  console.log(`   Withdraw Threshold: ${ethers.formatEther(config[2])} MATIC`);
  console.log(`   Paused: ${config[4]}`);
  
  console.log('\n');
}

checkStatus().catch(console.error);
```

```bash
# Run status check
npx ts-node scripts/status.ts

# Or add to package.json scripts:
# "status": "ts-node scripts/status.ts"
npm run status
```

### 6.3 Set Up Alerts (Optional)

Create `src/alertManager.ts`:

```typescript
import axios from 'axios';

export async function sendDiscordAlert(message: string) {
  if (!process.env.DISCORD_WEBHOOK_URL) return;
  
  try {
    await axios.post(process.env.DISCORD_WEBHOOK_URL, {
      content: `🤖 **Arbitrage Bot Alert**\n${message}`
    });
  } catch (error) {
    console.error('Failed to send Discord alert:', error);
  }
}

export async function sendTelegramAlert(message: string) {
  if (!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_CHAT_ID) return;
  
  try {
    await axios.post(
      `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`,
      {
        chat_id: process.env.TELEGRAM_CHAT_ID,
        text: `🤖 Arbitrage Bot: ${message}`
      }
    );
  } catch (error) {
    console.error('Failed to send Telegram alert:', error);
  }
}
```

Integrate into scanner for important events:
- Profitable trades executed
- System errors
- Low balance warnings
- Large profits withdrawn

---

## STEP 7: PRODUCTION HARDENING

### 7.1 Process Management (PM2)

```bash
# Install PM2
npm install -g pm2

# Create ecosystem config
cat > ecosystem.config.js << EOF
module.exports = {
  apps: [
    {
      name: 'arbitrage-scanner',
      script: './dist/scanner.js',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production'
      }
    },
    {
      name: 'gas-refill',
      script: './dist/gasRefillManager.js',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '500M',
      env: {
        NODE_ENV: 'production'
      }
    }
  ]
};
EOF

# Start with PM2
pm2 start ecosystem.config.js

# Monitor
pm2 status
pm2 logs

# Set up auto-start on reboot
pm2 startup
pm2 save
```

### 7.2 Firewall & Security

```bash
# Ubuntu/Debian
sudo ufw enable
sudo ufw allow ssh
sudo ufw allow from 127.0.0.1  # Only local access

# Disable unnecessary services
sudo systemctl list-unit-files --state=enabled
```

### 7.3 Monitoring Dashboard (Optional)

Install Grafana + Prometheus for metrics:
- Transaction success rate
- Profit over time
- Gas costs
- System uptime

---

## STEP 8: TROUBLESHOOTING

### Common Issues

**1. "Gas estimation failed"**
```
Cause: Insufficient liquidity or unprofitable trade
Solution: Adjust minProfitWei threshold, check DEX liquidity
```

**2. "Flashbots provider not initialized"**
```
Cause: Flashbots relay unavailable
Solution: System will fall back to direct submission (less MEV-safe)
Action: Consider using backup relay
```

**3. "Only executor wallet" error**
```
Cause: Transaction sent from wrong wallet
Solution: Verify EXECUTOR_WALLET_PRIVATE_KEY in .env
```

**4. "Insufficient funds to repay"**
```
Cause: Slippage exceeded or calculation error
Solution: Increase slippage tolerance or adjust minAmountsOut
```

**5. "Rate limit reached"**
```
Cause: Too many refill attempts
Solution: Increase GAS_REFILL_MAX_PER_HOUR or check for leak
```

### Debug Mode

```bash
# Enable verbose logging
export VERBOSE=true
export LOG_LEVEL=debug

npm start
```

### Emergency Commands

```bash
# Pause contract (owner only)
npx hardhat console --network polygon
```

```javascript
const contract = await ethers.getContractAt(
  'FlashLoanArbitrage',
  process.env.ARBITRAGE_CONTRACT_ADDRESS
);

await contract.setPaused(true);
console.log('Contract paused');
```

---

## ✅ POST-DEPLOYMENT CHECKLIST

- [ ] Contract deployed and verified on PolygonScan
- [ ] All three wallets funded appropriately
- [ ] Gas refill manager running and monitoring
- [ ] Arbitrage scanner running and scanning
- [ ] Logs being captured
- [ ] Alerts configured
- [ ] Emergency procedures documented
- [ ] Backup of all configuration files
- [ ] Team knows how to respond to alerts
- [ ] Regular status checks scheduled

---

## 📚 ADDITIONAL RESOURCES

- Aave V3 Docs: https://docs.aave.com/
- Flashbots Docs: https://docs.flashbots.net/
- Polygon Docs: https://docs.polygon.technology/
- Hardhat Docs: https://hardhat.org/docs

---

## 🎯 NEXT STEPS

1. **Monitor for 24-48 hours**: Observe behavior without high stakes
2. **Analyze first trades**: Review profitability and gas costs
3. **Optimize parameters**: Adjust based on actual performance
4. **Scale gradually**: Increase flash loan amounts slowly
5. **Expand coverage**: Add more token pairs and DEXes
6. **Security audit**: Consider professional audit for large deployments

---

**Remember**: Start conservative, monitor closely, scale gradually. This is real money in a competitive environment.