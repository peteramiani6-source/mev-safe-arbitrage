import { ethers } from 'ethers';
import dotenv from 'dotenv';
import readline from 'readline';

dotenv.config();

const ARBITRAGE_ABI = [
  'function setPaused(bool _paused) external',
  'function getConfig() external view returns (address, address, uint256, uint256, bool)',
  'function owner() external view returns (address)'
];

async function emergencyPause() {
  console.log('\n🚨 EMERGENCY PAUSE UTILITY 🚨\n');
  console.log('This will immediately pause the arbitrage contract.');
  console.log('No new arbitrage transactions will be accepted.\n');

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  const confirm = await new Promise<string>(resolve => {
    rl.question('Are you sure you want to PAUSE the contract? (yes/no): ', resolve);
  });

  if (confirm.toLowerCase() !== 'yes') {
    console.log('\n❌ Operation cancelled.\n');
    rl.close();
    return;
  }

  try {
    console.log('\n📡 Connecting to network...');
    const provider = new ethers.JsonRpcProvider(process.env.POLYGON_RPC_URL!);
    
    // Use executor wallet as owner (should be same in deployment)
    const ownerWallet = new ethers.Wallet(
      process.env.EXECUTOR_WALLET_PRIVATE_KEY!,
      provider
    );

    const contract = new ethers.Contract(
      process.env.ARBITRAGE_CONTRACT_ADDRESS!,
      ARBITRAGE_ABI,
      ownerWallet
    );

    console.log(`Contract: ${contract.target}`);
    console.log(`Owner/Sender: ${ownerWallet.address}\n`);

    // Check current status
    console.log('🔍 Checking current status...');
    const config = await contract.getConfig();
    const contractOwner = await contract.owner();
    
    console.log(`Contract Owner: ${contractOwner}`);
    console.log(`Current Status: ${config[4] ? '⏸️  PAUSED' : '▶️  ACTIVE'}\n`);

    if (config[4]) {
      console.log('⚠️  Contract is already paused.');
      const unpause = await new Promise<string>(resolve => {
        rl.question('Would you like to UNPAUSE it instead? (yes/no): ', resolve);
      });

      if (unpause.toLowerCase() !== 'yes') {
        console.log('\n❌ Operation cancelled.\n');
        rl.close();
        return;
      }

      console.log('\n⏯️  Unpausing contract...');
      const tx = await contract.setPaused(false);
      console.log(`📤 Transaction sent: ${tx.hash}`);
      
      console.log('⏳ Waiting for confirmation...');
      const receipt = await tx.wait();
      
      if (receipt.status === 1) {
        console.log('✅ Contract UNPAUSED successfully!');
        console.log(`   Block: ${receipt.blockNumber}`);
        console.log(`   Gas used: ${receipt.gasUsed.toString()}\n`);
      } else {
        console.log('❌ Transaction failed.\n');
      }
    } else {
      console.log('⏸️  Pausing contract...');
      const tx = await contract.setPaused(true);
      console.log(`📤 Transaction sent: ${tx.hash}`);
      
      console.log('⏳ Waiting for confirmation...');
      const receipt = await tx.wait();
      
      if (receipt.status === 1) {
        console.log('✅ Contract PAUSED successfully!');
        console.log(`   Block: ${receipt.blockNumber}`);
        console.log(`   Gas used: ${receipt.gasUsed.toString()}\n`);
        console.log('🛑 All arbitrage operations are now halted.');
        console.log('💡 To resume: Run this script again to unpause.\n');
      } else {
        console.log('❌ Transaction failed.\n');
      }
    }

  } catch (error: any) {
    console.error('\n❌ Emergency pause failed:', error.message);
    if (error.reason) {
      console.error(`   Reason: ${error.reason}`);
    }
    console.error('');
  } finally {
    rl.close();
  }
}

// Run if called directly
if (require.main === module) {
  emergencyPause()
    .then(() => process.exit(0))
    .catch(error => {
      console.error(error);
      process.exit(1);
    });
}

export default emergencyPause;