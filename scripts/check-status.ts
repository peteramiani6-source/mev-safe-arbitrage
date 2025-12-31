import { ethers } from 'ethers';
import dotenv from 'dotenv';
import configManager from '../src/config/config';
import healthMonitor from '../src/monitors/HealthMonitor';

dotenv.config();

const ARBITRAGE_ABI = [
  'function getConfig() external view returns (address executor, address treasury, uint256 threshold, uint256 minProfit, bool isPaused)',
  'function getAccumulatedProfit() external view returns (uint256)'
];

async function checkStatus() {
  console.log('\n🔍 Starting comprehensive system status check...\n');

  try {
    const config = configManager.getConfig();
    const provider = new ethers.JsonRpcProvider(config.network.rpcUrl);

    // ============ Network Status ============
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║                      NETWORK STATUS                        ║');
    console.log('╚════════════════════════════════════════════════════════════╝');
    
    const blockNumber = await provider.getBlockNumber();
    const network = await provider.getNetwork();
    const feeData = await provider.getFeeData();
    
    console.log(`Network: ${config.network.name}`);
    console.log(`Chain ID: ${network.chainId}`);
    console.log(`Block Number: ${blockNumber}`);
    console.log(`Gas Price: ${ethers.formatUnits(feeData.gasPrice || 0n, 'gwei')} gwei`);
    console.log(`Max Fee: ${ethers.formatUnits(feeData.maxFeePerGas || 0n, 'gwei')} gwei`);
    console.log(`Max Priority Fee: ${ethers.formatUnits(feeData.maxPriorityFeePerGas || 0n, 'gwei')} gwei\n`);

    // ============ Wallet Balances ============
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║                     WALLET BALANCES                        ║');
    console.log('╚════════════════════════════════════════════════════════════╝');

    const wallets = config.wallets;

    const balanceA = await provider.getBalance(wallets.executorAddress);
    console.log(`\n📍 Wallet A (Executor):`);
    console.log(`   Address: ${wallets.executorAddress}`);
    console.log(`   Balance: ${ethers.formatEther(balanceA)} MATIC`);
    console.log(`   Status: ${balanceA < config.gasRefill.minExecutorBalance ? '⚠️  LOW' : '✅ OK'}`);

    const balanceB = await provider.getBalance(wallets.gasReserveAddress);
    console.log(`\n📍 Wallet B (Gas Reserve):`);
    console.log(`   Address: ${wallets.gasReserveAddress}`);
    console.log(`   Balance: ${ethers.formatEther(balanceB)} MATIC`);
    console.log(`   Status: ${balanceB < config.gasRefill.refillAmount * 10n ? '⚠️  LOW' : '✅ OK'}`);

    const balanceC = await provider.getBalance(wallets.treasuryAddress);
    console.log(`\n📍 Wallet C (Treasury):`);
    console.log(`   Address: ${wallets.treasuryAddress}`);
    console.log(`   Balance: ${ethers.formatEther(balanceC)} MATIC`);
    console.log(`   Status: ✅ OK (profits accumulate here)\n`);

    // ============ Contract Status ============
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║                     CONTRACT STATUS                        ║');
    console.log('╚════════════════════════════════════════════════════════════╝');

    const contract = new ethers.Contract(
      config.arbitrage.contractAddress,
      ARBITRAGE_ABI,
      provider
    );

    console.log(`\nContract Address: ${config.arbitrage.contractAddress}`);

    try {
      const contractConfig = await contract.getConfig();
      const accumulatedProfit = await contract.getAccumulatedProfit();

      console.log(`\n📋 Configuration:`);
      console.log(`   Executor: ${contractConfig.executor}`);
      console.log(`   Treasury: ${contractConfig.treasury}`);
      console.log(`   Withdraw Threshold: ${ethers.formatEther(contractConfig.threshold)} MATIC`);
      console.log(`   Min Profit: ${contractConfig.minProfit} basis points`);
      console.log(`   Paused: ${contractConfig.isPaused ? '🔴 YES' : '🟢 NO'}`);

      console.log(`\n💰 Accumulated Profit:`);
      console.log(`   Current: ${ethers.formatEther(accumulatedProfit)} MATIC`);
      console.log(`   Threshold: ${ethers.formatEther(contractConfig.threshold)} MATIC`);
      const percentage = Number((accumulatedProfit * 100n) / contractConfig.threshold);
      console.log(`   Progress: ${percentage.toFixed(2)}% ${percentage >= 100 ? '(Ready for withdrawal!)' : ''}`);

      // Verify wallet configuration
      console.log(`\n✅ Wallet Verification:`);
      console.log(`   Executor Match: ${contractConfig.executor.toLowerCase() === wallets.executorAddress.toLowerCase() ? '✅' : '❌'}`);
      console.log(`   Treasury Match: ${contractConfig.treasury.toLowerCase() === wallets.treasuryAddress.toLowerCase() ? '✅' : '❌'}`);

    } catch (error: any) {
      console.error(`❌ Failed to fetch contract data: ${error.message}`);
    }

    // ============ System Configuration ============
    console.log('\n╔════════════════════════════════════════════════════════════╗');
    console.log('║                  SYSTEM CONFIGURATION                      ║');
    console.log('╚════════════════════════════════════════════════════════════╝');

    console.log(`\n⚙️  Arbitrage Settings:`);
    console.log(`   Min Profit: ${ethers.formatEther(config.arbitrage.minProfitWei)} MATIC`);
    console.log(`   Min Profit %: ${config.arbitrage.minProfitPercentage}%`);
    console.log(`   Max Gas Price: ${ethers.formatUnits(config.arbitrage.maxGasPrice, 'gwei')} gwei`);
    console.log(`   Slippage Tolerance: ${config.arbitrage.slippageTolerance / 100}%`);
    console.log(`   Scan Interval: ${config.arbitrage.scanInterval}ms`);

    console.log(`\n⚙️  Gas Refill Settings:`);
    console.log(`   Min Executor Balance: ${ethers.formatEther(config.gasRefill.minExecutorBalance)} MATIC`);
    console.log(`   Refill Amount: ${ethers.formatEther(config.gasRefill.refillAmount)} MATIC`);
    console.log(`   Max Refills/Hour: ${config.gasRefill.maxRefillsPerHour}`);
    console.log(`   Check Interval: ${config.gasRefill.checkIntervalMs / 1000}s`);

    console.log(`\n📊 DEX Configuration:`);
    const dexes = configManager.getDEXes();
    dexes.forEach(dex => {
      console.log(`   • ${dex.name}: ${dex.enabled ? '✅ Enabled' : '❌ Disabled'}`);
    });

    console.log(`\n🪙  Token Configuration:`);
    const tokens = configManager.getTokens();
    tokens.forEach(token => {
      console.log(`   • ${token.symbol}: ${token.enabled ? '✅ Enabled' : '❌ Disabled'} (${token.address})`);
    });

    console.log(`\n🔗 Token Pairs (by priority):`);
    const pairs = configManager.getTokenPairs();
    pairs.slice(0, 5).forEach(pair => {
      console.log(`   • ${pair.tokenA.symbol}/${pair.tokenB.symbol} (Priority: ${pair.priority})`);
    });
    console.log(`   ... and ${pairs.length - 5} more pairs\n`);

    // ============ Health Check ============
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║                      HEALTH CHECK                          ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');

    const detailedStatus = await healthMonitor.getDetailedStatus();
    console.log(detailedStatus);

    // ============ Recommendations ============
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║                     RECOMMENDATIONS                        ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');

    const recommendations: string[] = [];

    if (balanceA < config.gasRefill.minExecutorBalance) {
      recommendations.push('⚠️  Wallet A balance is low. Gas refill should trigger soon.');
    }

    if (balanceB < config.gasRefill.refillAmount * 5n) {
      recommendations.push('⚠️  Wallet B balance is low. Consider depositing more MATIC.');
    }

    const currentGasPrice = feeData.gasPrice || 0n;
    if (currentGasPrice > config.arbitrage.maxGasPrice) {
      recommendations.push('⚠️  Current gas price exceeds threshold. Arbitrage execution paused.');
    }

    const contractConfigResult = await contract.getConfig();
    if (contractConfigResult.isPaused) {
      recommendations.push('🔴 Contract is PAUSED. Unpause to resume operations.');
    }

    const accProfit = await contract.getAccumulatedProfit();
    if (accProfit >= contractConfigResult.threshold) {
      recommendations.push('✅ Accumulated profit meets threshold. Auto-withdrawal will occur on next profitable trade.');
    }

    if (recommendations.length === 0) {
      console.log('✅ All systems operational. No action required.\n');
    } else {
      recommendations.forEach(rec => console.log(rec));
      console.log('');
    }

    // ============ Quick Actions ============
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║                      QUICK ACTIONS                         ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');

    console.log('📝 Available Commands:');
    console.log('   npm start              - Start arbitrage scanner');
    console.log('   npm run start:gas      - Start gas refill manager');
    console.log('   npm run status         - Run this status check');
    console.log('   npm run emergency-pause - Pause contract');
    console.log('   npm run emergency-withdraw - Withdraw accumulated profit\n');

    console.log('✅ Status check complete!\n');

  } catch (error: any) {
    console.error('\n❌ Status check failed:', error.message);
    if (error.stack) {
      console.error('\nStack trace:', error.stack);
    }
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  checkStatus()
    .then(() => process.exit(0))
    .catch(error => {
      console.error(error);
      process.exit(1);
    });
}

export default checkStatus;