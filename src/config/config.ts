import { ethers } from 'ethers';
import dotenv from 'dotenv';

dotenv.config();

export interface SystemConfig {
  network: NetworkConfig;
  wallets: WalletConfig;
  arbitrage: ArbitrageConfig;
  gasRefill: GasRefillConfig;
  monitoring: MonitoringConfig;
  dexes: DEXConfig[];
  tokens: TokenConfig[];
}

export interface NetworkConfig {
  chainId: number;
  name: string;
  rpcUrl: string;
  backupRpcUrl?: string;
  explorerUrl: string;
  aavePoolProvider: string;
  flashbotsRelay?: string;
}

export interface WalletConfig {
  executorAddress: string;
  executorPrivateKey: string;
  gasReserveAddress: string;
  gasReservePrivateKey: string;
  treasuryAddress: string;
}

export interface ArbitrageConfig {
  contractAddress: string;
  minProfitWei: bigint;
  minProfitPercentage: number;
  maxGasPrice: bigint;
  slippageTolerance: number; // basis points
  autoWithdrawThreshold: bigint;
  scanInterval: number; // milliseconds
  minExecutionInterval: number; // milliseconds
  maxConcurrentExecutions: number;
}

export interface GasRefillConfig {
  minExecutorBalance: bigint;
  refillAmount: bigint;
  maxRefillsPerHour: number;
  checkIntervalMs: number;
  emergencyThreshold: bigint;
}

export interface MonitoringConfig {
  enableLogging: boolean;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  enableAlerts: boolean;
  discordWebhook?: string;
  telegramBotToken?: string;
  telegramChatId?: string;
  metricsInterval: number; // milliseconds
}

export interface DEXConfig {
  name: string;
  routerAddress: string;
  factoryAddress: string;
  index: number;
  fee: number; // basis points
  enabled: boolean;
}

export interface TokenConfig {
  symbol: string;
  address: string;
  decimals: number;
  minLiquidity: bigint;
  enabled: boolean;
}

export interface TokenPairConfig {
  tokenA: TokenConfig;
  tokenB: TokenConfig;
  enabled: boolean;
  priority: number; // 1-10, higher = more frequent scanning
}

class ConfigManager {
  private config: SystemConfig;

  constructor() {
    this.config = this.loadConfig();
    this.validate();
  }

  private loadConfig(): SystemConfig {
    return {
      network: this.loadNetworkConfig(),
      wallets: this.loadWalletConfig(),
      arbitrage: this.loadArbitrageConfig(),
      gasRefill: this.loadGasRefillConfig(),
      monitoring: this.loadMonitoringConfig(),
      dexes: this.loadDEXConfigs(),
      tokens: this.loadTokenConfigs(),
    };
  }

  private loadNetworkConfig(): NetworkConfig {
    const isTestnet = process.env.USE_TESTNET === 'true';
    
    if (isTestnet) {
      return {
        chainId: 80001,
        name: 'Mumbai',
        rpcUrl: process.env.MUMBAI_RPC_URL || 'https://rpc-mumbai.maticvigil.com',
        explorerUrl: 'https://mumbai.polygonscan.com',
        aavePoolProvider: '0x5343b5bA672Ae99d627A1C87866b8E53F47Db2E6',
      };
    }

    return {
      chainId: 137,
      name: 'Polygon',
      rpcUrl: this.getRequired('POLYGON_RPC_URL'),
      backupRpcUrl: process.env.POLYGON_RPC_BACKUP,
      explorerUrl: 'https://polygonscan.com',
      aavePoolProvider: process.env.AAVE_POOL_ADDRESS_PROVIDER || 
        '0xa97684ead0e402dC232d5A977953DF7ECBaB3CDb',
      flashbotsRelay: process.env.FLASHBOTS_RELAY_URL || 
        'https://polygon.flashbots.net',
    };
  }

  private loadWalletConfig(): WalletConfig {
    return {
      executorAddress: this.getRequired('EXECUTOR_WALLET_ADDRESS'),
      executorPrivateKey: this.getRequired('EXECUTOR_WALLET_PRIVATE_KEY'),
      gasReserveAddress: this.getRequired('GAS_RESERVE_WALLET_ADDRESS'),
      gasReservePrivateKey: this.getRequired('GAS_RESERVE_WALLET_PRIVATE_KEY'),
      treasuryAddress: this.getRequired('TREASURY_WALLET_ADDRESS'),
    };
  }

  private loadArbitrageConfig(): ArbitrageConfig {
    return {
      contractAddress: this.getRequired('ARBITRAGE_CONTRACT_ADDRESS'),
      minProfitWei: ethers.parseEther(process.env.MIN_PROFIT_MATIC || '0.5'),
      minProfitPercentage: parseFloat(process.env.MIN_PROFIT_PERCENTAGE || '0.3'),
      maxGasPrice: ethers.parseUnits(process.env.MAX_GAS_PRICE_GWEI || '500', 'gwei'),
      slippageTolerance: parseInt(process.env.SLIPPAGE_TOLERANCE_BP || '50'),
      autoWithdrawThreshold: ethers.parseEther(process.env.AUTO_WITHDRAW_THRESHOLD || '50'),
      scanInterval: parseInt(process.env.SCAN_INTERVAL_MS || '5000'),
      minExecutionInterval: parseInt(process.env.MIN_EXECUTION_INTERVAL_MS || '15000'),
      maxConcurrentExecutions: parseInt(process.env.MAX_CONCURRENT_EXECUTIONS || '1'),
    };
  }

  private loadGasRefillConfig(): GasRefillConfig {
    return {
      minExecutorBalance: ethers.parseEther(process.env.GAS_REFILL_MIN_BALANCE || '2'),
      refillAmount: ethers.parseEther(process.env.GAS_REFILL_AMOUNT || '5'),
      maxRefillsPerHour: parseInt(process.env.GAS_REFILL_MAX_PER_HOUR || '10'),
      checkIntervalMs: parseInt(process.env.GAS_REFILL_CHECK_INTERVAL_MS || '60000'),
      emergencyThreshold: ethers.parseEther(process.env.GAS_EMERGENCY_THRESHOLD || '0.5'),
    };
  }

  private loadMonitoringConfig(): MonitoringConfig {
    return {
      enableLogging: process.env.ENABLE_TX_LOGGING !== 'false',
      logLevel: (process.env.LOG_LEVEL as any) || 'info',
      enableAlerts: process.env.ENABLE_ALERTS === 'true',
      discordWebhook: process.env.DISCORD_WEBHOOK_URL,
      telegramBotToken: process.env.TELEGRAM_BOT_TOKEN,
      telegramChatId: process.env.TELEGRAM_CHAT_ID,
      metricsInterval: parseInt(process.env.METRICS_INTERVAL_MS || '300000'), // 5 min
    };
  }

  private loadDEXConfigs(): DEXConfig[] {
    return [
      {
        name: 'QuickSwap',
        routerAddress: process.env.QUICKSWAP_ROUTER || '0xa5E0829CaCEd8fFDD4De3c43696c57F7D7A678ff',
        factoryAddress: process.env.QUICKSWAP_FACTORY || '0x5757371414417b8C6CAad45bAeF941aBc7d3Ab32',
        index: 0,
        fee: 30, // 0.3%
        enabled: true,
      },
      {
        name: 'SushiSwap',
        routerAddress: process.env.SUSHISWAP_ROUTER || '0x1b02dA8Cb0d097eB8D57A175b88c7D8b47997506',
        factoryAddress: process.env.SUSHISWAP_FACTORY || '0xc35DADB65012eC5796536bD9864eD8773aBc74C4',
        index: 1,
        fee: 30,
        enabled: true,
      },
      {
        name: 'ApeSwap',
        routerAddress: process.env.APESWAP_ROUTER || '0xC0788A3aD43d79aa53B09c2EaCc313A787d1d607',
        factoryAddress: process.env.APESWAP_FACTORY || '0xCf083Be4164828f00cAE704EC15a36D711491284',
        index: 2,
        fee: 20, // 0.2%
        enabled: true,
      },
    ];
  }

  private loadTokenConfigs(): TokenConfig[] {
    return [
      {
        symbol: 'WMATIC',
        address: process.env.WMATIC_ADDRESS || '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
        decimals: 18,
        minLiquidity: ethers.parseEther('100000'),
        enabled: true,
      },
      {
        symbol: 'USDC',
        address: process.env.USDC_ADDRESS || '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174',
        decimals: 6,
        minLiquidity: ethers.parseUnits('100000', 6),
        enabled: true,
      },
      {
        symbol: 'USDT',
        address: process.env.USDT_ADDRESS || '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
        decimals: 6,
        minLiquidity: ethers.parseUnits('100000', 6),
        enabled: true,
      },
      {
        symbol: 'WETH',
        address: process.env.WETH_ADDRESS || '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619',
        decimals: 18,
        minLiquidity: ethers.parseEther('50'),
        enabled: true,
      },
      {
        symbol: 'DAI',
        address: process.env.DAI_ADDRESS || '0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063',
        decimals: 18,
        minLiquidity: ethers.parseEther('100000'),
        enabled: true,
      },
      {
        symbol: 'WBTC',
        address: process.env.WBTC_ADDRESS || '0x1BFD67037B42Cf73acF2047067bd4F2C47D9BfD6',
        decimals: 8,
        minLiquidity: ethers.parseUnits('5', 8),
        enabled: true,
      },
    ];
  }

  private getRequired(key: string): string {
    const value = process.env[key];
    if (!value) {
      throw new Error(`Required environment variable ${key} is not set`);
    }
    return value;
  }

  private validate(): void {
    // Validate wallet addresses are different
    const { executorAddress, gasReserveAddress, treasuryAddress } = this.config.wallets;
    
    if (executorAddress.toLowerCase() === gasReserveAddress.toLowerCase()) {
      throw new Error('Executor and Gas Reserve wallets must be different');
    }
    
    if (executorAddress.toLowerCase() === treasuryAddress.toLowerCase()) {
      throw new Error('Executor and Treasury wallets must be different');
    }
    
    if (gasReserveAddress.toLowerCase() === treasuryAddress.toLowerCase()) {
      throw new Error('Gas Reserve and Treasury wallets must be different');
    }

    // Validate addresses are valid
    const addresses = [
      executorAddress,
      gasReserveAddress,
      treasuryAddress,
      this.config.arbitrage.contractAddress,
    ];

    for (const addr of addresses) {
      if (!ethers.isAddress(addr)) {
        throw new Error(`Invalid address: ${addr}`);
      }
    }

    // Validate numeric values
    if (this.config.arbitrage.minProfitWei <= 0n) {
      throw new Error('minProfitWei must be positive');
    }

    if (this.config.arbitrage.slippageTolerance < 0 || this.config.arbitrage.slippageTolerance > 10000) {
      throw new Error('slippageTolerance must be between 0 and 10000 basis points');
    }

    // Validate at least one DEX is enabled
    if (!this.config.dexes.some(dex => dex.enabled)) {
      throw new Error('At least one DEX must be enabled');
    }

    // Validate at least one token is enabled
    if (!this.config.tokens.some(token => token.enabled)) {
      throw new Error('At least one token must be enabled');
    }
  }

  public getConfig(): SystemConfig {
    return this.config;
  }

  public getNetwork(): NetworkConfig {
    return this.config.network;
  }

  public getWallets(): WalletConfig {
    return this.config.wallets;
  }

  public getArbitrage(): ArbitrageConfig {
    return this.config.arbitrage;
  }

  public getGasRefill(): GasRefillConfig {
    return this.config.gasRefill;
  }

  public getMonitoring(): MonitoringConfig {
    return this.config.monitoring;
  }

  public getDEXes(): DEXConfig[] {
    return this.config.dexes.filter(dex => dex.enabled);
  }

  public getTokens(): TokenConfig[] {
    return this.config.tokens.filter(token => token.enabled);
  }

  public getTokenPairs(): TokenPairConfig[] {
    const tokens = this.getTokens();
    const pairs: TokenPairConfig[] = [];

    // Generate all possible pairs
    for (let i = 0; i < tokens.length; i++) {
      for (let j = i + 1; j < tokens.length; j++) {
        pairs.push({
          tokenA: tokens[i],
          tokenB: tokens[j],
          enabled: true,
          priority: this.calculatePairPriority(tokens[i], tokens[j]),
        });
      }
    }

    return pairs.sort((a, b) => b.priority - a.priority);
  }

  private calculatePairPriority(tokenA: TokenConfig, tokenB: TokenConfig): number {
    // Priority logic: prefer stablecoin pairs and high liquidity tokens
    const stablecoins = ['USDC', 'USDT', 'DAI'];
    const majorTokens = ['WMATIC', 'WETH', 'WBTC'];

    let priority = 5; // Base priority

    // Both stablecoins: highest priority
    if (stablecoins.includes(tokenA.symbol) && stablecoins.includes(tokenB.symbol)) {
      priority = 10;
    }
    // One stablecoin, one major: high priority
    else if (
      (stablecoins.includes(tokenA.symbol) && majorTokens.includes(tokenB.symbol)) ||
      (stablecoins.includes(tokenB.symbol) && majorTokens.includes(tokenA.symbol))
    ) {
      priority = 9;
    }
    // Both major tokens: medium-high priority
    else if (majorTokens.includes(tokenA.symbol) && majorTokens.includes(tokenB.symbol)) {
      priority = 8;
    }
    // One major token: medium priority
    else if (majorTokens.includes(tokenA.symbol) || majorTokens.includes(tokenB.symbol)) {
      priority = 6;
    }

    return priority;
  }

  public updateConfig(updates: Partial<SystemConfig>): void {
    this.config = { ...this.config, ...updates };
    this.validate();
  }

  public isDryRun(): boolean {
    return process.env.DRY_RUN === 'true';
  }

  public isVerbose(): boolean {
    return process.env.VERBOSE === 'true';
  }
}

// Singleton instance
const configManager = new ConfigManager();
export default configManager;