import { CipherQuestDemo } from "@/components/CipherQuestDemo";

export default function Home() {
  return (
    <main className="min-h-screen bg-white">
      {/* Header Section */}
      {/* Gradient background with shadow for visual depth */}
      <div className="bg-gradient-to-r from-blue-600 via-blue-700 to-black py-12 shadow-xl">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center">
            <h1 className="text-5xl font-bold text-white mb-4 tracking-tight">
              🔐 CipherQuest
            </h1>
            <p className="text-xl text-blue-100 max-w-3xl mx-auto leading-relaxed">
              Challenge your mind with encrypted puzzles powered by Fully Homomorphic Encryption. 
              Your answers remain completely private throughout the verification process.
            </p>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-6 py-12">
        <CipherQuestDemo />
      </div>

      {/* Footer */}
      <footer className="bg-gray-50 border-t border-gray-100 py-8 mt-16">
        <div className="max-w-7xl mx-auto px-6 text-center">
          <p className="text-gray-600 text-sm">
            Powered by FHEVM Technology • Secure • Private • Decentralized
          </p>
        </div>
      </footer>
    </main>
  );
}

