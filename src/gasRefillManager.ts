import { ethers } from 'ethers';
import dotenv from 'dotenv';

dotenv.config();

/**
 * Gas Refill Manager (Wallet B -> Wallet A)
 * 
 * CRITICAL RULES:
 * - ONE-WAY ONLY: B sends to A, never the reverse
 * - A never sends back to B
 * - B never interacts with contracts
 * - B monitors A's balance and refills when low
 */

interface GasRefillConfig {
  minExecutorBalance: bigint; // Minimum balance before refill
  refillAmount: bigint; // Amount to refill each time
  maxRefillsPerHour: number; // Rate limiting
  checkIntervalMs: number; // How often to check balance
}

class GasRefillManager {
  private provider: ethers.JsonRpcProvider;
  private gasReserveWallet: ethers.Wallet; // Wallet B
  private executorAddress: string; // Wallet A
  private config: GasRefillConfig;
  private refillHistory: number[] = [];
  private isRunning: boolean = false;

  constructor() {
    this.provider = new ethers.JsonRpcProvider(process.env.POLYGON_RPC_URL!);
    
    // Wallet B - Gas Reserve
    const gasReservePK = process.env.GAS_RESERVE_WALLET_PRIVATE_KEY!;
    this.gasReserveWallet = new ethers.Wallet(gasReservePK, this.provider);
    
    // Wallet A address (Executor)
    this.executorAddress = process.env.EXECUTOR_WALLET_ADDRESS!;
    
    this.config = {
      minExecutorBalance: ethers.parseEther('2'), // Refill when below 2 MATIC
      refillAmount: ethers.parseEther('5'), // Send 5 MATIC each refill
      maxRefillsPerHour: 10, // Max 10 refills per hour
      checkIntervalMs: 60000 // Check every 60 seconds
    };
  }

  async initialize() {
    console.log('\n💰 Gas Refill Manager Initializing...');
    console.log(`   Gas Reserve Wallet (B): ${this.gasReserveWallet.address}`);
    console.log(`   Executor Wallet (A): ${this.executorAddress}`);
    
    // Verify wallets are different
    if (this.gasReserveWallet.address.toLowerCase() === this.executorAddress.toLowerCase()) {
      throw new Error('❌ CRITICAL: Gas Reserve and Executor must be different wallets!');
    }

    // Check Gas Reserve balance
    const reserveBalance = await this.provider.getBalance(this.gasReserveWallet.address);
    console.log(`   Gas Reserve Balance: ${ethers.formatEther(reserveBalance)} MATIC`);

    if (reserveBalance < this.config.refillAmount * BigInt(5)) {
      console.warn(`   ⚠️  WARNING: Low gas reserve balance! Recommend at least ${ethers.formatEther(this.config.refillAmount * BigInt(10))} MATIC`);
    }

    // Check Executor balance
    const executorBalance = await this.provider.getBalance(this.executorAddress);
    console.log(`   Executor Balance: ${ethers.formatEther(executorBalance)} MATIC`);
    
    console.log('\n✅ Gas Refill Manager ready\n');
  }

  /**
   * Check if rate limit is exceeded
   */
  private isRateLimited(): boolean {
    const oneHourAgo = Date.now() - 3600000;
    this.refillHistory = this.refillHistory.filter(timestamp => timestamp > oneHourAgo);
    return this.refillHistory.length >= this.config.maxRefillsPerHour;
  }

  /**
   * Execute gas refill from Wallet B to Wallet A
   */
  private async executeRefill(): Promise<boolean> {
    try {
      // Rate limit check
      if (this.isRateLimited()) {
        console.warn('⚠️  Rate limit reached: Max refills per hour exceeded');
        return false;
      }

      console.log(`\n⛽ Executing gas refill...`);
      console.log(`   From: ${this.gasReserveWallet.address} (Wallet B)`);
      console.log(`   To: ${this.executorAddress} (Wallet A)`);
      console.log(`   Amount: ${ethers.formatEther(this.config.refillAmount)} MATIC`);

      // Verify Gas Reserve has enough balance
      const reserveBalance = await this.provider.getBalance(this.gasReserveWallet.address);
      const gasLimit = BigInt(21000); // Standard ETH transfer
      const feeData = await this.provider.getFeeData();
      const maxFeePerGas = feeData.maxFeePerGas || ethers.parseUnits('100', 'gwei');
      const estimatedGasCost = gasLimit * maxFeePerGas;
      const totalNeeded = this.config.refillAmount + estimatedGasCost;

      if (reserveBalance < totalNeeded) {
        console.error('❌ Insufficient balance in Gas Reserve wallet');
        console.error(`   Need: ${ethers.formatEther(totalNeeded)} MATIC`);
        console.error(`   Have: ${ethers.formatEther(reserveBalance)} MATIC`);
        return false;
      }

      // Build transaction (simple ETH transfer)
      const tx = {
        to: this.executorAddress,
        value: this.config.refillAmount,
        gasLimit: gasLimit,
        maxFeePerGas: maxFeePerGas,
        maxPriorityFeePerGas: feeData.maxPriorityFeePerGas || ethers.parseUnits('30', 'gwei'),
        chainId: 137, // Polygon
        type: 2 // EIP-1559
      };

      // Send transaction
      const txResponse = await this.gasReserveWallet.sendTransaction(tx);
      console.log(`   Transaction hash: ${txResponse.hash}`);
      
      // Wait for confirmation
      const receipt = await txResponse.wait();
      
      if (receipt && receipt.status === 1) {
        console.log(`✅ Refill successful!`);
        console.log(`   Block: ${receipt.blockNumber}`);
        console.log(`   Gas used: ${receipt.gasUsed.toString()}`);
        
        // Update refill history
        this.refillHistory.push(Date.now());
        
        // Log new balances
        const newReserveBalance = await this.provider.getBalance(this.gasReserveWallet.address);
        const newExecutorBalance = await this.provider.getBalance(this.executorAddress);
        console.log(`   New Reserve Balance: ${ethers.formatEther(newReserveBalance)} MATIC`);
        console.log(`   New Executor Balance: ${ethers.formatEther(newExecutorBalance)} MATIC`);
        
        return true;
      } else {
        console.error('❌ Refill transaction failed');
        return false;
      }

    } catch (error: any) {
      console.error('❌ Refill error:', error.message);
      return false;
    }
  }

  /**
   * Check executor balance and refill if needed
   */
  private async checkAndRefill(): Promise<void> {
    try {
      const executorBalance = await this.provider.getBalance(this.executorAddress);
      
      // Log status periodically (every 10 checks)
      if (Math.random() < 0.1) {
        console.log(`\n📊 Status Check`);
        console.log(`   Executor Balance: ${ethers.formatEther(executorBalance)} MATIC`);
        console.log(`   Minimum Threshold: ${ethers.formatEther(this.config.minExecutorBalance)} MATIC`);
      }

      // Check if refill is needed
      if (executorBalance < this.config.minExecutorBalance) {
        console.log(`\n🚨 LOW BALANCE ALERT!`);
        console.log(`   Current: ${ethers.formatEther(executorBalance)} MATIC`);
        console.log(`   Threshold: ${ethers.formatEther(this.config.minExecutorBalance)} MATIC`);
        
        await this.executeRefill();
      }

    } catch (error: any) {
      console.error('❌ Check error:', error.message);
    }
  }

  /**
   * Start continuous monitoring
   */
  async start() {
    this.isRunning = true;
    console.log('🏃 Starting continuous gas monitoring...\n');

    while (this.isRunning) {
      await this.checkAndRefill();
      await new Promise(resolve => setTimeout(resolve, this.config.checkIntervalMs));
    }
  }

  /**
   * Stop monitoring
   */
  stop() {
    this.isRunning = false;
    console.log('\n🛑 Gas monitoring stopped\n');
  }

  /**
   * Manual refill trigger
   */
  async manualRefill(): Promise<boolean> {
    console.log('\n🔧 Manual refill triggered...');
    return await this.executeRefill();
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<GasRefillConfig>) {
    this.config = { ...this.config, ...newConfig };
    console.log('\n⚙️  Configuration updated:');
    console.log(`   Min Executor Balance: ${ethers.formatEther(this.config.minExecutorBalance)} MATIC`);
    console.log(`   Refill Amount: ${ethers.formatEther(this.config.refillAmount)} MATIC`);
    console.log(`   Max Refills/Hour: ${this.config.maxRefillsPerHour}`);
  }

  /**
   * Get current status
   */
  async getStatus() {
    const reserveBalance = await this.provider.getBalance(this.gasReserveWallet.address);
    const executorBalance = await this.provider.getBalance(this.executorAddress);
    
    return {
      gasReserveAddress: this.gasReserveWallet.address,
      executorAddress: this.executorAddress,
      reserveBalance: ethers.formatEther(reserveBalance),
      executorBalance: ethers.formatEther(executorBalance),
      minThreshold: ethers.formatEther(this.config.minExecutorBalance),
      refillAmount: ethers.formatEther(this.config.refillAmount),
      refillsLastHour: this.refillHistory.filter(t => t > Date.now() - 3600000).length,
      maxRefillsPerHour: this.config.maxRefillsPerHour,
      isRunning: this.isRunning
    };
  }
}

// ============ Entry Point ============

async function main() {
  const manager = new GasRefillManager();
  
  try {
    await manager.initialize();
    
    // Graceful shutdown handlers
    process.on('SIGINT', () => {
      console.log('\n\n📛 Received SIGINT, shutting down...');
      manager.stop();
      process.exit(0);
    });

    process.on('SIGTERM', () => {
      console.log('\n\n📛 Received SIGTERM, shutting down...');
      manager.stop();
      process.exit(0);
    });

    // Start monitoring
    await manager.start();
    
  } catch (error: any) {
    console.error('💥 Fatal error:', error.message);
    process.exit(1);
  }
}

// Allow module to be imported or run directly
if (require.main === module) {
  main().catch(console.error);
}

export default GasRefillManager;