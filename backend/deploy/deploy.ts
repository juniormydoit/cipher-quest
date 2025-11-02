import { DeployFunction } from "hardhat-deploy/types";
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

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const deployedCipherQuest = await deploy("CipherQuest", {
    from: deployer,
    log: true,
  });

  console.log(`CipherQuest contract: `, deployedCipherQuest.address);

  // Generate puzzles after deployment
  console.log("\n=== Generating preset puzzles ===");
  const signer = await hre.ethers.getSigner(deployer);
  const contractAddress = deployedCipherQuest.address;

  // Get provider
  const provider = hre.network.provider as any;
  let rpcUrl: string;

  if (hre.network.name === "hardhat" || hre.network.name === "localhost") {
    rpcUrl = "http://127.0.0.1:8545";
  } else {
    const networkConfig = hre.config.networks[hre.network.name];
    if (!networkConfig || !("url" in networkConfig)) {
      console.log(`⚠️  Cannot get RPC URL for network ${hre.network.name}, skipping puzzle generation`);
      return;
    }
    rpcUrl = networkConfig.url as string;
  }

  try {
    // Create FHEVM instance
    const instance = await createInstance({
      ...SepoliaConfig,
      network: rpcUrl,
    });

    const CipherQuest = await hre.ethers.getContractAt(
      "CipherQuest",
      contractAddress,
      signer
    );

    console.log(`Generating ${PUZZLES.length} puzzles...`);

    // Generate each puzzle
    for (let i = 0; i < PUZZLES.length; i++) {
      const puzzle = PUZZLES[i];
      console.log(`\nGenerating puzzle ${i + 1}/${PUZZLES.length}: "${puzzle.question}" (Answer: ${puzzle.answer})`);

      // Encrypt the answer
      const encryptedInput = instance.createEncryptedInput(
        contractAddress,
        deployer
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
    }

    const totalPuzzles = await CipherQuest.totalPuzzles();
    console.log(`\n✅ Successfully generated ${PUZZLES.length} puzzles! Total puzzles: ${totalPuzzles}`);
  } catch (error) {
    console.error(`\n❌ Failed to generate puzzles:`, error);
    console.log("You can generate puzzles later using: npx hardhat run scripts/generatePuzzles.ts --network <network>");
  }
};
export default func;
func.id = "deploy_cipherQuest"; // id required to prevent reexecution
func.tags = ["CipherQuest"];

