import { ethers } from 'ethers';
import configManager from '../config/config';
import alertManager from './AlertManager';

interface HealthStatus {
  overall: 'healthy' | 'warning' | 'critical';
  components: {
    wallets: ComponentHealth;
    contract: ComponentHealth;
    rpc: ComponentHealth;
    gasPrice: ComponentHealth;
    performance: ComponentHealth;
  };
  timestamp: Date;
}

interface ComponentHealth {
  status: 'healthy' | 'warning' | 'critical';
  message: string;
  details?: any;
}

interface PerformanceMetrics {
  successfulTrades: number;
  failedTrades: number;
  totalProfit: bigint;
  averageProfit: bigint;
  totalGasCost: bigint;
  uptime: number;
  lastTradeTime: Date | null;
}

class HealthMonitor {
  private provider: ethers.JsonRpcProvider;
  private config = configManager.getConfig();
  private metrics: PerformanceMetrics;
  private startTime: Date;
  private isRunning = false;

  constructor() {
    this.provider = new ethers.JsonRpcProvider(this.config.network.rpcUrl);
    this.startTime = new Date();
    this.metrics = {
      successfulTrades: 0,
      failedTrades: 0,
      totalProfit: 0n,
      totalGasCost: 0n,
      averageProfit: 0n,
      uptime: 0,
      lastTradeTime: null,
    };
  }

  /**
   * Start continuous health monitoring
   */
  async start(): Promise<void> {
    if (this.isRunning) return;

    this.isRunning = true;
    console.log('🏥 Health Monitor started');

    while (this.isRunning) {
      try {
        await this.performHealthCheck();
        await new Promise(resolve => 
          setTimeout(resolve, this.config.monitoring.metricsInterval)
        );
      } catch (error: any) {
        console.error('Health check error:', error.message);
        await new Promise(resolve => setTimeout(resolve, 60000)); // Wait 1 min on error
      }
    }
  }

  /**
   * Stop health monitoring
   */
  stop(): void {
    this.isRunning = false;
    console.log('🏥 Health Monitor stopped');
  }

  /**
   * Perform comprehensive health check
   */
  async performHealthCheck(): Promise<HealthStatus> {
    const status: HealthStatus = {
      overall: 'healthy',
      components: {
        wallets: await this.checkWallets(),
        contract: await this.checkContract(),
        rpc: await this.checkRPC(),
        gasPrice: await this.checkGasPrice(),
        performance: this.checkPerformance(),
      },
      timestamp: new Date(),
    };

    // Determine overall health
    const componentStatuses = Object.values(status.components).map(c => c.status);
    
    if (componentStatuses.includes('critical')) {
      status.overall = 'critical';
    } else if (componentStatuses.includes('warning')) {
      status.overall = 'warning';
    }

    // Send alerts if needed
    if (status.overall === 'critical') {
      await alertManager.critical(
        'System Health Critical',
        'One or more critical components are unhealthy',
        this.formatHealthReport(status)
      );
    } else if (status.overall === 'warning') {
      await alertManager.warning(
        'System Health Warning',
        'One or more components need attention',
        this.formatHealthReport(status)
      );
    }

    return status;
  }

  /**
   * Check wallet balances
   */
  private async checkWallets(): Promise<ComponentHealth> {
    try {
      const wallets = this.config.wallets;
      const gasRefillConfig = this.config.gasRefill;

      // Check Wallet A (Executor)
      const balanceA = await this.provider.getBalance(wallets.executorAddress);
      if (balanceA < gasRefillConfig.emergencyThreshold) {
        await alertManager.alertLowGasBalance('Wallet A (Executor)', wallets.executorAddress, balanceA);
        return {
          status: 'critical',
          message: 'Executor wallet critically low',
          details: { balanceA: ethers.formatEther(balanceA) + ' MATIC' },
        };
      } else if (balanceA < gasRefillConfig.minExecutorBalance) {
        return {
          status: 'warning',
          message: 'Executor wallet low, refill pending',
          details: { balanceA: ethers.formatEther(balanceA) + ' MATIC' },
        };
      }

      // Check Wallet B (Gas Reserve)
      const balanceB = await this.provider.getBalance(wallets.gasReserveAddress);
      const minReserveBalance = gasRefillConfig.refillAmount * 10n; // 10x refill amount

      if (balanceB < gasRefillConfig.refillAmount) {
        await alertManager.alertLowGasBalance('Wallet B (Gas Reserve)', wallets.gasReserveAddress, balanceB);
        return {
          status: 'critical',
          message: 'Gas reserve wallet depleted',
          details: { 
            balanceB: ethers.formatEther(balanceB) + ' MATIC',
            required: ethers.formatEther(gasRefillConfig.refillAmount) + ' MATIC',
          },
        };
      } else if (balanceB < minReserveBalance) {
        return {
          status: 'warning',
          message: 'Gas reserve running low',
          details: { balanceB: ethers.formatEther(balanceB) + ' MATIC' },
        };
      }

      // Check Wallet C (Treasury) - just report balance
      const balanceC = await this.provider.getBalance(wallets.treasuryAddress);

      return {
        status: 'healthy',
        message: 'All wallet balances healthy',
        details: {
          executorBalance: ethers.formatEther(balanceA) + ' MATIC',
          gasReserveBalance: ethers.formatEther(balanceB) + ' MATIC',
          treasuryBalance: ethers.formatEther(balanceC) + ' MATIC',
        },
      };
    } catch (error: any) {
      return {
        status: 'critical',
        message: 'Failed to check wallet balances',
        details: { error: error.message },
      };
    }
  }

  /**
   * Check contract status
   */
  private async checkContract(): Promise<ComponentHealth> {
    try {
      const ABI = [
        'function getConfig() external view returns (address, address, uint256, uint256, bool)',
        'function getAccumulatedProfit() external view returns (uint256)',
      ];

      const contract = new ethers.Contract(
        this.config.arbitrage.contractAddress,
        ABI,
        this.provider
      );

      const config = await contract.getConfig();
      const accumulatedProfit = await contract.getAccumulatedProfit();

      // Check if paused
      if (config[4]) {
        await alertManager.alertContractPaused();
        return {
          status: 'critical',
          message: 'Contract is paused',
        };
      }

      // Check accumulated profit
      const threshold = this.config.arbitrage.autoWithdrawThreshold;
      const profitPercentage = Number((accumulatedProfit * 100n) / threshold);

      return {
        status: 'healthy',
        message: 'Contract operational',
        details: {
          paused: false,
          accumulatedProfit: ethers.formatEther(accumulatedProfit) + ' MATIC',
          withdrawThreshold: ethers.formatEther(threshold) + ' MATIC',
          fillPercentage: `${profitPercentage.toFixed(1)}%`,
        },
      };
    } catch (error: any) {
      return {
        status: 'critical',
        message: 'Failed to connect to contract',
        details: { error: error.message },
      };
    }
  }

  /**
   * Check RPC connection
   */
  private async checkRPC(): Promise<ComponentHealth> {
    try {
      const start = Date.now();
      const blockNumber = await this.provider.getBlockNumber();
      const latency = Date.now() - start;

      if (latency > 2000) {
        return {
          status: 'warning',
          message: 'RPC latency high',
          details: {
            blockNumber,
            latency: `${latency}ms`,
          },
        };
      }

      return {
        status: 'healthy',
        message: 'RPC connection healthy',
        details: {
          blockNumber,
          latency: `${latency}ms`,
        },
      };
    } catch (error: any) {
      return {
        status: 'critical',
        message: 'RPC connection failed',
        details: { error: error.message },
      };
    }
  }

  /**
   * Check gas price
   */
  private async checkGasPrice(): Promise<ComponentHealth> {
    try {
      const feeData = await this.provider.getFeeData();
      const gasPrice = feeData.gasPrice || 0n;
      const maxGasPrice = this.config.arbitrage.maxGasPrice;

      if (gasPrice > maxGasPrice) {
        await alertManager.alertHighGasPrice(gasPrice, maxGasPrice);
        return {
          status: 'warning',
          message: 'Gas price above threshold',
          details: {
            currentGasPrice: ethers.formatUnits(gasPrice, 'gwei') + ' gwei',
            threshold: ethers.formatUnits(maxGasPrice, 'gwei') + ' gwei',
          },
        };
      }

      return {
        status: 'healthy',
        message: 'Gas price acceptable',
        details: {
          currentGasPrice: ethers.formatUnits(gasPrice, 'gwei') + ' gwei',
          maxGasPrice: ethers.formatUnits(maxGasPrice, 'gwei') + ' gwei',
        },
      };
    } catch (error: any) {
      return {
        status: 'warning',
        message: 'Failed to fetch gas price',
        details: { error: error.message },
      };
    }
  }

  /**
   * Check performance metrics
   */
  private checkPerformance(): ComponentHealth {
    this.metrics.uptime = Math.floor((Date.now() - this.startTime.getTime()) / 1000);

    const totalTrades = this.metrics.successfulTrades + this.metrics.failedTrades;
    const successRate = totalTrades > 0 
      ? (this.metrics.successfulTrades / totalTrades) * 100 
      : 0;

    // Calculate average profit if there are successful trades
    if (this.metrics.successfulTrades > 0) {
      this.metrics.averageProfit = this.metrics.totalProfit / BigInt(this.metrics.successfulTrades);
    }

    // Warnings
    if (successRate < 50 && totalTrades > 10) {
      return {
        status: 'warning',
        message: 'Low success rate',
        details: {
          successRate: `${successRate.toFixed(1)}%`,
          totalTrades,
          successfulTrades: this.metrics.successfulTrades,
        },
      };
    }

    if (this.metrics.lastTradeTime) {
      const hoursSinceLastTrade = (Date.now() - this.metrics.lastTradeTime.getTime()) / (1000 * 60 * 60);
      if (hoursSinceLastTrade > 24) {
        return {
          status: 'warning',
          message: 'No trades in 24 hours',
          details: {
            lastTrade: this.metrics.lastTradeTime.toISOString(),
            hoursSince: hoursSinceLastTrade.toFixed(1),
          },
        };
      }
    }

    return {
      status: 'healthy',
      message: 'Performance metrics healthy',
      details: {
        uptime: `${Math.floor(this.metrics.uptime / 3600)}h ${Math.floor((this.metrics.uptime % 3600) / 60)}m`,
        successRate: `${successRate.toFixed(1)}%`,
        totalProfit: ethers.formatEther(this.metrics.totalProfit) + ' MATIC',
        averageProfit: ethers.formatEther(this.metrics.averageProfit) + ' MATIC',
      },
    };
  }

  /**
   * Update metrics after trade
   */
  recordTrade(success: boolean, profit?: bigint, gasCost?: bigint): void {
    if (success) {
      this.metrics.successfulTrades++;
      if (profit) this.metrics.totalProfit += profit;
      this.metrics.lastTradeTime = new Date();
    } else {
      this.metrics.failedTrades++;
    }

    if (gasCost) {
      this.metrics.totalGasCost += gasCost;
    }
  }

  /**
   * Get current metrics
   */
  getMetrics(): PerformanceMetrics {
    return { ...this.metrics };
  }

  /**
   * Format health report for alerts
   */
  private formatHealthReport(status: HealthStatus): any {
    return {
      'Overall Status': status.overall.toUpperCase(),
      Wallets: status.components.wallets.status,
      Contract: status.components.contract.status,
      RPC: status.components.rpc.status,
      'Gas Price': status.components.gasPrice.status,
      Performance: status.components.performance.status,
    };
  }

  /**
   * Get detailed status report
   */
  async getDetailedStatus(): Promise<string> {
    const status = await this.performHealthCheck();
    
    let report = `
╔════════════════════════════════════════════════════════════╗
║          MEV-SAFE ARBITRAGE SYSTEM HEALTH REPORT           ║
╚════════════════════════════════════════════════════════════╝

Overall Status: ${status.overall.toUpperCase()}
Timestamp: ${status.timestamp.toLocaleString()}

┌─────────────────────────────────────────────────────────────┐
│ WALLETS                                                     │
├─────────────────────────────────────────────────────────────┤
│ Status: ${status.components.wallets.status}
│ ${status.components.wallets.message}
`;

    if (status.components.wallets.details) {
      for (const [key, value] of Object.entries(status.components.wallets.details)) {
        report += `│ ${key}: ${value}\n`;
      }
    }

    report += `└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│ CONTRACT                                                    │
├─────────────────────────────────────────────────────────────┤
│ Status: ${status.components.contract.status}
│ ${status.components.contract.message}
`;

    if (status.components.contract.details) {
      for (const [key, value] of Object.entries(status.components.contract.details)) {
        report += `│ ${key}: ${value}\n`;
      }
    }

    report += `└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│ PERFORMANCE METRICS                                         │
├─────────────────────────────────────────────────────────────┤
`;

    if (status.components.performance.details) {
      for (const [key, value] of Object.entries(status.components.performance.details)) {
        report += `│ ${key}: ${value}\n`;
      }
    }

    report += `└─────────────────────────────────────────────────────────────┘
`;

    return report;
  }
}

// Singleton instance
const healthMonitor = new HealthMonitor();
export default healthMonitor;