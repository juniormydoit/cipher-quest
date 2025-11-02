"use client";

import { formatEther } from "ethers";
import { useFhevm } from "../fhevm/useFhevm";
import { useInMemoryStorage } from "../hooks/useInMemoryStorage";
import { useMetaMaskEthersSigner } from "../hooks/metamask/useMetaMaskEthersSigner";
import { useCipherQuest } from "@/hooks/useCipherQuest";

export const CipherQuestDemo = () => {
  const { storage: fhevmDecryptionSignatureStorage } = useInMemoryStorage();
  const {
    provider,
    chainId,
    accounts,
    isConnected,
    connect,
    ethersSigner,
    ethersReadonlyProvider,
    sameChain,
    sameSigner,
    initialMockChains,
  } = useMetaMaskEthersSigner();

  const {
    instance: fhevmInstance,
    status: fhevmStatus,
    error: fhevmError,
  } = useFhevm({
    provider,
    chainId,
    initialMockChains,
    enabled: true,
  });

  const cipherQuest = useCipherQuest({
    instance: fhevmInstance,
    fhevmDecryptionSignatureStorage,
    eip1193Provider: provider,
    chainId,
    ethersSigner,
    ethersReadonlyProvider,
    sameChain,
    sameSigner,
  });

  if (!isConnected) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <div className="card max-w-md w-full">
          <div className="card-body text-center space-y-6">
            <div className="text-6xl">🔗</div>
            <h2 className="text-2xl font-bold text-gray-900">Connect Your Wallet</h2>
            <p className="text-gray-600">
              To start solving encrypted puzzles, please connect your MetaMask wallet to continue.
            </p>
            <button
              className="btn-primary w-full text-lg py-4"
              disabled={isConnected}
              onClick={connect}
            >
              <span className="flex items-center justify-center gap-2">
                <span>🦊</span>
                <span>Connect MetaMask</span>
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (
    chainId !== undefined &&
    cipherQuest.hasChainIdInMapping === true &&
    cipherQuest.isDeployed === false
  ) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <div className="card max-w-2xl w-full">
          <div className="card-body text-center space-y-6">
            <div className="text-6xl">⚠️</div>
            <h2 className="text-2xl font-bold text-gray-900">Contract Not Deployed</h2>
            <p className="text-gray-600">
              The CipherQuest contract is not deployed on this network.
            </p>
            <div className="badge-error text-base px-4 py-2">
              Chain ID: {chainId}
            </div>
            <p className="text-sm text-gray-500">
              Please switch to a supported network to continue.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* System Status Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Contract Information */}
        <div className="card">
          <div className="card-header">
            <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <span>📜</span>
              <span>Contract Information</span>
            </h3>
          </div>
          <div className="card-body space-y-4">
            <div>
              <p className="text-sm text-gray-500 mb-1">Contract Address</p>
              <p className="font-mono text-sm text-gray-900 bg-gray-50 px-3 py-2 rounded-lg break-all">
                {cipherQuest.contractAddress || "Not deployed"}
              </p>
            </div>
            <div>
              <p className="text-sm text-gray-500 mb-1">Available Puzzles</p>
              <p className="text-3xl font-bold text-blue-600">
                {cipherQuest.totalPuzzles?.toString() ?? "..."}
              </p>
            </div>
          </div>
        </div>

        {/* FHEVM Status */}
        <div className="card">
          <div className="card-header">
            <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <span>🔐</span>
              <span>FHEVM Status</span>
            </h3>
          </div>
          <div className="card-body space-y-4">
            <div>
              <p className="text-sm text-gray-500 mb-2">Connection Status</p>
              <span className={`${fhevmStatus === 'ready' ? 'badge-success' : fhevmStatus === 'loading' ? 'badge-warning' : 'badge-error'}`}>
                {fhevmStatus.toUpperCase()}
              </span>
            </div>
            {fhevmError && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                <p className="text-sm text-red-800 font-medium">Error Details:</p>
                <p className="text-xs text-red-600 mt-1">{fhevmError.message}</p>
              </div>
            )}
            {!fhevmError && fhevmStatus === 'ready' && (
              <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                <p className="text-sm text-green-800">✓ Encryption system ready</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Puzzle Selection */}
      <div className="card">
        <div className="card-header">
          <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <span>🎯</span>
            <span>Select a Puzzle</span>
          </h3>
        </div>
        <div className="card-body">
          <label className="block text-sm font-medium text-gray-700 mb-3">
            Choose a puzzle ID (0 to {cipherQuest.totalPuzzles ? Number(cipherQuest.totalPuzzles) - 1 : 0})
          </label>
          <input
            type="number"
            min="0"
            max={cipherQuest.totalPuzzles ? Number(cipherQuest.totalPuzzles) - 1 : 0}
            value={cipherQuest.selectedPuzzleId ?? ""}
            onChange={(e) => {
              const value = e.target.value;
              cipherQuest.setSelectedPuzzleId(value === "" || isNaN(Number(value)) ? undefined : Number(value));
            }}
            className="input-field"
            placeholder="Enter puzzle number..."
          />
        </div>
      </div>

      {/* Current Puzzle Display */}
      {cipherQuest.selectedPuzzleId !== undefined && (
        <div className="card">
          <div className="card-header bg-gradient-to-r from-blue-50 to-blue-100">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                <span>🧩</span>
                <span>Puzzle #{cipherQuest.selectedPuzzleId}</span>
              </h3>
              {cipherQuest.puzzleReward && (
                <div className="badge-info text-base px-4 py-2">
                  💰 {formatEther(cipherQuest.puzzleReward)} ETH
                </div>
              )}
            </div>
          </div>
          <div className="card-body">
            <div className="bg-white border-2 border-blue-200 rounded-xl p-6">
              <p className="text-lg text-gray-900 leading-relaxed">
                {cipherQuest.isRefreshing 
                  ? "⏳ Loading puzzle question..." 
                  : cipherQuest.puzzleQuestion || "Question not available"}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Answer Input */}
      {cipherQuest.selectedPuzzleId !== undefined && (
        <div className="card">
          <div className="card-header">
            <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <span>✍️</span>
              <span>Your Answer</span>
            </h3>
          </div>
          <div className="card-body">
            <label className="block text-sm font-medium text-gray-700 mb-3">
              Enter your answer (numeric value)
            </label>
            <input
              type="number"
              value={cipherQuest.answerInput ?? ""}
              onChange={(e) => cipherQuest.setAnswerInput(e.target.value)}
              className="input-field"
              placeholder="Type your answer here..."
            />
          </div>
        </div>
      )}

      {/* Verification Result */}
      {cipherQuest.verificationResultHandle && (
        <div className="card">
          <div className="card-header">
            <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <span>🔍</span>
              <span>Verification Result</span>
            </h3>
          </div>
          <div className="card-body space-y-4">
            <div>
              <p className="text-sm text-gray-500 mb-2">Encrypted Handle</p>
              <p className="font-mono text-xs text-gray-700 bg-gray-50 px-3 py-2 rounded-lg break-all">
                {cipherQuest.verificationResultHandle}
              </p>
            </div>
            
            {cipherQuest.isVerificationDecrypted === undefined && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <p className="text-sm text-blue-800 mb-3">
                  Verification handle retrieved. Click the button below to decrypt and see the result.
                </p>
                <button
                  className="btn-primary w-full"
                  disabled={!cipherQuest.canDecryptVerification}
                  onClick={cipherQuest.decryptVerificationResult}
                >
                  <span className="flex items-center justify-center gap-2">
                    <span>🔓</span>
                    <span>
                      {cipherQuest.isDecrypting
                        ? "Decrypting..."
                        : "Decrypt Result"}
                    </span>
                  </span>
                </button>
              </div>
            )}

            {cipherQuest.isVerificationDecrypted !== undefined && (
              <div className={`${cipherQuest.isVerificationDecrypted ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'} border-2 rounded-xl p-6 text-center`}>
                <div className="text-5xl mb-3">
                  {cipherQuest.isVerificationDecrypted ? '✅' : '❌'}
                </div>
                <p className={`text-2xl font-bold ${cipherQuest.isVerificationDecrypted ? 'text-green-700' : 'text-red-700'}`}>
                  {cipherQuest.isVerificationDecrypted 
                    ? 'Correct Answer!' 
                    : 'Incorrect Answer'}
                </p>
                <p className="text-sm text-gray-600 mt-2">
                  {cipherQuest.isVerificationDecrypted 
                    ? 'Congratulations! You solved the puzzle correctly.' 
                    : 'Try again with a different answer.'}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          className="btn-primary"
          disabled={!cipherQuest.canSubmit}
          onClick={cipherQuest.submitAnswer}
        >
          <span className="flex items-center justify-center gap-2">
            <span>📤</span>
            <span>
              {cipherQuest.isSubmitting
                ? "Submitting..."
                : cipherQuest.canSubmit
                  ? "Submit Answer"
                  : "Select puzzle first"}
            </span>
          </span>
        </button>
        
        <button
          className="btn-secondary"
          disabled={!cipherQuest.canGetVerification}
          onClick={cipherQuest.getVerificationResult}
        >
          <span className="flex items-center justify-center gap-2">
            <span>📋</span>
            <span>
              {cipherQuest.isGettingVerification
                ? "Getting..."
                : cipherQuest.canGetVerification
                  ? "Get Verification"
                  : "Select puzzle first"}
            </span>
          </span>
        </button>

        <button
          className="btn-secondary"
          disabled={!cipherQuest.canRefresh}
          onClick={cipherQuest.refreshPuzzle}
        >
          <span className="flex items-center justify-center gap-2">
            <span>🔄</span>
            <span>Refresh Puzzle</span>
          </span>
        </button>
      </div>

      {/* Status Message */}
      <div className={`card ${cipherQuest.message && cipherQuest.message !== 'Ready' ? 'border-blue-300' : ''}`}>
        <div className="card-body">
          <div className="flex items-start gap-3">
            <span className="text-2xl">💬</span>
            <div className="flex-1">
              <h4 className="font-semibold text-gray-900 mb-1">System Message</h4>
              <p className="text-gray-700">
                {cipherQuest.message || "Ready to solve puzzles!"}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

