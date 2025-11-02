"use client";

import { ethers } from "ethers";
import {
  RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { FhevmInstance } from "@/fhevm/fhevmTypes";
import { FhevmDecryptionSignature } from "@/fhevm/FhevmDecryptionSignature";
import { GenericStringStorage } from "@/fhevm/GenericStringStorage";
import { CipherQuestAddresses } from "@/abi/CipherQuestAddresses";
import { CipherQuestABI } from "@/abi/CipherQuestABI";

export type ClearValueType = {
  handle: string;
  clear: string | bigint | boolean;
};

type CipherQuestInfoType = {
  abi: typeof CipherQuestABI.abi;
  address?: `0x${string}`;
  chainId?: number;
  chainName?: string;
  hasChainIdInMapping?: boolean; // Whether chainId exists in CipherQuestAddresses mapping
};

function getCipherQuestByChainId(
  chainId: number | undefined
): CipherQuestInfoType {
  if (!chainId) {
    return { abi: CipherQuestABI.abi };
  }

  const entry =
    CipherQuestAddresses[chainId.toString() as keyof typeof CipherQuestAddresses];

  // If entry doesn't exist in mapping, chainId is unknown
  if (!entry || !("address" in entry)) {
    return { abi: CipherQuestABI.abi, chainId, hasChainIdInMapping: false };
  }

  // If entry exists but address is empty or ZeroAddress
  if (entry.address === ethers.ZeroAddress || !entry.address) {
    return { abi: CipherQuestABI.abi, chainId, hasChainIdInMapping: true };
  }

  // Entry exists and has valid address
  return {
    address: entry.address as `0x${string}`,
    chainId: entry.chainId ?? chainId,
    chainName: entry.chainName,
    abi: CipherQuestABI.abi,
    hasChainIdInMapping: true,
  };
}

export const useCipherQuest = (parameters: {
  instance: FhevmInstance | undefined;
  fhevmDecryptionSignatureStorage: GenericStringStorage;
  eip1193Provider: ethers.Eip1193Provider | undefined;
  chainId: number | undefined;
  ethersSigner: ethers.JsonRpcSigner | undefined;
  ethersReadonlyProvider: ethers.ContractRunner | undefined;
  sameChain: RefObject<(chainId: number | undefined) => boolean>;
  sameSigner: RefObject<
    (ethersSigner: ethers.JsonRpcSigner | undefined) => boolean
  >;
}) => {
  const {
    instance,
    fhevmDecryptionSignatureStorage,
    chainId,
    ethersSigner,
    ethersReadonlyProvider,
    sameChain,
    sameSigner,
  } = parameters;

  const [totalPuzzles, setTotalPuzzles] = useState<bigint | undefined>(undefined);
  const [selectedPuzzleId, setSelectedPuzzleId] = useState<number | undefined>(undefined);
  const [puzzleQuestion, setPuzzleQuestion] = useState<string | undefined>(undefined);
  const [puzzleReward, setPuzzleReward] = useState<bigint | undefined>(undefined);
  const [verificationResultHandle, setVerificationResultHandle] = useState<string | undefined>(undefined);
  const [answerInput, setAnswerInput] = useState<string>("");
  const [puzzlesSolved, setPuzzlesSolved] = useState<bigint | undefined>(undefined);
  const [totalRewards, setTotalRewards] = useState<bigint | undefined>(undefined);
  const [isVerificationDecrypted, setIsVerificationDecrypted] = useState<boolean | undefined>(undefined);
  
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isDecrypting, setIsDecrypting] = useState<boolean>(false);
  const [isGettingVerification, setIsGettingVerification] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [message, setMessage] = useState<string>("");

  const clearVerificationRef = useRef<ClearValueType>(undefined);
  const cipherQuestRef = useRef<CipherQuestInfoType | undefined>(undefined);
  const isRefreshingRef = useRef<boolean>(isRefreshing);
  const isDecryptingRef = useRef<boolean>(isDecrypting);
  const isGettingVerificationRef = useRef<boolean>(false);
  const isSubmittingRef = useRef<boolean>(isSubmitting);

  const cipherQuest = useMemo(() => {
    const c = getCipherQuestByChainId(chainId);
    cipherQuestRef.current = c;
    // Only show message when chainId is defined, exists in mapping, but has no address
    if (chainId && c.hasChainIdInMapping === true && !c.address) {
      setMessage(`CipherQuest deployment not found for chainId=${chainId}.`);
    }
    return c;
  }, [chainId]);

  const isDeployed = useMemo(() => {
    if (!cipherQuest) {
      return undefined;
    }
    return (Boolean(cipherQuest.address) && cipherQuest.address !== ethers.ZeroAddress);
  }, [cipherQuest]);

  const canSubmit = useMemo(() => {
    return (
      cipherQuest.address &&
      instance &&
      ethersSigner &&
      selectedPuzzleId !== undefined &&
      answerInput !== "" &&
      !isNaN(Number(answerInput)) &&
      !isSubmitting
    );
  }, [cipherQuest.address, instance, ethersSigner, selectedPuzzleId, answerInput, isSubmitting]);

  const canGetVerification = useMemo(() => {
    // Allow getting verification result if:
    // 1. Basic requirements are met (contract, instance, signer)
    // 2. Not currently refreshing, getting verification, or decrypting
    // 3. Have a selected puzzle
    return (
      cipherQuest.address &&
      instance &&
      ethersSigner &&
      !isRefreshing &&
      !isGettingVerification &&
      !isDecrypting &&
      selectedPuzzleId !== undefined
    );
  }, [
    cipherQuest.address,
    instance,
    ethersSigner,
    isRefreshing,
    isGettingVerification,
    isDecrypting,
    selectedPuzzleId,
  ]);

  const canDecryptVerification = useMemo(() => {
    // Allow decrypt if:
    // 1. Basic requirements are met (contract, instance, signer)
    // 2. Not currently refreshing or decrypting
    // 3. We have a valid verification result handle that hasn't been decrypted yet
    return (
      cipherQuest.address &&
      instance &&
      ethersSigner &&
      !isRefreshing &&
      !isDecrypting &&
      verificationResultHandle &&
      verificationResultHandle !== ethers.ZeroHash &&
      verificationResultHandle !== clearVerificationRef.current?.handle
    );
  }, [
    cipherQuest.address,
    instance,
    ethersSigner,
    isRefreshing,
    isDecrypting,
    verificationResultHandle,
  ]);

  const canClaimReward = useMemo(() => {
    return (
      cipherQuest.address &&
      ethersSigner &&
      selectedPuzzleId !== undefined &&
      isVerificationDecrypted === true
    );
  }, [cipherQuest.address, ethersSigner, selectedPuzzleId, isVerificationDecrypted]);

  const canRefresh = useMemo(() => {
    return cipherQuest.address && ethersReadonlyProvider && !isRefreshing;
  }, [cipherQuest.address, ethersReadonlyProvider, isRefreshing]);

  const refreshTotalPuzzles = useCallback(() => {
    if (isRefreshingRef.current) {
      return;
    }

    if (
      !cipherQuestRef.current ||
      !cipherQuestRef.current?.chainId ||
      !cipherQuestRef.current?.address ||
      !ethersReadonlyProvider
    ) {
      setTotalPuzzles(undefined);
      return;
    }

    isRefreshingRef.current = true;
    setIsRefreshing(true);

    const thisChainId = cipherQuestRef.current.chainId;
    const thisCipherQuestAddress = cipherQuestRef.current.address;

    const thisCipherQuestContract = new ethers.Contract(
      thisCipherQuestAddress,
      cipherQuestRef.current.abi,
      ethersReadonlyProvider
    );

    thisCipherQuestContract
      .totalPuzzles()
      .then((value) => {
        console.log("[useCipherQuest] totalPuzzles()=" + value);
        if (
          sameChain.current(thisChainId) &&
          thisCipherQuestAddress === cipherQuestRef.current?.address
        ) {
          setTotalPuzzles(value);
        }

        isRefreshingRef.current = false;
        setIsRefreshing(false);
      })
      .catch((e) => {
        setMessage("CipherQuest.totalPuzzles() call failed! error=" + e);
        isRefreshingRef.current = false;
        setIsRefreshing(false);
      });
  }, [ethersReadonlyProvider, sameChain]);

  useEffect(() => {
    refreshTotalPuzzles();
  }, [refreshTotalPuzzles]);

  const refreshPlayerProgress = useCallback(async () => {
    if (!ethersSigner || !cipherQuest.address || !ethersReadonlyProvider) {
      return;
    }

    try {
      const contract = new ethers.Contract(
        cipherQuest.address,
        cipherQuest.abi,
        ethersReadonlyProvider
      );
      const [solved, rewards] = await contract.getPlayerProgress(await ethersSigner.getAddress());
      setPuzzlesSolved(solved);
      setTotalRewards(rewards);
    } catch (e) {
      console.error("Failed to get player progress:", e);
    }
  }, [ethersSigner, cipherQuest.address, cipherQuest.abi, ethersReadonlyProvider]);

  useEffect(() => {
    refreshPlayerProgress();
  }, [refreshPlayerProgress]);

  const refreshPuzzle = useCallback(() => {
    if (selectedPuzzleId === undefined) {
      setPuzzleQuestion(undefined);
      setPuzzleReward(undefined);
      setVerificationResultHandle(undefined);
      return;
    }

    if (isRefreshingRef.current) {
      return;
    }

    if (
      !cipherQuestRef.current ||
      !cipherQuestRef.current?.chainId ||
      !cipherQuestRef.current?.address ||
      !ethersReadonlyProvider
    ) {
      console.warn("[useCipherQuest] Cannot refresh puzzle - missing dependencies:", {
        hasCipherQuest: !!cipherQuestRef.current,
        hasChainId: !!cipherQuestRef.current?.chainId,
        hasAddress: !!cipherQuestRef.current?.address,
        hasProvider: !!ethersReadonlyProvider,
      });
      setPuzzleQuestion(undefined);
      setPuzzleReward(undefined);
      return;
    }

    isRefreshingRef.current = true;
    setIsRefreshing(true);

    const thisChainId = cipherQuestRef.current.chainId;
    const thisCipherQuestAddress = cipherQuestRef.current.address;
    const thisPuzzleId = selectedPuzzleId;

    const thisCipherQuestContract = new ethers.Contract(
      thisCipherQuestAddress,
      cipherQuestRef.current.abi,
      ethersReadonlyProvider
    );

    // Add timeout to prevent infinite loading
    const timeoutId = setTimeout(() => {
      if (isRefreshingRef.current) {
        console.error("[useCipherQuest] Puzzle load timeout");
        setMessage("Failed to load puzzle: Request timeout");
        setPuzzleQuestion(undefined);
        setPuzzleReward(undefined);
        isRefreshingRef.current = false;
        setIsRefreshing(false);
      }
    }, 30000); // 30 second timeout

    Promise.all([
      thisCipherQuestContract.getPuzzleQuestion(thisPuzzleId),
      thisCipherQuestContract.getPuzzleInfo(thisPuzzleId),
    ])
      .then(([question, info]) => {
        clearTimeout(timeoutId);
        console.log("[useCipherQuest] getPuzzleInfo()=", info);
        if (
          sameChain.current(thisChainId) &&
          thisCipherQuestAddress === cipherQuestRef.current?.address &&
          thisPuzzleId === selectedPuzzleId
        ) {
          setPuzzleQuestion(question);
          setPuzzleReward(info.reward);
          console.log("[useCipherQuest] Puzzle loaded:", question, "Reward:", info.reward);
        }

        isRefreshingRef.current = false;
        setIsRefreshing(false);
      })
      .catch((e) => {
        clearTimeout(timeoutId);
        console.error("[useCipherQuest] Failed to load puzzle:", e);
        const errorMsg = e instanceof Error ? e.message : String(e);
        setMessage(`Failed to load puzzle: ${errorMsg}`);
        
        // Clear loading state even on error
        setPuzzleQuestion(undefined);
        setPuzzleReward(undefined);
        
        isRefreshingRef.current = false;
        setIsRefreshing(false);
      });

    // Note: We don't automatically fetch verification result when refreshing puzzle
    // because getVerificationResult modifies state (FHE.allow) and would trigger a transaction.
    // This is NOT normal behavior - selecting a puzzle should only read data, not send transactions.
    // Verification result should only be fetched:
    // 1. After submitting an answer (handled in submitAnswer function)
    // 2. When user explicitly requests it (e.g., via a "Check Result" button)
    //
    // If user wants to check their previous verification result, they should use a separate action.
  }, [ethersReadonlyProvider, sameChain, selectedPuzzleId]);

  useEffect(() => {
    if (selectedPuzzleId !== undefined) {
      refreshPuzzle();
    }
  }, [refreshPuzzle]);

  const submitAnswer = useCallback(() => {
    if (isSubmittingRef.current) {
      return;
    }

    if (!cipherQuest.address || !instance || !ethersSigner || selectedPuzzleId === undefined || !answerInput) {
      return;
    }

    const answerValue = Number(answerInput);
    if (isNaN(answerValue)) {
      setMessage("Invalid answer value");
      return;
    }

    const thisChainId = chainId;
    const thisCipherQuestAddress = cipherQuest.address;
    const thisEthersSigner = ethersSigner;
    const thisPuzzleId = selectedPuzzleId;

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setMessage("Start submitting answer...");

    const run = async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));

      const isStale = () =>
        thisCipherQuestAddress !== cipherQuestRef.current?.address ||
        !sameChain.current(thisChainId) ||
        !sameSigner.current(thisEthersSigner);

      try {
        const input = instance.createEncryptedInput(
          thisCipherQuestAddress,
          thisEthersSigner.address
        );

        input.add32(answerValue);

        const enc = await input.encrypt();

        if (isStale()) {
          setMessage("Ignore submit");
          return;
        }

        setMessage("Call submitAnswer...");

        const thisCipherQuestContract = new ethers.Contract(
          thisCipherQuestAddress,
          cipherQuest.abi,
          thisEthersSigner
        );

        const tx: ethers.TransactionResponse =
          await thisCipherQuestContract.submitAnswer(
            thisPuzzleId,
            enc.handles[0],
            enc.inputProof
          );

        setMessage(`Wait for tx:${tx.hash}...`);

        const receipt = await tx.wait();

        setMessage(`Submit completed status=${receipt?.status}`);

        if (isStale()) {
          setMessage("Ignore submit");
          return;
        }

        setAnswerInput("");

        // Wait a bit for chain state to update, then fetch verification result
        setMessage("Fetching verification result...");
        await new Promise((resolve) => setTimeout(resolve, 2000));

        if (isStale()) {
          setMessage("Ignore fetch verification result");
          return;
        }

        // Wait for chain state to update
        setMessage("Waiting for chain state to update...");
        await new Promise((resolve) => setTimeout(resolve, 2000));

        if (isStale()) {
          setMessage("Ignore fetch verification result");
          return;
        }

        // Refresh puzzle info (question and reward)
        refreshPuzzle();

        // Prompt user to get verification result manually
        // Note: getVerificationResult requires a transaction (FHE.allow), so we prompt user
        // instead of automatically triggering it, which could cause UI to hang waiting for MetaMask
        setMessage("Answer submitted successfully! Click 'Get Verification' button to retrieve the verification result handle. This will open MetaMask to confirm a transaction.");
      } catch (e) {
        const errorMsg = e instanceof Error ? e.message : String(e);
        setMessage(`Submit Failed! ${errorMsg}`);
      } finally {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
      }
    };

    run();
  }, [
    ethersSigner,
    cipherQuest.address,
    cipherQuest.abi,
    instance,
    chainId,
    selectedPuzzleId,
    answerInput,
    refreshPuzzle,
    sameChain,
    sameSigner,
  ]);

  const getVerificationResult = useCallback(async () => {
    if (isRefreshingRef.current || isGettingVerificationRef.current || isDecryptingRef.current) {
      return;
    }

    if (!cipherQuest.address || !instance || !ethersSigner) {
      return;
    }

    // Capture current values at the start of the function
    if (selectedPuzzleId === undefined) {
      setMessage("Please select a puzzle first");
      return;
    }

    const thisChainId = chainId;
    const thisCipherQuestAddress = cipherQuest.address;
    const thisEthersSigner = ethersSigner;
    const thisPuzzleId = selectedPuzzleId;

    isGettingVerificationRef.current = true;
    setIsGettingVerification(true);
    setMessage("Getting verification result handle... This will open MetaMask.");

    const run = async () => {
      const isStale = () =>
        thisCipherQuestAddress !== cipherQuestRef.current?.address ||
        !sameChain.current(thisChainId) ||
        !sameSigner.current(thisEthersSigner);

      try {
        const thisCipherQuestContract = new ethers.Contract(
          thisCipherQuestAddress,
          cipherQuest.abi,
          thisEthersSigner
        );

        // Call getVerificationResult - this will trigger a MetaMask transaction
        const tx = await thisCipherQuestContract.getVerificationResult(thisPuzzleId);
        setMessage("Please confirm the transaction in MetaMask...");
        
        // Wait for transaction to be confirmed
        const receipt = await tx.wait();
        
        if (isStale()) {
          setMessage("Ignore get verification result");
          isGettingVerificationRef.current = false;
          setIsGettingVerification(false);
          return;
        }

        // Try to get the handle using staticCall after transaction is confirmed
        // In FHEVM, after allow() is called, we might be able to read it
        try {
          const handle = await thisCipherQuestContract.getVerificationResult.staticCall(thisPuzzleId);
          if (handle && handle !== ethers.ZeroHash) {
            if (!isStale()) {
              setVerificationResultHandle(handle);
              setIsVerificationDecrypted(undefined); // Reset decryption status when getting new handle
              clearVerificationRef.current = undefined;
              setMessage("Verification result handle retrieved successfully! Click 'Decrypt' to see the result.");
            }
          } else {
            setMessage("Failed to get verification result handle. Please try again.");
          }
        } catch (staticCallError) {
          // staticCall failed - the handle might not be accessible this way
          console.error("staticCall failed, trying alternative method:", staticCallError);
          setMessage("Failed to get verification result handle. The answer may not have been submitted yet.");
        }
      } catch (e) {
        console.error("Failed to get verification result handle:", e);
        const errorMsg = e instanceof Error ? e.message : String(e);
        setMessage(`Failed to get verification result handle: ${errorMsg}`);
      } finally {
        isGettingVerificationRef.current = false;
        setIsGettingVerification(false);
      }
    };

    run();
  }, [
    ethersSigner,
    cipherQuest.address,
    cipherQuest.abi,
    instance,
    chainId,
    selectedPuzzleId,
    sameChain,
    sameSigner,
  ]);

  const decryptVerificationResult = useCallback(async () => {
    if (isRefreshingRef.current || isDecryptingRef.current) {
      return;
    }

    if (!cipherQuest.address || !instance || !ethersSigner) {
      return;
    }

    const thisVerificationHandle = verificationResultHandle;

    if (!thisVerificationHandle || thisVerificationHandle === ethers.ZeroHash) {
      setMessage("No verification result handle available. Please get verification result first.");
      return;
    }

    if (thisVerificationHandle === clearVerificationRef.current?.handle) {
      setMessage("This verification result has already been decrypted.");
      return;
    }

    const thisChainId = chainId;
    const thisCipherQuestAddress = cipherQuest.address;
    const thisEthersSigner = ethersSigner;

    isDecryptingRef.current = true;
    setIsDecrypting(true);
    setMessage("Starting decryption...");

    const run = async () => {
      const isStale = () =>
        thisCipherQuestAddress !== cipherQuestRef.current?.address ||
        !sameChain.current(thisChainId) ||
        !sameSigner.current(thisEthersSigner);

      try {
        const sig: FhevmDecryptionSignature | null =
          await FhevmDecryptionSignature.loadOrSign(
            instance,
            [cipherQuest.address as `0x${string}`],
            ethersSigner,
            fhevmDecryptionSignatureStorage
          );

        if (!sig) {
          setMessage("Unable to build FHEVM decryption signature");
          return;
        }

        if (isStale()) {
          setMessage("Ignore FHEVM decryption");
          return;
        }

        setMessage("Calling FHEVM userDecrypt...");

        const res = await instance.userDecrypt(
          [{ handle: thisVerificationHandle, contractAddress: thisCipherQuestAddress }],
          sig.privateKey,
          sig.publicKey,
          sig.signature,
          sig.contractAddresses,
          sig.userAddress,
          sig.startTimestamp,
          sig.durationDays
        );

        setMessage("FHEVM userDecrypt completed!");

        if (isStale()) {
          setMessage("Ignore FHEVM decryption");
          return;
        }

        const decryptedValue = (res as unknown as Record<string, unknown>)[thisVerificationHandle] as unknown as boolean | bigint | string;
        const isCorrect = decryptedValue === true || decryptedValue === BigInt(1) || (typeof decryptedValue === 'bigint' && decryptedValue === BigInt(1));

        setVerificationResultHandle(thisVerificationHandle);
        clearVerificationRef.current = {
          handle: thisVerificationHandle,
          clear: decryptedValue,
        };
        setIsVerificationDecrypted(isCorrect);

        setMessage(
          `Verification result: ${isCorrect ? "Correct!" : "Incorrect"}`
        );
      } catch (e) {
        const errorMsg = e instanceof Error ? e.message : String(e);
        setMessage(`Decrypt Failed! ${errorMsg}`);
      } finally {
        isDecryptingRef.current = false;
        setIsDecrypting(false);
      }
    };

    run();
  }, [
    fhevmDecryptionSignatureStorage,
    ethersSigner,
    cipherQuest.address,
    instance,
    verificationResultHandle,
    chainId,
    sameChain,
    sameSigner,
  ]);

  const claimReward = useCallback(async () => {
    if (selectedPuzzleId === undefined) {
      return;
    }

    if (!cipherQuest.address || !ethersSigner) {
      return;
    }

    try {
      const thisCipherQuestContract = new ethers.Contract(
        cipherQuest.address,
        cipherQuest.abi,
        ethersSigner
      );

      setMessage("Claiming reward...");
      const tx = await thisCipherQuestContract.claimReward(selectedPuzzleId);
      await tx.wait();
      setMessage("Reward claimed successfully!");
      
      // Wait for chain state to update
      await new Promise((resolve) => setTimeout(resolve, 1000));
      
      // Refresh progress
      refreshPlayerProgress();
      
      // Reset verification state
      setVerificationResultHandle(undefined);
      setIsVerificationDecrypted(undefined);
      clearVerificationRef.current = undefined;
    } catch (e) {
      const errorMsg = e instanceof Error ? e.message : String(e);
      setMessage(`Claim reward failed! ${errorMsg}`);
    }
  }, [cipherQuest.address, cipherQuest.abi, ethersSigner, selectedPuzzleId, refreshPlayerProgress]);

  return {
    contractAddress: cipherQuest.address,
    isDeployed,
    hasChainIdInMapping: cipherQuest.hasChainIdInMapping,
    canSubmit,
    canGetVerification,
    canDecryptVerification,
    canRefresh,
    submitAnswer,
    getVerificationResult,
    decryptVerificationResult,
    refreshPuzzle,
    isDecrypting,
    isGettingVerification,
    isRefreshing,
    isSubmitting,
    message,
    totalPuzzles,
    selectedPuzzleId,
    setSelectedPuzzleId,
    puzzleQuestion,
    puzzleReward,
    verificationResultHandle,
    answerInput,
    setAnswerInput,
    puzzlesSolved,
    totalRewards,
    isVerificationDecrypted,
  };
};

