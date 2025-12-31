// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@aave/core-v3/contracts/flashloan/base/FlashLoanSimpleReceiverBase.sol";
import "@aave/core-v3/contracts/interfaces/IPoolAddressesProvider.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";

interface IUniswapV2Router {
    function swapExactTokensForTokens(
        uint amountIn,
        uint amountOutMin,
        address[] calldata path,
        address to,
        uint deadline
    ) external returns (uint[] memory amounts);
    
    function getAmountsOut(uint amountIn, address[] calldata path) 
        external view returns (uint[] memory amounts);
}

/**
 * @title FlashLoanArbitrage
 * @notice MEV-safe flash loan arbitrage executor for Polygon
 * @dev Three-wallet architecture: Executor (A), Gas Reserve (B), Treasury (C)
 */
contract FlashLoanArbitrage is FlashLoanSimpleReceiverBase, Ownable, ReentrancyGuard {
    
    // ============ State Variables ============
    
    address public immutable executorWallet; // Wallet A - only address that can execute
    address public treasuryWallet; // Wallet C - receives profits
    uint256 public autoWithdrawThreshold; // Minimum profit before auto-withdraw
    uint256 public accumulatedProfit; // Tracks profit in contract
    uint256 public minProfitBasisPoints; // Minimum profit in basis points (100 = 1%)
    
    // DEX Routers on Polygon
    mapping(uint8 => address) public dexRouters;
    
    // Emergency controls
    bool public paused;
    
    // ============ Events ============
    
    event ArbitrageExecuted(
        address indexed token,
        uint256 amount,
        uint256 profit,
        uint256 timestamp
    );
    
    event ArbitrageFailed(
        address indexed token,
        uint256 amount,
        string reason,
        uint256 timestamp
    );
    
    event ProfitWithdrawn(
        address indexed treasury,
        uint256 amount,
        uint256 timestamp
    );
    
    event ConfigUpdated(
        address indexed treasury,
        uint256 withdrawThreshold,
        uint256 minProfit
    );
    
    // ============ Modifiers ============
    
    modifier onlyExecutor() {
        require(msg.sender == executorWallet, "Only executor wallet");
        _;
    }
    
    modifier whenNotPaused() {
        require(!paused, "Contract paused");
        _;
    }
    
    // ============ Constructor ============
    
    constructor(
        address _addressProvider,
        address _executorWallet,
        address _treasuryWallet,
        uint256 _autoWithdrawThreshold,
        uint256 _minProfitBasisPoints
    ) 
        FlashLoanSimpleReceiverBase(IPoolAddressesProvider(_addressProvider))
        Ownable(msg.sender)
    {
        require(_executorWallet != address(0), "Invalid executor");
        require(_treasuryWallet != address(0), "Invalid treasury");
        require(_autoWithdrawThreshold > 0, "Invalid threshold");
        
        executorWallet = _executorWallet;
        treasuryWallet = _treasuryWallet;
        autoWithdrawThreshold = _autoWithdrawThreshold;
        minProfitBasisPoints = _minProfitBasisPoints;
        
        // Initialize Polygon DEX routers
        dexRouters[0] = 0xa5E0829CaCEd8fFDD4De3c43696c57F7D7A678ff; // QuickSwap
        dexRouters[1] = 0x1b02dA8Cb0d097eB8D57A175b88c7D8b47997506; // SushiSwap
        dexRouters[2] = 0x10ED43C718714eb63d5aA57B78B54704E256024E; // Uniswap V2-like
    }
    
    // ============ Main Execution ============
    
    /**
     * @notice Execute flash loan arbitrage
     * @param token Token to arbitrage
     * @param amount Flash loan amount
     * @param dexPath Array of DEX indices to route through
     * @param tokenPath Token swap path
     * @param minAmountsOut Minimum amounts out for each swap (slippage protection)
     */
    function executeArbitrage(
        address token,
        uint256 amount,
        uint8[] calldata dexPath,
        address[][] calldata tokenPath,
        uint256[] calldata minAmountsOut
    ) 
        external 
        onlyExecutor 
        whenNotPaused 
        nonReentrant 
    {
        require(dexPath.length >= 2, "Need at least 2 DEXes");
        require(dexPath.length == tokenPath.length, "Path mismatch");
        require(tokenPath.length == minAmountsOut.length, "MinOut mismatch");
        
        // Validate paths
        for (uint i = 0; i < tokenPath.length; i++) {
            require(tokenPath[i].length >= 2, "Invalid token path");
            require(tokenPath[i][0] == token, "Path must start with flash loan token");
        }
        require(tokenPath[tokenPath.length - 1][tokenPath[tokenPath.length - 1].length - 1] == token, 
                "Path must end with flash loan token");
        
        // Encode parameters for flash loan callback
        bytes memory params = abi.encode(dexPath, tokenPath, minAmountsOut);
        
        // Request flash loan from Aave V3
        POOL.flashLoanSimple(
            address(this),
            token,
            amount,
            params,
            0 // referral code
        );
    }
    
    /**
     * @notice Aave flash loan callback
     * @dev This function is called by Aave after receiving the flash loan
     */
    function executeOperation(
        address asset,
        uint256 amount,
        uint256 premium,
        address initiator,
        bytes calldata params
    )
        external
        override
        returns (bool)
    {
        require(msg.sender == address(POOL), "Caller must be Pool");
        require(initiator == address(this), "Initiator must be this contract");
        
        // Decode parameters
        (uint8[] memory dexPath, address[][] memory tokenPath, uint256[] memory minAmountsOut) = 
            abi.decode(params, (uint8[], address[][], uint256[]));
        
        uint256 balanceBefore = IERC20(asset).balanceOf(address(this));
        uint256 currentAmount = amount;
        
        try this.executeSwaps(asset, currentAmount, dexPath, tokenPath, minAmountsOut) 
            returns (uint256 finalAmount) 
        {
            uint256 balanceAfter = IERC20(asset).balanceOf(address(this));
            uint256 totalOwed = amount + premium;
            
            // Verify we have enough to repay
            require(balanceAfter >= totalOwed, "Insufficient funds to repay");
            
            uint256 profit = balanceAfter - totalOwed;
            uint256 minProfit = (amount * minProfitBasisPoints) / 10000;
            
            if (profit >= minProfit) {
                accumulatedProfit += profit;
                
                emit ArbitrageExecuted(asset, amount, profit, block.timestamp);
                
                // Auto-withdraw if threshold reached
                if (accumulatedProfit >= autoWithdrawThreshold) {
                    _withdrawProfit();
                }
                
                // Approve repayment
                IERC20(asset).approve(address(POOL), totalOwed);
                return true;
            } else {
                emit ArbitrageFailed(asset, amount, "Profit below minimum", block.timestamp);
                revert("Profit below minimum threshold");
            }
        } catch Error(string memory reason) {
            emit ArbitrageFailed(asset, amount, reason, block.timestamp);
            revert(reason);
        } catch {
            emit ArbitrageFailed(asset, amount, "Swap execution failed", block.timestamp);
            revert("Swap execution failed");
        }
    }
    
    /**
     * @notice Execute multi-DEX swaps
     * @dev External function to allow try-catch in executeOperation
     */
    function executeSwaps(
        address startToken,
        uint256 startAmount,
        uint8[] memory dexPath,
        address[][] memory tokenPath,
        uint256[] memory minAmountsOut
    ) 
        external 
        returns (uint256) 
    {
        require(msg.sender == address(this), "Internal only");
        
        uint256 currentAmount = startAmount;
        
        for (uint i = 0; i < dexPath.length; i++) {
            address router = dexRouters[dexPath[i]];
            require(router != address(0), "Invalid DEX");
            
            address tokenIn = tokenPath[i][0];
            IERC20(tokenIn).approve(router, currentAmount);
            
            uint[] memory amounts = IUniswapV2Router(router).swapExactTokensForTokens(
                currentAmount,
                minAmountsOut[i],
                tokenPath[i],
                address(this),
                block.timestamp // No deadline extension - execute now or revert
            );
            
            currentAmount = amounts[amounts.length - 1];
        }
        
        return currentAmount;
    }
    
    // ============ Profit Management ============
    
    /**
     * @notice Internal profit withdrawal to treasury
     */
    function _withdrawProfit() internal {
        uint256 amount = accumulatedProfit;
        require(amount > 0, "No profit to withdraw");
        
        accumulatedProfit = 0;
        
        // Transfer profit to treasury wallet (Wallet C)
        payable(treasuryWallet).transfer(amount);
        
        emit ProfitWithdrawn(treasuryWallet, amount, block.timestamp);
    }
    
    /**
     * @notice Manual profit withdrawal (owner only, emergency use)
     */
    function withdrawProfit() external onlyOwner {
        _withdrawProfit();
    }
    
    /**
     * @notice Withdraw specific token (emergency recovery)
     */
    function withdrawToken(address token, uint256 amount) external onlyOwner {
        require(token != address(0), "Invalid token");
        IERC20(token).transfer(treasuryWallet, amount);
    }
    
    // ============ Configuration ============
    
    /**
     * @notice Update treasury wallet
     */
    function setTreasuryWallet(address _treasury) external onlyOwner {
        require(_treasury != address(0), "Invalid treasury");
        treasuryWallet = _treasury;
        emit ConfigUpdated(_treasury, autoWithdrawThreshold, minProfitBasisPoints);
    }
    
    /**
     * @notice Update auto-withdraw threshold
     */
    function setAutoWithdrawThreshold(uint256 _threshold) external onlyOwner {
        require(_threshold > 0, "Invalid threshold");
        autoWithdrawThreshold = _threshold;
        emit ConfigUpdated(treasuryWallet, _threshold, minProfitBasisPoints);
    }
    
    /**
     * @notice Update minimum profit requirement
     */
    function setMinProfitBasisPoints(uint256 _basisPoints) external onlyOwner {
        require(_basisPoints > 0 && _basisPoints <= 10000, "Invalid basis points");
        minProfitBasisPoints = _basisPoints;
        emit ConfigUpdated(treasuryWallet, autoWithdrawThreshold, _basisPoints);
    }
    
    /**
     * @notice Add or update DEX router
     */
    function setDexRouter(uint8 index, address router) external onlyOwner {
        require(router != address(0), "Invalid router");
        dexRouters[index] = router;
    }
    
    /**
     * @notice Emergency pause
     */
    function setPaused(bool _paused) external onlyOwner {
        paused = _paused;
    }
    
    // ============ View Functions ============
    
    function getAccumulatedProfit() external view returns (uint256) {
        return accumulatedProfit;
    }
    
    function getConfig() external view returns (
        address executor,
        address treasury,
        uint256 threshold,
        uint256 minProfit,
        bool isPaused
    ) {
        return (executorWallet, treasuryWallet, autoWithdrawThreshold, minProfitBasisPoints, paused);
    }
    
    // ============ Receive ETH ============
    
    receive() external payable {}
}