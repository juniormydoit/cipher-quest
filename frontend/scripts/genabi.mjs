import * as fs from "fs";
import * as path from "path";

const CONTRACT_NAME = "CipherQuest";

// <root>/backend
const rel = "../backend";

// <root>/frontend/abi
const outdir = path.resolve("./abi");

if (!fs.existsSync(outdir)) {
  fs.mkdirSync(outdir);
}

const dir = path.resolve(rel);
const dirname = path.basename(dir);

const line =
  "\n===================================================================\n";

if (!fs.existsSync(dir)) {
  console.error(
    `${line}Unable to locate ${rel}. Expecting ${dirname} directory${line}`
  );
  process.exit(1);
}

if (!fs.existsSync(outdir)) {
  console.error(`${line}Unable to locate ${outdir}.${line}`);
  process.exit(1);
}

const deploymentsDir = path.join(dir, "deployments");

// Network name to chainId mapping
const NETWORK_CHAIN_ID_MAP = {
  localhost: 31337,
  hardhat: 31337,
  anvil: 31337,
  sepolia: 11155111,
  mainnet: 1,
  goerli: 5,
  // Add more networks as needed
};

// Network name to display name mapping
const NETWORK_DISPLAY_NAME_MAP = {
  localhost: "hardhat",
  hardhat: "hardhat",
  anvil: "anvil",
  sepolia: "sepolia",
  mainnet: "mainnet",
  goerli: "goerli",
};

function readDeployment(networkName, contractName) {
  const networkDeploymentDir = path.join(deploymentsDir, networkName);
  const contractFile = path.join(networkDeploymentDir, `${contractName}.json`);

  if (!fs.existsSync(networkDeploymentDir)) {
    return null;
  }

  if (!fs.existsSync(contractFile)) {
    return null;
  }

  try {
    const jsonString = fs.readFileSync(contractFile, "utf-8");
    const obj = JSON.parse(jsonString);
    const chainId = NETWORK_CHAIN_ID_MAP[networkName];
    const chainName = NETWORK_DISPLAY_NAME_MAP[networkName] || networkName;

    if (!chainId) {
      console.warn(
        `Warning: Unknown network "${networkName}". Skipping. Add it to NETWORK_CHAIN_ID_MAP if needed.`
      );
      return null;
    }

    return {
      ...obj,
      chainId,
      chainName,
      networkName,
    };
  } catch (error) {
    console.error(
      `Error reading deployment for network "${networkName}": ${error.message}`
    );
    return null;
  }
}

// Scan deployments directory for all networks
let deployments = [];

if (!fs.existsSync(deploymentsDir)) {
  console.error(
    `${line}Deployments directory not found: ${deploymentsDir}\n\nPlease deploy contracts first using 'npx hardhat deploy --network <network>'.${line}`
  );
  process.exit(1);
}

// Get all network directories
const networkDirs = fs
  .readdirSync(deploymentsDir, { withFileTypes: true })
  .filter((dirent) => dirent.isDirectory())
  .map((dirent) => dirent.name);

if (networkDirs.length === 0) {
  console.error(
    `${line}No deployment networks found in ${deploymentsDir}\n\nPlease deploy contracts first using 'npx hardhat deploy --network <network>'.${line}`
  );
  process.exit(1);
}

// Read deployments for all found networks
console.log(`Scanning deployments for networks: ${networkDirs.join(", ")}`);
for (const networkName of networkDirs) {
  const deployment = readDeployment(networkName, CONTRACT_NAME);
  if (deployment) {
    deployments.push(deployment);
    console.log(`Found deployment on ${networkName} (chainId: ${deployment.chainId})`);
  } else {
    console.log(`Skipping ${networkName} - no deployment found`);
  }
}

if (deployments.length === 0) {
  console.error(
    `${line}No valid deployments found for contract ${CONTRACT_NAME}${line}`
  );
  process.exit(1);
}

// Verify all deployments have the same ABI
const firstABI = JSON.stringify(deployments[0].abi);
for (let i = 1; i < deployments.length; i++) {
  const currentABI = JSON.stringify(deployments[i].abi);
  if (firstABI !== currentABI) {
    console.error(
      `${line}ABI mismatch detected between networks!\n` +
      `Network "${deployments[0].networkName}" and "${deployments[i].networkName}" have different ABIs.\n` +
      `Please ensure all deployments use the same contract version.${line}`
    );
    process.exit(1);
  }
}

// Generate ABI file
const tsCode = `
/*
  This file is auto-generated.
  Command: 'npm run genabi'
*/
export const ${CONTRACT_NAME}ABI = ${JSON.stringify({ abi: deployments[0].abi }, null, 2)} as const;
`;

// Generate addresses file with all found deployments
const addressEntries = deployments
  .map(
    (deploy) =>
      `  "${deploy.chainId}": { address: "${deploy.address}", chainId: ${deploy.chainId}, chainName: "${deploy.chainName}" }`
  )
  .join(",\n");

const tsAddresses = `
/*
  This file is auto-generated.
  Command: 'npm run genabi'
*/
export const ${CONTRACT_NAME}Addresses = { 
${addressEntries}
};
`;

console.log(`\nGenerating files...`);
console.log(`Generated ${path.join(outdir, `${CONTRACT_NAME}ABI.ts`)}`);
console.log(`Generated ${path.join(outdir, `${CONTRACT_NAME}Addresses.ts`)}`);
console.log(`\nFound ${deployments.length} deployment(s):`);
deployments.forEach((deploy) => {
  console.log(`  - ${deploy.chainName} (chainId: ${deploy.chainId}): ${deploy.address}`);
});

fs.writeFileSync(path.join(outdir, `${CONTRACT_NAME}ABI.ts`), tsCode, "utf-8");
fs.writeFileSync(
  path.join(outdir, `${CONTRACT_NAME}Addresses.ts`),
  tsAddresses,
  "utf-8"
);

console.log(`\n✅ Successfully generated ABI and address files!`);
