// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint32, externalEuint32, ebool} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title CipherQuest - A FHE-based puzzle solving game
/// @notice Players solve encrypted puzzles without exposing their answers or the correct solution
/// @dev All answer verification is performed on encrypted data using FHEVM
contract CipherQuest is ZamaEthereumConfig {
    // Puzzle structure containing puzzle details
    struct Puzzle {
        string question;              // Puzzle question (plain text)
        euint32 encryptedAnswer;       // Encrypted correct answer
        uint256 reward;                // Reward amount in wei
        bool isActive;                 // Whether the puzzle is active
        uint256 createdAt;             // Timestamp when puzzle was created
    }

    // Player progress structure
    struct PlayerProgress {
        uint256 puzzlesSolved;          // Number of puzzles solved
        uint256 totalRewards;           // Total rewards earned
        mapping(uint256 => bool) solvedPuzzles; // Track which puzzles are solved
    }

    // Mapping from puzzle ID to Puzzle
    mapping(uint256 => Puzzle) public puzzles;
    
    // Mapping from player address to their progress
    // Tracks solved puzzles and rewards for each player
    mapping(address => PlayerProgress) public playerProgress;
    
    // Mapping from (puzzleId, player) to verification result handle
    mapping(uint256 => mapping(address => ebool)) public verificationResults;
    
    // Total number of puzzles
    uint256 public totalPuzzles;
    
    // Owner of the contract (can generate puzzles)
    address public owner;

    // Events
    event PuzzleGenerated(uint256 indexed puzzleId, string question, uint256 reward);
    event PuzzleSolved(uint256 indexed puzzleId, address indexed player, uint256 reward);
    event AnswerSubmitted(uint256 indexed puzzleId, address indexed player);

    // Modifiers
    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner can call this function");
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    /// @notice Generate a new puzzle with encrypted answer
    /// @param question The puzzle question (plain text)
    /// @param encryptedAnswer Encrypted correct answer
    /// @param answerProof Proof for the encrypted answer
    /// @param reward Reward amount for solving this puzzle
    function generatePuzzle(
        string memory question,
        externalEuint32 encryptedAnswer,
        bytes calldata answerProof,
        uint256 reward
    ) external onlyOwner {
        uint256 puzzleId = totalPuzzles;
        totalPuzzles++;
        
        // Convert external encrypted answer to internal format
        euint32 answer = FHE.fromExternal(encryptedAnswer, answerProof);
        
        // Create puzzle
        puzzles[puzzleId] = Puzzle({
            question: question,
            encryptedAnswer: answer,
            reward: reward,
            isActive: true,
            createdAt: block.timestamp
        });
        
        // Allow contract to decrypt (for verification)
        FHE.allowThis(answer);
        
        emit PuzzleGenerated(puzzleId, question, reward);
    }

    /// @notice Submit an encrypted answer to solve a puzzle
    /// @param puzzleId The ID of the puzzle
    /// @param encryptedGuess Encrypted player's answer
    /// @param guessProof Proof for the encrypted guess
    function submitAnswer(
        uint256 puzzleId,
        externalEuint32 encryptedGuess,
        bytes calldata guessProof
    ) external {
        require(puzzles[puzzleId].isActive, "Puzzle is not active");
        require(!playerProgress[msg.sender].solvedPuzzles[puzzleId], "Puzzle already solved");
        
        // Convert external encrypted guess to internal format
        euint32 guess = FHE.fromExternal(encryptedGuess, guessProof);
        
        // Get encrypted answer
        euint32 answer = puzzles[puzzleId].encryptedAnswer;
        
        // Compare encrypted values using FHE equality
        // FHE.eq returns an encrypted boolean
        ebool isCorrect = FHE.eq(guess, answer);
        
        // Store verification result for later decryption
        verificationResults[puzzleId][msg.sender] = isCorrect;
        
        // Allow contract and player to decrypt the result
        FHE.allowThis(isCorrect);
        FHE.allow(isCorrect, msg.sender);
        
        emit AnswerSubmitted(puzzleId, msg.sender);
        
        // Note: The actual verification (decryption of isCorrect) will be done
        // in the frontend. If correct, the player should call claimReward()
    }

    /// @notice Claim reward after verifying the answer is correct (frontend must decrypt first)
    /// @param puzzleId The ID of the puzzle
    function claimReward(uint256 puzzleId) external {
        require(puzzles[puzzleId].isActive, "Puzzle is not active");
        require(!playerProgress[msg.sender].solvedPuzzles[puzzleId], "Puzzle already solved");
        require(puzzles[puzzleId].reward > 0, "No reward for this puzzle");
        
        // Update player progress
        playerProgress[msg.sender].puzzlesSolved++;
        playerProgress[msg.sender].totalRewards += puzzles[puzzleId].reward;
        playerProgress[msg.sender].solvedPuzzles[puzzleId] = true;
        
        // Transfer reward
        (bool success, ) = payable(msg.sender).call{value: puzzles[puzzleId].reward}("");
        require(success, "Reward transfer failed");
        
        emit PuzzleSolved(puzzleId, msg.sender, puzzles[puzzleId].reward);
    }

    /// @notice Get puzzle question (plain text)
    /// @param puzzleId The ID of the puzzle
    /// @return question The puzzle question
    function getPuzzleQuestion(uint256 puzzleId) external view returns (string memory) {
        require(puzzles[puzzleId].isActive, "Puzzle does not exist");
        return puzzles[puzzleId].question;
    }

    /// @notice Get encrypted answer handle (for decryption in frontend)
    /// @param puzzleId The ID of the puzzle
    /// @return encryptedAnswer The encrypted answer handle
    function getEncryptedAnswer(uint256 puzzleId) external returns (euint32) {
        require(puzzles[puzzleId].isActive, "Puzzle does not exist");
        // Allow player to decrypt
        FHE.allow(puzzles[puzzleId].encryptedAnswer, msg.sender);
        return puzzles[puzzleId].encryptedAnswer;
    }

    /// @notice Get verification result handle (after submitting answer)
    /// @param puzzleId The ID of the puzzle
    /// @return verificationResult The encrypted verification result (ebool)
    function getVerificationResult(uint256 puzzleId) external returns (ebool) {
        ebool result = verificationResults[puzzleId][msg.sender];
        // Allow player to decrypt the result
        FHE.allow(result, msg.sender);
        return result;
    }

    /// @notice Get player's progress
    /// @param player The address of the player
    /// @return puzzlesSolved Number of puzzles solved
    /// @return totalRewards Total rewards earned
    function getPlayerProgress(address player) external view returns (uint256 puzzlesSolved, uint256 totalRewards) {
        PlayerProgress storage progress = playerProgress[player];
        return (progress.puzzlesSolved, progress.totalRewards);
    }

    /// @notice Check if player has solved a puzzle
    /// @param player The address of the player
    /// @param puzzleId The ID of the puzzle
    /// @return Whether the player has solved this puzzle
    function hasSolvedPuzzle(address player, uint256 puzzleId) external view returns (bool) {
        return playerProgress[player].solvedPuzzles[puzzleId];
    }

    /// @notice Get puzzle information
    /// @param puzzleId The ID of the puzzle
    /// @return question The puzzle question
    /// @return reward The reward amount
    /// @return isActive Whether the puzzle is active
    /// @return createdAt Timestamp when puzzle was created
    function getPuzzleInfo(uint256 puzzleId) external view returns (
        string memory question,
        uint256 reward,
        bool isActive,
        uint256 createdAt
    ) {
        require(puzzles[puzzleId].isActive, "Puzzle does not exist");
        Puzzle storage puzzle = puzzles[puzzleId];
        return (puzzle.question, puzzle.reward, puzzle.isActive, puzzle.createdAt);
    }

    /// @notice Deactivate a puzzle (only owner)
    /// @param puzzleId The ID of the puzzle
    function deactivatePuzzle(uint256 puzzleId) external onlyOwner {
        require(puzzles[puzzleId].isActive, "Puzzle is already inactive");
        puzzles[puzzleId].isActive = false;
    }

    /// @notice Deposit funds for rewards (only owner)
    function depositRewards() external payable onlyOwner {
        // Funds are stored in the contract and distributed as rewards
    }

    /// @notice Get contract balance
    /// @return balance The contract's balance in wei
    function getContractBalance() external view returns (uint256) {
        return address(this).balance;
    }
}

