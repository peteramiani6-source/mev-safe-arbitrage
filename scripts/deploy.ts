import { ethers } from 'hardhat';
import fs from 'fs'; // or: import * as fs from "fs" if esModuleInterop is false
import cfg from '../config.json'; // requires "resolveJsonModule": true in tsconfig
import dotenv from 'dotenv';

dotenv.config();

async function main() {
  console.log('\n🚀 Starting FlashLoanArbitrage Deployment...\n');

  // ============ Configuration ============

  const AAVE_POOL_PROVIDER =
    process.env.AAVE_POOL_ADDRESS_PROVIDER || '0xa97684ead0e402dC232d5A977953DF7ECBaB3CDb'; // Polygon Aave V3

  const EXECUTOR_WALLET = process.env.EXECUTOR_WALLET_ADDRESS;
  const TREASURY_WALLET = process.env.TREASURY_WALLET_ADDRESS;
  const AUTO_WITHDRAW_THRESHOLD = ethers.parseEther(process.env.AUTO_WITHDRAW_THRESHOLD || '50');
  const MIN_PROFIT_BP = parseInt(process.env.CONTRACT_MIN_PROFIT_BP || '30');

  // ============ Validation ============

  if (!EXECUTOR_WALLET) {
    throw new Error('EXECUTOR_WALLET_ADDRESS not set in .env');
  }
  if (!TREASURY_WALLET) {
    throw new Error('TREASURY_WALLET_ADDRESS not set in .env');
  }

  console.log('📋 Deployment Configuration:');
  console.log(`   Network: ${(await ethers.provider.getNetwork()).name}`);
  console.log(`   Aave Pool Provider: ${AAVE_POOL_PROVIDER}`);
  console.log(`   Executor Wallet (A): ${EXECUTOR_WALLET}`);
  console.log(`   Treasury Wallet (C): ${TREASURY_WALLET}`);
  console.log(`   Auto-Withdraw Threshold: ${ethers.formatEther(AUTO_WITHDRAW_THRESHOLD)} MATIC`);
  console.log(`   Min Profit: ${MIN_PROFIT_BP} basis points\n`);

  // Verify wallets are different
  if (EXECUTOR_WALLET.toLowerCase() === TREASURY_WALLET.toLowerCase()) {
    throw new Error('❌ CRITICAL: Executor and Treasury must be different wallets!');
  }

  // Get deployer
  const [deployer] = await ethers.getSigners();
  console.log(`📝 Deploying from: ${deployer.address}`);

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log(`💰 Deployer balance: ${ethers.formatEther(balance)} MATIC\n`);

  if (balance < ethers.parseEther('5')) {
    console.warn('⚠️  WARNING: Low deployer balance. Recommended: 5+ MATIC\n');
  }

  // ============ Deployment ============

  console.log('🔨 Deploying FlashLoanArbitrage contract...\n');

  const FlashLoanArbitrage = await ethers.getContractFactory('FlashLoanArbitrage');

  const contract = await FlashLoanArbitrage.deploy(
    AAVE_POOL_PROVIDER,
    EXECUTOR_WALLET,
    TREASURY_WALLET,
    AUTO_WITHDRAW_THRESHOLD,
    MIN_PROFIT_BP
  );

  await contract.waitForDeployment();
  const contractAddress = await contract.getAddress();

  console.log('✅ Contract deployed successfully!');
  console.log(`   Address: ${contractAddress}\n`);

  // ============ Verification ============

  console.log('🔍 Verifying deployment...');

  const config = await contract.getConfig();
  console.log(`   Executor: ${config.executor}`);
  console.log(`   Treasury: ${config.treasury}`);
  console.log(`   Withdraw Threshold: ${ethers.formatEther(config.threshold)} MATIC`);
  console.log(`   Min Profit: ${config.minProfit} BP`);
  console.log(`   Paused: ${config.isPaused}\n`);

  // Verify configuration matches
  if (config.executor.toLowerCase() !== EXECUTOR_WALLET.toLowerCase()) {
    throw new Error('Executor wallet mismatch!');
  }
  if (config.treasury.toLowerCase() !== TREASURY_WALLET.toLowerCase()) {
    throw new Error('Treasury wallet mismatch!');
  }

  // ============ Post-Deployment ============

  console.log('📝 Post-Deployment Checklist:\n');
  console.log('1. ✅ Contract deployed and verified');
  console.log('2. ⏳ Update .env with contract address:');
  console.log(`   ARBITRAGE_CONTRACT_ADDRESS=${contractAddress}`);
  console.log('3. ⏳ Verify contract on PolygonScan:');
  console.log(
    `   npx hardhat verify --network polygon ${contractAddress} "${AAVE_POOL_PROVIDER}" "${EXECUTOR_WALLET}" "${TREASURY_WALLET}" "${AUTO_WITHDRAW_THRESHOLD}" ${MIN_PROFIT_BP}`
  );
  console.log('4. ⏳ Fund Gas Reserve Wallet (B) with ~100 MATIC');
  console.log('5. ⏳ Fund Executor Wallet (A) with ~5 MATIC');
  console.log('6. ⏳ Start Gas Refill Manager: npm run start:gas');
  console.log('7. ⏳ Start Arbitrage Scanner: npm start');
  console.log('\n✨ Deployment complete!\n');

  // ============ Save Deployment Info ============

  const fs = require('fs');
  const deploymentInfo = {
    network: (await ethers.provider.getNetwork()).name,
    contractAddress: contractAddress,
    executorWallet: EXECUTOR_WALLET,
    treasuryWallet: TREASURY_WALLET,
    aavePoolProvider: AAVE_POOL_PROVIDER,
    autoWithdrawThreshold: ethers.formatEther(AUTO_WITHDRAW_THRESHOLD),
    minProfitBP: MIN_PROFIT_BP,
    deployedAt: new Date().toISOString(),
    deployedBy: deployer.address,
  };

  fs.writeFileSync('deployment.json', JSON.stringify(deploymentInfo, null, 2));

  console.log('💾 Deployment info saved to deployment.json\n');
}

if (require.main === module) {
  main().catch(error => {
    console.error('\n💥 Deployment failed:', error);
    process.exit(1);
  });
}

/**
 * Deployment script for FlashLoanArbitrage contract
 *
 * Prerequisites:
 * 1. Set up .env file with all required variables
 * 2. Ensure deployer wallet (executor) has MATIC for gas
 * 3. Verify all wallet addresses are correct
 */

async function main() {
  console.log('\n🚀 Starting FlashLoanArbitrage Deployment...\n');

  // ============ Configuration ============

  const AAVE_POOL_PROVIDER =
    process.env.AAVE_POOL_ADDRESS_PROVIDER || '0xa97684ead0e402dC232d5A977953DF7ECBaB3CDb'; // Polygon Aave V3

  const EXECUTOR_WALLET = process.env.EXECUTOR_WALLET_ADDRESS;
  const TREASURY_WALLET = process.env.TREASURY_WALLET_ADDRESS;
  const AUTO_WITHDRAW_THRESHOLD = ethers.parseEther(process.env.AUTO_WITHDRAW_THRESHOLD || '50');
  const MIN_PROFIT_BP = parseInt(process.env.CONTRACT_MIN_PROFIT_BP || '30');

  // ============ Validation ============

  if (!EXECUTOR_WALLET) {
    throw new Error('EXECUTOR_WALLET_ADDRESS not set in .env');
  }
  if (!TREASURY_WALLET) {
    throw new Error('TREASURY_WALLET_ADDRESS not set in .env');
  }

  console.log('📋 Deployment Configuration:');
  console.log(`   Network: ${(await ethers.provider.getNetwork()).name}`);
  console.log(`   Aave Pool Provider: ${AAVE_POOL_PROVIDER}`);
  console.log(`   Executor Wallet (A): ${EXECUTOR_WALLET}`);
  console.log(`   Treasury Wallet (C): ${TREASURY_WALLET}`);
  console.log(`   Auto-Withdraw Threshold: ${ethers.formatEther(AUTO_WITHDRAW_THRESHOLD)} MATIC`);
  console.log(`   Min Profit: ${MIN_PROFIT_BP} basis points\n`);

  // Verify wallets are different
  if (EXECUTOR_WALLET.toLowerCase() === TREASURY_WALLET.toLowerCase()) {
    throw new Error('❌ CRITICAL: Executor and Treasury must be different wallets!');
  }

  // Get deployer
  const [deployer] = await ethers.getSigners();
  console.log(`📝 Deploying from: ${deployer.address}`);

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log(`💰 Deployer balance: ${ethers.formatEther(balance)} MATIC\n`);

  if (balance < ethers.parseEther('5')) {
    console.warn('⚠️  WARNING: Low deployer balance. Recommended: 5+ MATIC\n');
  }

  // ============ Deployment ============

  console.log('🔨 Deploying FlashLoanArbitrage contract...\n');

  const FlashLoanArbitrage = await ethers.getContractFactory('FlashLoanArbitrage');

  const contract = await FlashLoanArbitrage.deploy(
    AAVE_POOL_PROVIDER,
    EXECUTOR_WALLET,
    TREASURY_WALLET,
    AUTO_WITHDRAW_THRESHOLD,
    MIN_PROFIT_BP
  );

  await contract.waitForDeployment();
  const contractAddress = await contract.getAddress();

  console.log('✅ Contract deployed successfully!');
  console.log(`   Address: ${contractAddress}\n`);

  // ============ Verification ============

  console.log('🔍 Verifying deployment...');

  const config = await contract.getConfig();
  console.log(`   Executor: ${config.executor}`);
  console.log(`   Treasury: ${config.treasury}`);
  console.log(`   Withdraw Threshold: ${ethers.formatEther(config.threshold)} MATIC`);
  console.log(`   Min Profit: ${config.minProfit} BP`);
  console.log(`   Paused: ${config.isPaused}\n`);

  // Verify configuration matches
  if (config.executor.toLowerCase() !== EXECUTOR_WALLET.toLowerCase()) {
    throw new Error('Executor wallet mismatch!');
  }
  if (config.treasury.toLowerCase() !== TREASURY_WALLET.toLowerCase()) {
    throw new Error('Treasury wallet mismatch!');
  }

  // ============ Post-Deployment ============

  console.log('📝 Post-Deployment Checklist:\n');
  console.log('1. ✅ Contract deployed and verified');
  console.log('2. ⏳ Update .env with contract address:');
  console.log(`   ARBITRAGE_CONTRACT_ADDRESS=${contractAddress}`);
  console.log('3. ⏳ Verify contract on PolygonScan:');
  console.log(
    `   npx hardhat verify --network polygon ${contractAddress} "${AAVE_POOL_PROVIDER}" "${EXECUTOR_WALLET}" "${TREASURY_WALLET}" "${AUTO_WITHDRAW_THRESHOLD}" ${MIN_PROFIT_BP}`
  );
  console.log('4. ⏳ Fund Gas Reserve Wallet (B) with ~100 MATIC');
  console.log('5. ⏳ Fund Executor Wallet (A) with ~5 MATIC');
  console.log('6. ⏳ Start Gas Refill Manager: npm run start:gas');
  console.log('7. ⏳ Start Arbitrage Scanner: npm start');
  console.log('\n✨ Deployment complete!\n');

  // ============ Save Deployment Info ============

  const fs = require('fs');
  const deploymentInfo = {
    network: (await ethers.provider.getNetwork()).name,
    contractAddress: contractAddress,
    executorWallet: EXECUTOR_WALLET,
    treasuryWallet: TREASURY_WALLET,
    aavePoolProvider: AAVE_POOL_PROVIDER,
    autoWithdrawThreshold: ethers.formatEther(AUTO_WITHDRAW_THRESHOLD),
    minProfitBP: MIN_PROFIT_BP,
    deployedAt: new Date().toISOString(),
    deployedBy: deployer.address,
  };

  fs.writeFileSync('deployment.json', JSON.stringify(deploymentInfo, null, 2));

  console.log('💾 Deployment info saved to deployment.json\n');
}

if (require.main === module) {
  main().catch(error => {
    console.error('\n💥 Deployment failed:', error);
    process.exit(1);
  });
}

/**
 * Deployment script for FlashLoanArbitrage contract
 *
 * Prerequisites:
 * 1. Set up .env file with all required variables
 * 2. Ensure deployer wallet (executor) has MATIC for gas
 * 3. Verify all wallet addresses are correct
 */

async function main() {
  console.log('\n🚀 Starting FlashLoanArbitrage Deployment...\n');

  // ============ Configuration ============

  const AAVE_POOL_PROVIDER =
    process.env.AAVE_POOL_ADDRESS_PROVIDER || '0xa97684ead0e402dC232d5A977953DF7ECBaB3CDb'; // Polygon Aave V3

  const EXECUTOR_WALLET = process.env.EXECUTOR_WALLET_ADDRESS;
  const TREASURY_WALLET = process.env.TREASURY_WALLET_ADDRESS;
  const AUTO_WITHDRAW_THRESHOLD = ethers.parseEther(process.env.AUTO_WITHDRAW_THRESHOLD || '50');
  const MIN_PROFIT_BP = parseInt(process.env.CONTRACT_MIN_PROFIT_BP || '30');

  // ============ Validation ============

  if (!EXECUTOR_WALLET) {
    throw new Error('EXECUTOR_WALLET_ADDRESS not set in .env');
  }
  if (!TREASURY_WALLET) {
    throw new Error('TREASURY_WALLET_ADDRESS not set in .env');
  }

  console.log('📋 Deployment Configuration:');
  console.log(`   Network: ${(await ethers.provider.getNetwork()).name}`);
  console.log(`   Aave Pool Provider: ${AAVE_POOL_PROVIDER}`);
  console.log(`   Executor Wallet (A): ${EXECUTOR_WALLET}`);
  console.log(`   Treasury Wallet (C): ${TREASURY_WALLET}`);
  console.log(`   Auto-Withdraw Threshold: ${ethers.formatEther(AUTO_WITHDRAW_THRESHOLD)} MATIC`);
  console.log(`   Min Profit: ${MIN_PROFIT_BP} basis points\n`);

  // Verify wallets are different
  if (EXECUTOR_WALLET.toLowerCase() === TREASURY_WALLET.toLowerCase()) {
    throw new Error('❌ CRITICAL: Executor and Treasury must be different wallets!');
  }

  // Get deployer
  const [deployer] = await ethers.getSigners();
  console.log(`📝 Deploying from: ${deployer.address}`);

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log(`💰 Deployer balance: ${ethers.formatEther(balance)} MATIC\n`);

  if (balance < ethers.parseEther('5')) {
    console.warn('⚠️  WARNING: Low deployer balance. Recommended: 5+ MATIC\n');
  }

  // ============ Deployment ============

  console.log('🔨 Deploying FlashLoanArbitrage contract...\n');

  const FlashLoanArbitrage = await ethers.getContractFactory('FlashLoanArbitrage');

  const contract = await FlashLoanArbitrage.deploy(
    AAVE_POOL_PROVIDER,
    EXECUTOR_WALLET,
    TREASURY_WALLET,
    AUTO_WITHDRAW_THRESHOLD,
    MIN_PROFIT_BP
  );

  await contract.waitForDeployment();
  const contractAddress = await contract.getAddress();

  console.log('✅ Contract deployed successfully!');
  console.log(`   Address: ${contractAddress}\n`);

  // ============ Verification ============

  console.log('🔍 Verifying deployment...');

  const config = await contract.getConfig();
  console.log(`   Executor: ${config.executor}`);
  console.log(`   Treasury: ${config.treasury}`);
  console.log(`   Withdraw Threshold: ${ethers.formatEther(config.threshold)} MATIC`);
  console.log(`   Min Profit: ${config.minProfit} BP`);
  console.log(`   Paused: ${config.isPaused}\n`);

  // Verify configuration matches
  if (config.executor.toLowerCase() !== EXECUTOR_WALLET.toLowerCase()) {
    throw new Error('Executor wallet mismatch!');
  }
  if (config.treasury.toLowerCase() !== TREASURY_WALLET.toLowerCase()) {
    throw new Error('Treasury wallet mismatch!');
  }

  // ============ Post-Deployment ============

  console.log('📝 Post-Deployment Checklist:\n');
  console.log('1. ✅ Contract deployed and verified');
  console.log('2. ⏳ Update .env with contract address:');
  console.log(`   ARBITRAGE_CONTRACT_ADDRESS=${contractAddress}`);
  console.log('3. ⏳ Verify contract on PolygonScan:');
  console.log(
    `   npx hardhat verify --network polygon ${contractAddress} "${AAVE_POOL_PROVIDER}" "${EXECUTOR_WALLET}" "${TREASURY_WALLET}" "${AUTO_WITHDRAW_THRESHOLD}" ${MIN_PROFIT_BP}`
  );
  console.log('4. ⏳ Fund Gas Reserve Wallet (B) with ~100 MATIC');
  console.log('5. ⏳ Fund Executor Wallet (A) with ~5 MATIC');
  console.log('6. ⏳ Start Gas Refill Manager: npm run start:gas');
  console.log('7. ⏳ Start Arbitrage Scanner: npm start');
  console.log('\n✨ Deployment complete!\n');

  // ============ Save Deployment Info ============

  const fs = require('fs');
  const deploymentInfo = {
    network: (await ethers.provider.getNetwork()).name,
    contractAddress: contractAddress,
    executorWallet: EXECUTOR_WALLET,
    treasuryWallet: TREASURY_WALLET,
    aavePoolProvider: AAVE_POOL_PROVIDER,
    autoWithdrawThreshold: ethers.formatEther(AUTO_WITHDRAW_THRESHOLD),
    minProfitBP: MIN_PROFIT_BP,
    deployedAt: new Date().toISOString(),
    deployedBy: deployer.address,
  };

  fs.writeFileSync('deployment.json', JSON.stringify(deploymentInfo, null, 2));

  console.log('💾 Deployment info saved to deployment.json\n');
}

main()
  .then(() => process.exit(0))
  .catch(error => {
    console.error('\n💥 Deployment failed:', error);
    process.exit(1);
  });
