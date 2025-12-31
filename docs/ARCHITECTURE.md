# System Architecture Documentation
## MEV-Safe Flash Loan Arbitrage System

---

## 1. HIGH-LEVEL ARCHITECTURE

```
┌────────────────────────────────────────────────────────────────┐
│                     OPERATIONAL LAYER                          │
│                                                                 │
│  ┌──────────────────┐              ┌──────────────────┐       │
│  │  Off-Chain       │              │  Gas Refill      │       │
│  │  Scanner         │              │  Manager         │       │
│  │  (scanner.ts)    │              │  (gasRefill.ts)  │       │
│  └────────┬─────────┘              └────────┬─────────┘       │
│           │                                  │                 │
│           │ Monitors Prices                  │ Monitors Balance│
│           │ Calculates Profit                │ Sends ETH       │
│           │ Submits TX                       │                 │
└───────────┼──────────────────────────────────┼─────────────────┘
            │                                  │
            │                                  │
┌───────────▼──────────────────────────────────▼─────────────────┐
│                     WALLET LAYER                                │
│                                                                 │
│  ┌────────────┐         ┌────────────┐        ┌─────────────┐ │
│  │ Wallet B   │────────>│ Wallet A   │        │  Wallet C   │ │
│  │ Gas Reserve│  One-Way│ Executor   │        │  Treasury   │ │
│  │            │   ETH   │            │        │  (Cold)     │ │
│  │ ~100 MATIC │         │ ~5 MATIC   │        │  Profits    │ │
│  └────────────┘         └──────┬─────┘        └──────▲──────┘ │
│                                │                      │        │
│                        Executes Trades          Auto-Withdraw  │
│                        Pays Gas                 Profits        │
└────────────────────────────────┼──────────────────────┼────────┘
                                 │                      │
                                 │                      │
┌────────────────────────────────▼──────────────────────┼────────┐
│                     BLOCKCHAIN LAYER                   │        │
│                                                        │        │
│  ┌─────────────────────────────────────────────┐     │        │
│  │  FlashLoanArbitrage Contract                │     │        │
│  │  - executeArbitrage()                        │     │        │
│  │  - executeOperation() [Aave callback]       │     │        │
│  │  - Auto-withdraw logic                       │─────┘        │
│  │  - Profit accumulation                       │              │
│  └───────────┬─────────────────────────────────┘              │
│              │                                                  │
│              │ Flash Loan Request/Repayment                    │
│              │                                                  │
│  ┌───────────▼─────────────┐                                   │
│  │  Aave V3 Pool            │                                   │
│  │  Flash Loan Provider     │                                   │
│  └───────────┬──────────────┘                                   │
│              │                                                  │
│              │ Swaps                                            │
│              │                                                  │
│  ┌───────────▼──────────────────────────────────────────┐     │
│  │  DEX Aggregation Layer                               │     │
│  │  - QuickSwap Router                                  │     │
│  │  - SushiSwap Router                                  │     │
│  │  - ApeSwap Router                                    │     │
│  │  - [More DEXes as needed]                            │     │
│  └──────────────────────────────────────────────────────┘     │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
            │                                  │
            │                                  │
┌───────────▼──────────────────────────────────▼─────────────────┐
│                     MEV PROTECTION LAYER                        │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐ │
│  │  Private Transaction Submission                          │ │
│  │  - Flashbots Protect RPC                                 │ │
│  │  - MEV-Share                                             │ │
│  │  - No public mempool exposure                            │ │
│  └──────────────────────────────────────────────────────────┘ │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 2. COMPONENT BREAKDOWN

### 2.1 Off-Chain Scanner (scanner.ts)

**Responsibilities:**
- Monitor multiple DEX prices in real-time
- Calculate potential arbitrage opportunities
- Estimate gas costs
- Calculate net profit after all fees
- Submit transactions only when profitable
- Handle transaction errors gracefully

**Key Functions:**
```typescript
findArbitrageOpportunity() → Scans DEXes for price differences
estimateGasCost() → Calculates gas cost for execution
executeArbitrage() → Submits transaction via Flashbots
scan() → Main loop that continuously checks opportunities
```

**Data Flow:**
1. Query DEX routers for prices (getAmountsOut)
2. Compare prices across all DEXes
3. Calculate optimal trade route
4. Estimate gas cost
5. Calculate net profit = (arbitrage profit - flash loan fee - gas cost)
6. If net profit > threshold → execute
7. Log results and continue scanning

**Performance Characteristics:**
- Scan interval: 5 seconds
- Rate limiting: 15 seconds between execution attempts
- Parallel price queries: Yes (Promise.all)
- Memory usage: ~100-200MB
- CPU usage: Low (mostly I/O bound)

---

### 2.2 Gas Refill Manager (gasRefillManager.ts)

**Responsibilities:**
- Monitor Wallet A (Executor) balance
- Auto-refill from Wallet B when balance drops below threshold
- Rate limiting to prevent abuse
- Transaction history tracking
- Never receive funds back from Wallet A

**Key Functions:**
```typescript
checkAndRefill() → Check balance and refill if needed
executeRefill() → Send ETH from B to A
isRateLimited() → Prevent excessive refills
getStatus() → Report system status
```

**Refill Logic:**
```
IF executorBalance < minThreshold:
  AND NOT rate_limited:
  AND gasReserveBalance > refillAmount + gas:
    THEN send refillAmount from B to A
```

**Safety Mechanisms:**
- Maximum 10 refills per hour (configurable)
- Minimum balance check before refilling
- One-way flow enforcement (B → A only)
- Transaction confirmation required

---

### 2.3 Smart Contract (FlashLoanArbitrage.sol)

**Contract Architecture:**
```
FlashLoanArbitrage
  ├─ Inherits: FlashLoanSimpleReceiverBase (Aave)
  ├─ Inherits: Ownable (OpenZeppelin)
  ├─ Inherits: ReentrancyGuard (OpenZeppelin)
  │
  ├─ State Variables:
  │   ├─ executorWallet (immutable)
  │   ├─ treasuryWallet
  │   ├─ autoWithdrawThreshold
  │   ├─ accumulatedProfit
  │   ├─ minProfitBasisPoints
  │   └─ dexRouters mapping
  │
  ├─ Main Functions:
  │   ├─ executeArbitrage() → Entry point
  │   ├─ executeOperation() → Aave callback
  │   ├─ executeSwaps() → Multi-DEX routing
  │   └─ _withdrawProfit() → Send to treasury
  │
  ├─ Admin Functions:
  │   ├─ setTreasuryWallet()
  │   ├─ setAutoWithdrawThreshold()
  │   ├─ setMinProfitBasisPoints()
  │   ├─ setDexRouter()
  │   └─ setPaused()
  │
  └─ Events:
      ├─ ArbitrageExecuted
      ├─ ArbitrageFailed
      ├─ ProfitWithdrawn
      └─ ConfigUpdated
```

**Execution Flow:**
```
1. executeArbitrage() called by Wallet A
   ↓
2. Validate parameters (paths, amounts)
   ↓
3. Request flash loan from Aave
   ↓
4. executeOperation() callback triggered
   ↓
5. executeSwaps() performs multi-DEX swaps
   ↓
6. Calculate profit: final amount - (loan + fee)
   ↓
7. IF profit >= minProfit:
     - Approve repayment to Aave
     - Accumulate profit in contract
     - IF accumulated >= threshold:
         → Auto-withdraw to Treasury
     - Return true (success)
   ELSE:
     - Revert transaction
```

**Security Features:**
- `onlyExecutor` modifier: Only Wallet A can execute
- `whenNotPaused` modifier: Emergency pause capability
- `nonReentrant` guard: Prevent reentrancy attacks
- Strict slippage protection: minAmountsOut enforced
- Deadline enforcement: block.timestamp only
- Flash loan repayment verification

---

## 3. WALLET ARCHITECTURE (THREE-WALLET SYSTEM)

### 3.1 Design Philosophy

**Principle: Separation of Concerns**
- Each wallet has exactly ONE responsibility
- No circular dependencies
- No shared private keys
- Clear fund flow direction

### 3.2 Wallet Details

**Wallet A - Executor (Hot Wallet)**
```yaml
Purpose: Execute arbitrage transactions
Balance: 5-10 MATIC (minimal)
Private Key: Encrypted, stored on server
Responsibilities:
  - Sign arbitrage transactions
  - Pay gas fees
  - Interact with smart contract
Security:
  - Rotated every 3-6 months
  - Never accumulates large balances
  - Compromised = low financial impact
```

**Wallet B - Gas Reserve (Hot Wallet)**
```yaml
Purpose: Automatic gas funding
Balance: 100+ MATIC
Private Key: Encrypted, stored on server
Responsibilities:
  - Monitor Wallet A balance
  - Send ETH when A balance low
  - NEVER receive funds back
Security:
  - No contract interactions
  - Only ETH transfers
  - Rate limited
  - Compromised = medium financial impact
```

**Wallet C - Treasury (Cold Wallet)**
```yaml
Purpose: Profit accumulation
Balance: All cumulative profits
Private Key: OFFLINE - hardware wallet/multisig
Responsibilities:
  - Receive profits ONLY
  - No outgoing transactions
  - No active role in operations
Security:
  - Never online
  - Hardware wallet (Ledger/Trezor)
  - Or multisig (Gnosis Safe)
  - Compromised = catastrophic
```

### 3.3 Fund Flow

```
Initial Setup:
  Treasury → Wallet B (100 MATIC, one-time)
  Treasury → Wallet A (5 MATIC, one-time)

Ongoing Operations:
  Wallet B ──→ Wallet A (gas refills, as needed)
  Wallet A ──→ Smart Contract (gas for transactions)
  Smart Contract ──→ Wallet C (profit withdrawals)

FORBIDDEN FLOWS:
  ✗ Wallet A ──→ Wallet B
  ✗ Wallet C ──→ Wallet A
  ✗ Wallet C ──→ Wallet B
  ✗ Smart Contract ──→ Wallet A
  ✗ Smart Contract ──→ Wallet B
```

---

## 4. MEV PROTECTION STRATEGY

### 4.1 Threat Model

**Potential Attacks:**
1. **Front-running**: Attacker sees your transaction, copies it, submits with higher gas
2. **Sandwich attacks**: Attacker trades before and after your transaction
3. **Back-running**: Attacker profits from price impact you create
4. **Uncle bandit attacks**: Attacker mines uncle blocks to steal MEV

### 4.2 Defense Mechanisms

**Primary Defense: Private Transaction Submission**
```
Standard Path (VULNERABLE):
  Scanner → Public Mempool → Block Builder → Blockchain
            ↑ VISIBLE TO ALL BOTS

Protected Path (MEV-SAFE):
  Scanner → Flashbots RPC → Private Relay → Block Builder → Blockchain
            ↑ NOT VISIBLE IN MEMPOOL
```

**Implementation:**
```typescript
// Using Flashbots
const flashbotsProvider = await FlashbotsBundleProvider.create(
  provider,
  wallet,
  FLASHBOTS_RELAY_POLYGON
);

const signedTx = await wallet.signTransaction(tx);
const bundleResponse = await flashbotsProvider.sendPrivateTransaction(signedTx);
```

**Secondary Defenses:**

1. **Atomic Execution**
   - All logic in single transaction
   - No intermediate state visible on-chain
   - Reverts completely on any failure

2. **Slippage Protection**
   - Strict minAmountsOut for each swap
   - No flexible slippage parameters
   - Calculated off-chain with buffer

3. **Deadline Enforcement**
   - Always use `block.timestamp` as deadline
   - No future block extensions
   - Prevents delayed execution manipulation

4. **Unpredictable Behavior**
   - Randomize DEX selection order
   - Vary token pair selection
   - Randomize flash loan amounts
   - Non-constant scan intervals

5. **Low Signal**
   - No public announcements
   - No predictable patterns
   - No static configuration
   - Minimal on-chain footprint

### 4.3 Flashbots Integration

**Configuration:**
```typescript
const FLASHBOTS_RELAY_POLYGON = 'https://polygon.flashbots.net';

// Initialize provider
const flashbotsProvider = await FlashbotsBundleProvider.create(
  baseProvider,
  executorWallet,
  FLASHBOTS_RELAY_POLYGON
);

// Submit private transaction
const response = await flashbotsProvider.sendPrivateTransaction(
  signedTransaction,
  {
    maxBlockNumber: currentBlock + 1, // Execute in next block
    minTimestamp: 0,
    maxTimestamp: 0
  }
);
```

**Fallback Strategy:**
```typescript
if (flashbotsProvider) {
  // Try Flashbots first
  try {
    await flashbotsProvider.sendPrivateTransaction(tx);
  } catch {
    console.warn('Flashbots failed, skipping transaction');
    // DO NOT fall back to public mempool
    // Better to miss opportunity than be front-run
  }
} else {
  // If Flashbots unavailable, log warning
  console.error('Flashbots unavailable - system operating in unsafe mode');
}
```

---

## 5. PROFIT MANAGEMENT

### 5.1 Accumulation Strategy

**Why accumulate in contract?**
- Reduce transaction overhead (1 withdrawal vs many)
- Gas cost optimization
- Simplifies accounting
- Reduces on-chain footprint

**Accumulation Logic:**
```solidity
uint256 public accumulatedProfit;
uint256 public autoWithdrawThreshold;

// After successful arbitrage:
uint256 profit = finalAmount - (loanAmount + premium);
accumulatedProfit += profit;

// Auto-withdraw check:
if (accumulatedProfit >= autoWithdrawThreshold) {
  _withdrawProfit();
}
```

### 5.2 Withdrawal Mechanism

**Automatic Withdrawal:**
```solidity
function _withdrawProfit() internal {
  uint256 amount = accumulatedProfit;
  accumulatedProfit = 0;
  
  payable(treasuryWallet).transfer(amount);
  emit ProfitWithdrawn(treasuryWallet, amount, block.timestamp);
}
```

**Manual Withdrawal (Emergency):**
```solidity
function withdrawProfit() external onlyOwner {
  _withdrawProfit();
}
```

### 5.3 Accounting

**Profit Calculation:**
```
Net Profit = Final Amount - Total Costs

Where:
  Total Costs = Flash Loan Amount
              + Flash Loan Fee (0.09% for Aave)
              + Gas Cost (paid separately by Wallet A)
              
Example:
  Flash Loan: 1000 USDC
  Fee: 0.9 USDC (0.09%)
  Final Amount: 1005 USDC
  Net Profit: 1005 - 1000.9 = 4.1 USDC
```

**Gas Cost Handling:**
- Gas paid by Wallet A (not deducted from profit)
- Off-chain scanner estimates gas before execution
- Only execute if: profit > gas cost + minimum threshold

---

## 6. DATA FLOW DIAGRAMS

### 6.1 Successful Arbitrage Flow

```
┌────────────┐
│  Scanner   │
│  detects   │
│opportunity │
└──────┬─────┘
       │
       ↓
┌──────────────────┐
│ Calculate profit │
│  Estimate gas    │
└──────┬───────────┘
       │
       ↓  Profitable?
    ┌──┴──┐
  Yes│    │No → Continue scanning
    └──┬──┘
       │
       ↓
┌─────────────────┐
│ Build TX params │
│ Sign with       │
│ Wallet A        │
└──────┬──────────┘
       │
       ↓
┌────────────────────┐
│Submit via Flashbots│
│(private relay)     │
└──────┬─────────────┘
       │
       ↓
┌────────────────────┐
│Smart Contract:     │
│executeArbitrage()  │
└──────┬─────────────┘
       │
       ↓
┌────────────────────┐
│Request Flash Loan  │
│from Aave           │
└──────┬─────────────┘
       │
       ↓
┌────────────────────┐
│Receive loan tokens │
│executeOperation()  │
└──────┬─────────────┘
       │
       ↓
┌────────────────────┐
│Execute swaps:      │
│Token → DEX1 → Token│
│Token → DEX2 → Token│
└──────┬─────────────┘
       │
       ↓
┌────────────────────┐
│Calculate profit    │
│Check >= threshold  │
└──────┬─────────────┘
       │
       ↓  Profitable?
    ┌──┴──┐
  Yes│    │No → REVERT
    └──┬──┘
       │
       ↓
┌────────────────────┐
│Repay flash loan    │
│Accumulate profit   │
└──────┬─────────────┘
       │
       ↓
┌────────────────────┐
│Check auto-withdraw │
│threshold           │
└──────┬─────────────┘
       │
       ↓  >= Threshold?
    ┌──┴──┐
  Yes│    │No → Keep in contract
    └──┬──┘
       │
       ↓
┌────────────────────┐
│Transfer profit to  │
│Wallet C (Treasury) │
└──────┬─────────────┘
       │
       ↓
┌────────────────────┐
│ Emit success event │
│ Continue scanning  │
└────────────────────┘
```

### 6.2 Gas Refill Flow

```
┌───────────────────┐
│ Gas Refill Manager│
│ wakes up (60s)    │
└────────┬──────────┘
         │
         ↓
┌────────────────────┐
│Query Wallet A      │
│balance             │
└────────┬───────────┘
         │
         ↓  < Threshold?
      ┌──┴──┐
    No│     │Yes
      └──┬──┘
         │Yes
         ↓
┌────────────────────┐
│Check rate limit    │
└────────┬───────────┘
         │
         ↓  Not limited?
      ┌──┴──┐
    No│     │Yes
      └──┬──┘
         │Yes
         ↓
┌────────────────────┐
│Check Wallet B      │
│has enough balance  │
└────────┬───────────┘
         │
         ↓  Sufficient?
      ┌──┴──┐
    No│     │Yes
      └──┬──┘
         │Yes
         ↓
┌────────────────────┐
│Send ETH from B → A │
│(simple transfer)   │
└────────┬───────────┘
         │
         ↓
┌────────────────────┐
│Wait for TX confirm │
└────────┬───────────┘
         │
         ↓
┌────────────────────┐
│Update refill       │
│history             │
│Log event           │
└────────┬───────────┘
         │
         ↓
┌────────────────────┐
│Sleep 60s           │
│Repeat              │
└────────────────────┘
```

---

## 7. SCALABILITY & OPTIMIZATION

### 7.1 Performance Bottlenecks

**Current Limitations:**
1. **RPC latency**: Network calls to fetch prices (~100-500ms)
2. **Sequential scanning**: Checks pairs one at a time
3. **Single executor**: Only one wallet executing
4. **Gas estimation**: Additional RPC call overhead

**Optimization Strategies:**

1. **Parallel Price Fetching:**
```typescript
const pricePromises = DEXES.map(dex => 
  getQuote(dex, amount, path)
);
const prices = await Promise.all(pricePromises);
```

2. **Local State Caching:**
```typescript
// Cache DEX pair reserves (update every block)
const cache = new Map<string, { reserve0, reserve1, blockNumber }>();
```

3. **WebSocket subscriptions:**
```typescript
// Instead of polling, subscribe to new blocks
provider.on('block', async (blockNumber) => {
  await scan();
});
```

4. **Multi-threaded scanning:**
```typescript
// Use worker threads for parallel pair analysis
const { Worker } = require('worker_threads');
const workers = [...Array(4)].map(() => new Worker('./scanner-worker.js'));
```

### 7.2 Scaling to Multiple Executors

**For higher throughput:**

```
┌─────────────────────────────────────────┐
│     Centralized Coordinator             │
│  - Distributes opportunities            │
│  - Prevents duplicate execution         │
│  - Load balancing                       │
└──────┬─────────┬─────────┬──────────────┘
       │         │         │
       ↓         ↓         ↓
   ┌────────┐ ┌────────┐ ┌────────┐
   │Executor│ │Executor│ │Executor│
   │   1    │ │   2    │ │   3    │
   └────────┘ └────────┘ └────────┘
```

**Coordination mechanism:**
- Redis/database for state sharing
- Exclusive locks on opportunities
- Round-robin or priority-based distribution

---

## 8. FAILURE MODES & RECOVERY

### 8.1 Failure Scenarios

| Failure | Impact | Recovery |
|---------|--------|----------|
| Scanner crashes | No new arbitrage | Auto-restart (PM2) |
| Gas refill crashes | Wallet A runs out | Manual refill + restart |
| RPC unavailable | Can't fetch prices | Fallback RPC |
| Flashbots down | Unsafe execution | Skip trades (don't use mempool) |
| Contract paused | No execution | Investigate + unpause |
| Wallet A compromised | Stolen gas funds | Pause, rotate wallet |
| Wallet B compromised | Stolen gas reserve | Pause, rotate wallet |
| Wallet C compromised | CRITICAL: Stolen profits | Emergency withdraw, new cold wallet |
| Aave liquidity low | Flash loan fails | Skip, try later |
| DEX liquidity low | Slippage high | Transaction reverts (safe) |

### 8.2 Health Monitoring

**Key Metrics to Track:**
- Wallet A balance trend
- Wallet B refill frequency
- Successful vs failed transaction ratio
- Average profit per trade
- Gas cost trend
- System uptime percentage

**Alert Triggers:**
- Wallet A balance < 1 MATIC
- Wallet B balance < 10 MATIC
- 10+ consecutive failed transactions
- No profitable trades in 24 hours
- System down for > 5 minutes
- Abnormal gas costs

---

## 9. FUTURE ENHANCEMENTS

### 9.1 Short-term Improvements
- [ ] Add more DEXes (Curve, Balancer)
- [ ] Support Uniswap V3 concentrated liquidity
- [ ] Implement multi-hop routes (A→B→C→A)
- [ ] Add ERC20 token arbitrage (not just MATIC pairs)
- [ ] Historical performance dashboard

### 9.2 Medium-term Enhancements
- [ ] Machine learning for gas price prediction
- [ ] Dynamic threshold adjustment based on market conditions
- [ ] Cross-chain arbitrage (Polygon ↔ Ethereum via bridges)
- [ ] Integration with additional flash loan providers (dYdX, DODO)
- [ ] Advanced MEV strategies (JIT liquidity, liquidations)

### 9.3 Long-term Vision
- [ ] Fully autonomous AI-driven parameter tuning
- [ ] Decentralized executor network (DAO-governed)
- [ ] Support for all EVM chains
- [ ] Integration with order flow auctions
- [ ] White-label solution for other teams

---

This architecture is designed to be production-grade, secure, and extensible. Each component can be upgraded independently while maintaining system integrity.