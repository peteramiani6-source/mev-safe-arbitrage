import axios from 'axios';
import { ethers } from 'ethers';
import configManager from '../config/config';

export enum AlertLevel {
  INFO = 'INFO',
  WARNING = 'WARNING',
  ERROR = 'ERROR',
  CRITICAL = 'CRITICAL',
}

export interface Alert {
  level: AlertLevel;
  title: string;
  message: string;
  timestamp: Date;
  data?: any;
}

class AlertManager {
  private config = configManager.getMonitoring();
  private alertHistory: Alert[] = [];
  private maxHistorySize = 100;
  private rateLimitMap = new Map<string, number>();
  private rateLimitWindow = 300000; // 5 minutes

  /**
   * Send an alert through configured channels
   */
  async sendAlert(alert: Alert): Promise<void> {
    // Store in history
    this.alertHistory.push(alert);
    if (this.alertHistory.length > this.maxHistorySize) {
      this.alertHistory.shift();
    }

    // Check if alerts are enabled
    if (!this.config.enableAlerts) {
      console.log(`[ALERT ${alert.level}] ${alert.title}: ${alert.message}`);
      return;
    }

    // Rate limiting to prevent spam
    if (this.isRateLimited(alert.title)) {
      return;
    }

    // Send to all configured channels
    const promises: Promise<void>[] = [];

    if (this.config.discordWebhook) {
      promises.push(this.sendDiscordAlert(alert));
    }

    if (this.config.telegramBotToken && this.config.telegramChatId) {
      promises.push(this.sendTelegramAlert(alert));
    }

    await Promise.allSettled(promises);
  }

  /**
   * Send Discord webhook notification
   */
  private async sendDiscordAlert(alert: Alert): Promise<void> {
    if (!this.config.discordWebhook) return;

    const color = this.getAlertColor(alert.level);
    const emoji = this.getAlertEmoji(alert.level);

    try {
      await axios.post(this.config.discordWebhook, {
        embeds: [
          {
            title: `${emoji} ${alert.title}`,
            description: alert.message,
            color: color,
            fields: alert.data
              ? Object.entries(alert.data).map(([key, value]) => ({
                  name: key,
                  value: String(value),
                  inline: true,
                }))
              : undefined,
            timestamp: alert.timestamp.toISOString(),
            footer: {
              text: 'MEV-Safe Arbitrage Bot',
            },
          },
        ],
      });
    } catch (error: any) {
      console.error('Failed to send Discord alert:', error.message);
    }
  }

  /**
   * Send Telegram notification
   */
  private async sendTelegramAlert(alert: Alert): Promise<void> {
    if (!this.config.telegramBotToken || !this.config.telegramChatId) return;

    const emoji = this.getAlertEmoji(alert.level);
    let message = `${emoji} *${alert.title}*\n\n${alert.message}`;

    if (alert.data) {
      message += '\n\n*Details:*\n';
      for (const [key, value] of Object.entries(alert.data)) {
        message += `• ${key}: ${value}\n`;
      }
    }

    message += `\n_${alert.timestamp.toLocaleString()}_`;

    try {
      await axios.post(
        `https://api.telegram.org/bot${this.config.telegramBotToken}/sendMessage`,
        {
          chat_id: this.config.telegramChatId,
          text: message,
          parse_mode: 'Markdown',
        }
      );
    } catch (error: any) {
      console.error('Failed to send Telegram alert:', error.message);
    }
  }

  /**
   * Quick alert methods for common scenarios
   */
  async info(title: string, message: string, data?: any): Promise<void> {
    await this.sendAlert({
      level: AlertLevel.INFO,
      title,
      message,
      timestamp: new Date(),
      data,
    });
  }

  async warning(title: string, message: string, data?: any): Promise<void> {
    await this.sendAlert({
      level: AlertLevel.WARNING,
      title,
      message,
      timestamp: new Date(),
      data,
    });
  }

  async error(title: string, message: string, data?: any): Promise<void> {
    await this.sendAlert({
      level: AlertLevel.ERROR,
      title,
      message,
      timestamp: new Date(),
      data,
    });
  }

  async critical(title: string, message: string, data?: any): Promise<void> {
    await this.sendAlert({
      level: AlertLevel.CRITICAL,
      title,
      message,
      timestamp: new Date(),
      data,
    });
  }

  /**
   * Common alert scenarios
   */
  async alertProfitableArbitrage(
    tokenPair: string,
    expectedProfit: bigint,
    netProfit: bigint,
    txHash?: string
  ): Promise<void> {
    await this.info(
      'Profitable Arbitrage Executed',
      `Successfully executed arbitrage on ${tokenPair}`,
      {
        'Token Pair': tokenPair,
        'Expected Profit': ethers.formatEther(expectedProfit) + ' MATIC',
        'Net Profit': ethers.formatEther(netProfit) + ' MATIC',
        'Transaction': txHash || 'Pending',
      }
    );
  }

  async alertLowGasBalance(walletName: string, address: string, balance: bigint): Promise<void> {
    await this.warning(
      'Low Gas Balance',
      `${walletName} balance is critically low`,
      {
        Wallet: walletName,
        Address: address,
        Balance: ethers.formatEther(balance) + ' MATIC',
      }
    );
  }

  async alertGasRefill(
    fromAddress: string,
    toAddress: string,
    amount: bigint,
    txHash: string
  ): Promise<void> {
    await this.info(
      'Gas Refill Executed',
      'Automatic gas refill completed successfully',
      {
        'From (Wallet B)': fromAddress,
        'To (Wallet A)': toAddress,
        Amount: ethers.formatEther(amount) + ' MATIC',
        Transaction: txHash,
      }
    );
  }

  async alertProfitWithdrawal(
    toAddress: string,
    amount: bigint,
    txHash: string
  ): Promise<void> {
    await this.info(
      'Profit Withdrawal',
      'Profits withdrawn to treasury',
      {
        'Treasury Address': toAddress,
        Amount: ethers.formatEther(amount) + ' MATIC',
        Transaction: txHash,
      }
    );
  }

  async alertSystemError(errorType: string, errorMessage: string, stack?: string): Promise<void> {
    await this.error(
      `System Error: ${errorType}`,
      errorMessage,
      {
        Type: errorType,
        Error: errorMessage,
        Stack: stack ? stack.substring(0, 200) + '...' : 'N/A',
      }
    );
  }

  async alertTransactionFailed(
    reason: string,
    tokenPair: string,
    expectedProfit: bigint
  ): Promise<void> {
    await this.warning(
      'Transaction Failed',
      `Arbitrage transaction reverted: ${reason}`,
      {
        Reason: reason,
        'Token Pair': tokenPair,
        'Expected Profit': ethers.formatEther(expectedProfit) + ' MATIC',
      }
    );
  }

  async alertContractPaused(): Promise<void> {
    await this.critical(
      'Contract Paused',
      'The arbitrage contract has been paused! All operations halted.',
      {
        Action: 'Contract is in emergency pause mode',
        'Next Steps': 'Investigate and unpause when safe',
      }
    );
  }

  async alertHighGasPrice(currentGasPrice: bigint, threshold: bigint): Promise<void> {
    await this.warning(
      'High Gas Price',
      'Current gas price exceeds threshold',
      {
        'Current Gas Price': ethers.formatUnits(currentGasPrice, 'gwei') + ' gwei',
        'Threshold': ethers.formatUnits(threshold, 'gwei') + ' gwei',
        Action: 'Waiting for lower gas prices',
      }
    );
  }

  async alertWalletCompromise(walletName: string, address: string): Promise<void> {
    await this.critical(
      'SECURITY ALERT: Potential Wallet Compromise',
      `${walletName} shows suspicious activity!`,
      {
        Wallet: walletName,
        Address: address,
        Action: 'IMMEDIATE: Pause contract and investigate',
        'Emergency Contact': 'Contact security team NOW',
      }
    );
  }

  async alertStartup(): Promise<void> {
    await this.info(
      'System Started',
      'MEV-Safe Arbitrage Bot is now online and scanning for opportunities',
      {
        Status: 'Operational',
        'Scan Interval': `${configManager.getArbitrage().scanInterval}ms`,
        DEXes: configManager.getDEXes().map(d => d.name).join(', '),
      }
    );
  }

  async alertShutdown(reason?: string): Promise<void> {
    await this.warning(
      'System Shutdown',
      reason || 'Bot is shutting down gracefully',
      {
        Reason: reason || 'Manual shutdown',
        Timestamp: new Date().toISOString(),
      }
    );
  }

  /**
   * Rate limiting to prevent alert spam
   */
  private isRateLimited(alertTitle: string): boolean {
    const now = Date.now();
    const lastAlert = this.rateLimitMap.get(alertTitle);

    if (lastAlert && now - lastAlert < this.rateLimitWindow) {
      return true;
    }

    this.rateLimitMap.set(alertTitle, now);

    // Cleanup old entries
    if (this.rateLimitMap.size > 100) {
      const oldestKey = Array.from(this.rateLimitMap.entries())
        .sort((a, b) => a[1] - b[1])[0][0];
      this.rateLimitMap.delete(oldestKey);
    }

    return false;
  }

  /**
   * Get alert color for Discord embeds
   */
  private getAlertColor(level: AlertLevel): number {
    switch (level) {
      case AlertLevel.INFO:
        return 0x00ff00; // Green
      case AlertLevel.WARNING:
        return 0xffff00; // Yellow
      case AlertLevel.ERROR:
        return 0xff9900; // Orange
      case AlertLevel.CRITICAL:
        return 0xff0000; // Red
      default:
        return 0x808080; // Gray
    }
  }

  /**
   * Get emoji for alert level
   */
  private getAlertEmoji(level: AlertLevel): string {
    switch (level) {
      case AlertLevel.INFO:
        return 'ℹ️';
      case AlertLevel.WARNING:
        return '⚠️';
      case AlertLevel.ERROR:
        return '❌';
      case AlertLevel.CRITICAL:
        return '🚨';
      default:
        return '📢';
    }
  }

  /**
   * Get alert history
   */
  getHistory(): Alert[] {
    return [...this.alertHistory];
  }

  /**
   * Clear alert history
   */
  clearHistory(): void {
    this.alertHistory = [];
  }

  /**
   * Test alert system
   */
  async testAlerts(): Promise<void> {
    console.log('Testing alert system...');
    
    await this.info('Test Alert', 'This is a test INFO alert');
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    await this.warning('Test Alert', 'This is a test WARNING alert');
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    await this.error('Test Alert', 'This is a test ERROR alert');
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    console.log('Alert test complete. Check your Discord/Telegram.');
  }
}

// Singleton instance
const alertManager = new AlertManager();
export default alertManager;