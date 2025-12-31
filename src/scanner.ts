import { ethers } from 'ethers';
import { FlashbotsBundleProvider } from '@flashbots/ethers-provider-bundle';
import dotenv from 'dotenv';

dotenv.config();

// ============ Configuration ============

interface ArbitrageConfig {
  minProfitWei: bigint;
  minProfitPercentage: number;
  maxGasPrice: bigint;
  slippageTolerance: number; // basis points
  autoWithdrawThreshold: bigint;
}

interface DEXConfig {
  name: string;
  routerAddress: string;
  factoryAddress: string;
  index: number;
}

interface TokenPair {
  tokenA: string;
  tokenB: string;
  decimalsA: number;
  decimalsB: number;
}

// ============ Constants ============

const POLYGON_RPC = process.env.POLYGON_RPC_URL!;
const EXECUTOR_PRIVATE_KEY = process.env.EXECUTOR_WALLET_PRIVATE_KEY!; // Wallet A
const CONTRACT_ADDRESS = process.env.ARBITRAGE_CONTRACT_ADDRESS!;

const FLASHBOTS_RELAY_POLYGON = 'https://polygon.flashbots.net';

const DEXES: DEXConfig[] = [
  {
    name: 'QuickSwap',
    routerAddress: '0xa5E0829CaCEd8fFDD4De3c43696c57F7D7A678ff',
    factoryAddress: '0x5757371414417b8C6CAad45bAeF941aBc7d3Ab32',
    index: 0,
  },
  {
    name: 'SushiSwap',
    routerAddress: '0x1b02dA8Cb0d097eB8D57A175b88c7D8b47997506',
    factoryAddress: '0xc35DADB65012eC5796536bD9864eD8773aBc74C4',
    index: 1,
  },
  {
    name: 'ApeSwap',
    routerAddress: '0xC0788A3aD43d79aa53B09c2EaCc313A787d1d607',
    factoryAddress: '0xCf083Be4164828f00cAE704EC15a36D711491284',
    index: 2,
  },
];

const WATCHED_TOKENS: TokenPair[] = [
  {
    tokenA: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270', // WMATIC
    tokenB: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174', // USDC
    decimalsA: 18,
    decimalsB: 6,
  },
  {
    tokenA: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270', // WMATIC
    tokenB: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619', // WETH
    decimalsA: 18,
    decimalsB: 18,
  },
  {
    tokenA: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174', // USDC
    tokenB: '0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063', // DAI
    decimalsA: 6,
    decimalsB: 18,
  },
];

const CONFIG: ArbitrageConfig = {
  minProfitWei: ethers.parseEther('0.5'), // 0.5 MATIC minimum profit
  minProfitPercentage: 0.3, // 0.3% minimum profit
  maxGasPrice: ethers.parseUnits('500', 'gwei'),
  slippageTolerance: 50, // 0.5%
  autoWithdrawThreshold: ethers.parseEther('50'), // Auto-withdraw at 50 MATIC
};

// ============ ABI Definitions ============

const ROUTER_ABI = [
  'function getAmountsOut(uint amountIn, address[] memory path) public view returns (uint[] memory amounts)',
  'function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) external returns (uint[] memory amounts)',
];

const ERC20_ABI = [
  'function balanceOf(address) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function approve(address spender, uint256 amount) returns (bool)',
];

const ARBITRAGE_ABI = [
  'function executeArbitrage(address token, uint256 amount, uint8[] calldata dexPath, address[][] calldata tokenPath, uint256[] calldata minAmountsOut) external',
  'function getAccumulatedProfit() external view returns (uint256)',
  'function getConfig() external view returns (address executor, address treasury, uint256 threshold, uint256 minProfit, bool isPaused)',
];

// ============ Main Scanner Class ============

class ArbitrageScanner {
  private provider: ethers.JsonRpcProvider;
  private wallet: ethers.Wallet;
  private contract: ethers.Contract;
  private flashbotsProvider: FlashbotsBundleProvider | null = null;
  private isRunning: boolean = false;
  private lastExecutionTime: number = 0;
  private minExecutionInterval: number = 15000; // 15 seconds between attempts

  constructor() {
    this.provider = new ethers.JsonRpcProvider(POLYGON_RPC);
    this.wallet = new ethers.Wallet(EXECUTOR_PRIVATE_KEY, this.provider);
    this.contract = new ethers.Contract(CONTRACT_ADDRESS, ARBITRAGE_ABI, this.wallet);
  }

  async initialize() {
    console.log('🚀 Initializing Arbitrage Scanner...');
    console.log(`📍 Executor Wallet: ${this.wallet.address}`);
    console.log(`📄 Contract Address: ${CONTRACT_ADDRESS}`);

    // Initialize Flashbots for Polygon
    try {
      this.flashbotsProvider = await FlashbotsBundleProvider.create(
        this.provider,
        this.wallet,
        FLASHBOTS_RELAY_POLYGON
      );
      console.log('✅ Flashbots provider initialized');
    } catch (error) {
      console.warn('⚠️  Flashbots not available, using direct submission');
    }

    // Verify contract configuration
    const config = await this.contract.getConfig();
    console.log(`\n⚙️  Contract Configuration:`);
    console.log(`   Executor: ${config.executor}`);
    console.log(`   Treasury: ${config.treasury}`);
    console.log(`   Auto-Withdraw Threshold: ${ethers.formatEther(config.threshold)} MATIC`);
    console.log(`   Min Profit: ${config.minProfit} basis points`);
    console.log(`   Paused: ${config.isPaused}`);

    if (config.executor.toLowerCase() !== this.wallet.address.toLowerCase()) {
      throw new Error('Wallet mismatch: This wallet is not the executor');
    }

    if (config.isPaused) {
      throw new Error('Contract is paused');
    }

    console.log('\n✅ Initialization complete\n');
  }

  /**
   * Get quote from a specific DEX
   */
  async getQuote(dex: DEXConfig, amountIn: bigint, path: string[]): Promise<bigint | null> {
    try {
      const router = new ethers.Contract(dex.routerAddress, ROUTER_ABI, this.provider);
      const amounts = await router.getAmountsOut(amountIn, path);
      return amounts[amounts.length - 1];
    } catch (error) {
      return null;
    }
  }

  /**
   * Calculate optimal arbitrage path
   */
  async findArbitrageOpportunity(
    pair: TokenPair,
    flashLoanAmount: bigint
  ): Promise<{
    profitable: boolean;
    path: number[];
    tokenPaths: string[][];
    expectedProfit: bigint;
    minAmountsOut: bigint[];
  } | null> {
    const results: Array<{
      dex: DEXConfig;
      amountOut: bigint;
    }> = [];

    // Get quotes from all DEXes for tokenA -> tokenB
    for (const dex of DEXES) {
      const amountOut = await this.getQuote(dex, flashLoanAmount, [pair.tokenA, pair.tokenB]);
      if (amountOut) {
        results.push({ dex, amountOut });
      }
    }

    if (results.length < 2) return null;

    // Sort by best rate (highest output)
    results.sort((a, b) => (b.amountOut > a.amountOut ? 1 : -1));

    const bestBuy = results[0]; // Best DEX to buy tokenB
    const bestSell = results[results.length - 1]; // Best DEX to sell tokenB back

    // Now get quote for reverse trade
    const amountOutFinal = await this.getQuote(bestSell.dex, bestBuy.amountOut, [
      pair.tokenB,
      pair.tokenA,
    ]);

    if (!amountOutFinal) return null;

    // Calculate profit (excluding flash loan fee)
    const flashLoanFee = (flashLoanAmount * BigInt(9)) / BigInt(10000); // 0.09% Aave fee
    const totalOwed = flashLoanAmount + flashLoanFee;
    const profit = amountOutFinal - totalOwed;

    // Check if profitable
    const profitPercentage = (Number(profit) / Number(flashLoanAmount)) * 100;
    const isProfitable =
      profit > CONFIG.minProfitWei && profitPercentage > CONFIG.minProfitPercentage;

    // Calculate minimum amounts out with slippage
    const slippageMultiplier = BigInt(10000 - CONFIG.slippageTolerance);
    const minOut1 = (bestBuy.amountOut * slippageMultiplier) / BigInt(10000);
    const minOut2 = (amountOutFinal * slippageMultiplier) / BigInt(10000);

    return {
      profitable: isProfitable,
      path: [bestBuy.dex.index, bestSell.dex.index],
      tokenPaths: [
        [pair.tokenA, pair.tokenB],
        [pair.tokenB, pair.tokenA],
      ],
      expectedProfit: profit,
      minAmountsOut: [minOut1, minOut2],
    };
  }

  /**
   * Estimate gas cost for arbitrage execution
   */
  async estimateGasCost(): Promise<bigint> {
    const feeData = await this.provider.getFeeData();
    const gasPrice = feeData.gasPrice || CONFIG.maxGasPrice;

    if (gasPrice > CONFIG.maxGasPrice) {
      throw new Error('Gas price too high');
    }

    // Estimated gas for flash loan arbitrage: ~400k gas
    const estimatedGas = BigInt(400000);
    return gasPrice * estimatedGas;
  }

  /**
   * Execute arbitrage transaction via Flashbots
   */
  async executeArbitrage(
    token: string,
    amount: bigint,
    opportunity: {
      path: number[];
      tokenPaths: string[][];
      minAmountsOut: bigint[];
    }
  ): Promise<boolean> {
    try {
      console.log('\n💼 Preparing arbitrage transaction...');

      // Build transaction
      const tx = await this.contract.executeArbitrage.populateTransaction(
        token,
        amount,
        opportunity.path,
        opportunity.tokenPaths,
        opportunity.minAmountsOut
      );

      tx.from = this.wallet.address;
      tx.chainId = BigInt(137); // Polygon
      tx.type = 2; // EIP-1559

      const feeData = await this.provider.getFeeData();
      tx.maxFeePerGas = feeData.maxFeePerGas ?? BigInt(0);
      tx.maxPriorityFeePerGas = feeData.maxPriorityFeePerGas ?? BigInt(0);

      // Estimate gas
      try {
        const gasEstimate = await this.provider.estimateGas(tx);
        tx.gasLimit = (gasEstimate * BigInt(120)) / BigInt(100); // 20% buffer
      } catch (error) {
        console.error('❌ Gas estimation failed:', error);
        return false;
      }

      // Submit via Flashbots if available
      if (this.flashbotsProvider) {
        console.log('🔒 Submitting via Flashbots...');

        const signedTx = await this.wallet.signTransaction(tx);
        const bundleResponse = await (this.flashbotsProvider as any).sendPrivateTransaction(
          signedTx
        );

        console.log('✅ Transaction submitted privately');
        console.log(`   Bundle hash: ${bundleResponse}`);
        return true;
      } else {
        // Fallback to direct submission (less MEV-safe)
        console.log('⚠️  Submitting directly to mempool (not MEV-safe)...');
        const txResponse = await this.wallet.sendTransaction(tx);
        console.log(`📤 Transaction hash: ${txResponse.hash}`);

        const receipt = await txResponse.wait();
        console.log(`✅ Transaction confirmed in block ${receipt?.blockNumber}`);
        return receipt?.status === 1;
      }
    } catch (error: any) {
      console.error('❌ Execution failed:', error.message);
      return false;
    }
  }

  /**
   * Main scanning loop
   */
  async scan() {
    for (const pair of WATCHED_TOKENS) {
      try {
        // Use dynamic flash loan amount based on liquidity
        const flashLoanAmount = ethers.parseUnits('1000', pair.decimalsA);

        console.log(
          `\n🔍 Scanning ${pair.tokenA.slice(0, 6)}...${pair.tokenA.slice(-4)} <-> ${pair.tokenB.slice(0, 6)}...${pair.tokenB.slice(-4)}`
        );

        const opportunity = await this.findArbitrageOpportunity(pair, flashLoanAmount);

        if (!opportunity) {
          console.log('   ❌ No quotes available');
          continue;
        }

        if (!opportunity.profitable) {
          console.log(
            `   📊 Not profitable (${ethers.formatEther(opportunity.expectedProfit)} MATIC)`
          );
          continue;
        }

        // Calculate gas cost
        const gasCost = await this.estimateGasCost();
        const netProfit = opportunity.expectedProfit - gasCost;

        if (netProfit <= BigInt(0)) {
          console.log(`   ⛽ Gas cost exceeds profit`);
          continue;
        }

        console.log('\n🎯 PROFITABLE OPPORTUNITY FOUND!');
        console.log(`   Expected Profit: ${ethers.formatEther(opportunity.expectedProfit)} MATIC`);
        console.log(`   Gas Cost: ${ethers.formatEther(gasCost)} MATIC`);
        console.log(`   Net Profit: ${ethers.formatEther(netProfit)} MATIC`);
        console.log(`   Path: DEX ${opportunity.path[0]} -> DEX ${opportunity.path[1]}`);

        // Rate limiting
        const now = Date.now();
        if (now - this.lastExecutionTime < this.minExecutionInterval) {
          console.log('   ⏱️  Rate limit: waiting before execution');
          continue;
        }

        // Execute
        const success = await this.executeArbitrage(pair.tokenA, flashLoanAmount, opportunity);

        if (success) {
          this.lastExecutionTime = now;
          console.log('✅ Arbitrage executed successfully!');
        }
      } catch (error: any) {
        console.error(`❌ Error scanning pair:`, error.message);
      }
    }
  }

  /**
   * Start continuous scanning
   */
  async start() {
    this.isRunning = true;
    console.log('\n🏃 Starting continuous scan...\n');

    while (this.isRunning) {
      try {
        await this.scan();

        // Wait before next scan
        await new Promise(resolve => setTimeout(resolve, 5000)); // 5 second interval
      } catch (error: any) {
        console.error('❌ Scan error:', error.message);
        await new Promise(resolve => setTimeout(resolve, 10000)); // Wait longer on error
      }
    }
  }

  /**
   * Stop scanner
   */
  stop() {
    this.isRunning = false;
    console.log('\n🛑 Scanner stopped\n');
  }
}

// ============ Entry Point ============

async function main() {
  const scanner = new ArbitrageScanner();

  try {
    await scanner.initialize();

    // Graceful shutdown
    process.on('SIGINT', () => {
      console.log('\n\n📛 Received SIGINT, shutting down gracefully...');
      scanner.stop();
      process.exit(0);
    });

    process.on('SIGTERM', () => {
      console.log('\n\n📛 Received SIGTERM, shutting down gracefully...');
      scanner.stop();
      process.exit(0);
    });

    await scanner.start();
  } catch (error: any) {
    console.error('💥 Fatal error:', error.message);
    process.exit(1);
  }
}

main().catch(console.error);
