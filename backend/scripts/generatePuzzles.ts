import { HardhatRuntimeEnvironment } from "hardhat/types";
import { ethers } from "ethers";
import { createInstance, SepoliaConfig } from "@zama-fhe/relayer-sdk/node";

interface PuzzleData {
  question: string;
  answer: number;
  reward: string; // in wei
}

const PUZZLES: PuzzleData[] = [
  {
    question: "What is 2 + 2?",
    answer: 4,
    reward: ethers.parseEther("0.001").toString(),
  },
  {
    question: "What is the square root of 64?",
    answer: 8,
    reward: ethers.parseEther("0.002").toString(),
  },
  {
    question: "What is 5 * 6?",
    answer: 30,
    reward: ethers.parseEther("0.0015").toString(),
  },
  {
    question: "What is 100 divided by 10?",
    answer: 10,
    reward: ethers.parseEther("0.001").toString(),
  },
  {
    question: "What is 15 + 25?",
    answer: 40,
    reward: ethers.parseEther("0.001").toString(),
  },
];

async function generatePuzzles(hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();

  console.log(`Using deployer: ${deployer}`);

  // Get the deployed contract address
  const deployments = await hre.deployments.all();
  const cipherQuestDeployment = deployments.CipherQuest;
  
  if (!cipherQuestDeployment) {
    throw new Error("CipherQuest contract not found. Please deploy it first.");
  }

  const contractAddress = cipherQuestDeployment.address;
  console.log(`CipherQuest contract address: ${contractAddress}`);

  // Get provider and signer
  let rpcUrl: string;
  let signer: ethers.Signer;
  let CipherQuest: ethers.Contract;

  if (hre.network.name === "hardhat" || hre.network.name === "localhost") {
    rpcUrl = "http://127.0.0.1:8545";
    signer = await hre.ethers.getSigner(deployer);
    CipherQuest = await hre.ethers.getContractAt(
      "CipherQuest",
      contractAddress,
      signer
    );
  } else {
    // For real networks, use native ethers provider to avoid FHEVM plugin issues
    const networkConfig = hre.config.networks[hre.network.name];
    if (!networkConfig || !("url" in networkConfig)) {
      throw new Error(`Cannot get RPC URL for network ${hre.network.name}`);
    }
    rpcUrl = networkConfig.url as string;
    const provider = new ethers.JsonRpcProvider(rpcUrl);
    
    // Get mnemonic from network config or environment
    const accountsConfig = networkConfig.accounts;
    let mnemonic: string | undefined;
    
    if (typeof accountsConfig === 'object' && accountsConfig && 'mnemonic' in accountsConfig) {
      mnemonic = (accountsConfig as any).mnemonic;
    }
    
    if (!mnemonic) {
      throw new Error("Cannot get mnemonic. Please configure accounts.mnemonic in hardhat.config.ts");
    }
    
    // First, get the contract owner
    const tempSigner = ethers.Wallet.fromPhrase(mnemonic, `m/44'/60'/0'/0/0`).connect(provider);
    const tempContract = new ethers.Contract(contractAddress, cipherQuestDeployment.abi, provider);
    const ownerAddress = await tempContract.owner();
    console.log(`Contract owner address: ${ownerAddress}`);
    
    // Find which account index matches the owner
    let ownerIndex = -1;
    for (let i = 0; i < 10; i++) {
      const wallet = ethers.Wallet.fromPhrase(mnemonic, `m/44'/60'/0'/0/${i}`);
      if (wallet.address.toLowerCase() === ownerAddress.toLowerCase()) {
        ownerIndex = i;
        console.log(`Found owner at account index ${i}`);
        break;
      }
    }
    
    if (ownerIndex === -1) {
      throw new Error(
        `Cannot find account matching contract owner ${ownerAddress}. ` +
        `Please ensure the contract was deployed using an account from the configured mnemonic.`
      );
    }
    
    // Create signer from mnemonic using the owner's account index
    signer = ethers.Wallet.fromPhrase(mnemonic, `m/44'/60'/0'/0/${ownerIndex}`).connect(provider);
    const contractABI = cipherQuestDeployment.abi;
    CipherQuest = new ethers.Contract(contractAddress, contractABI, signer);
  }

  // Verify that signer is the contract owner
  console.log("Verifying contract ownership...");
  const signerAddress = await signer.getAddress();
  console.log(`Signer address: ${signerAddress}`);
  
  // For real networks, ownership is already verified during account matching
  if (hre.network.name === "hardhat" || hre.network.name === "localhost") {
    const owner = await CipherQuest.owner();
    if (owner.toLowerCase() !== signerAddress.toLowerCase()) {
      throw new Error(
        `Signer address ${signerAddress} is not the contract owner (${owner}). ` +
        `Please ensure you're using the same account that deployed the contract.`
      );
    }
    console.log("✅ Ownership verified");
  } else {
    console.log("✅ Ownership verified (matched account index)");
  }

  // Create FHEVM instance
  console.log("Creating FHEVM instance...");
  const instance = await createInstance({
    ...SepoliaConfig,
    network: rpcUrl,
  });

  console.log(`Generating ${PUZZLES.length} puzzles...`);

  // Generate each puzzle
  for (let i = 0; i < PUZZLES.length; i++) {
    const puzzle = PUZZLES[i];
    console.log(`\nGenerating puzzle ${i + 1}/${PUZZLES.length}: "${puzzle.question}" (Answer: ${puzzle.answer})`);

    try {
      // Encrypt the answer
      const encryptedInput = instance.createEncryptedInput(
        contractAddress,
        signerAddress
      );
      encryptedInput.add32(puzzle.answer);
      const encrypted = await encryptedInput.encrypt();

      // Call generatePuzzle
      const tx = await CipherQuest.generatePuzzle(
        puzzle.question,
        encrypted.handles[0],
        encrypted.inputProof,
        puzzle.reward
      );

      console.log(`  Transaction hash: ${tx.hash}`);
      await tx.wait();
      console.log(`  ✅ Puzzle ${i + 1} generated successfully`);
    } catch (error) {
      console.error(`  ❌ Failed to generate puzzle ${i + 1}:`, error);
      throw error;
    }
  }

  console.log(`\n✅ Successfully generated ${PUZZLES.length} puzzles!`);
  
  // Check total puzzles
  const totalPuzzles = await CipherQuest.totalPuzzles();
  console.log(`\nTotal puzzles in contract: ${totalPuzzles}`);
}

export default generatePuzzles;

// Allow running directly with: npx hardhat run scripts/generatePuzzles.ts --network <network>
if (require.main === module) {
  const hre = require("hardhat");
  generatePuzzles(hre).catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

