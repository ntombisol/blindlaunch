"use client";

import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import {
  Shield,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  ArrowRight,
  Wallet,
  Sparkles,
  CheckCircle2,
  Clock
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn, shortenAddress } from "@/lib/utils";

export default function Home() {
  const { publicKey, connected } = useWallet();
  const [activeStep, setActiveStep] = useState(0);
  const [bidAmount, setBidAmount] = useState("0.5");
  const [isEncrypting, setIsEncrypting] = useState(false);
  const [bidSubmitted, setBidSubmitted] = useState(false);
  const [stealthAddress, setStealthAddress] = useState("");

  const steps = [
    { id: 0, title: "Connect", icon: Wallet },
    { id: 1, title: "Encrypt Bid", icon: Lock },
    { id: 2, title: "Submit", icon: Shield },
    { id: 3, title: "Claim", icon: Unlock },
  ];

  const handleEncryptBid = async () => {
    setIsEncrypting(true);
    // Simulate encryption
    await new Promise(resolve => setTimeout(resolve, 1500));
    setIsEncrypting(false);
    setActiveStep(2);
  };

  const handleSubmitBid = async () => {
    // Simulate bid submission
    await new Promise(resolve => setTimeout(resolve, 1000));
    setBidSubmitted(true);
    // Generate mock stealth address
    setStealthAddress("St34LtH" + Math.random().toString(36).substring(2, 8).toUpperCase());
    setActiveStep(3);
  };

  return (
    <main className="min-h-screen">
      {/* Header */}
      <header className="border-b border-border/50 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center glow">
              <Shield className="w-5 h-5 text-primary" />
            </div>
            <span className="text-xl font-bold gradient-text">Blind Launch</span>
          </div>
          <WalletMultiButton className="!bg-primary !text-primary-foreground hover:!bg-primary/90 !rounded-lg !h-10 !px-4 !font-medium" />
        </div>
      </header>

      {/* Hero Section */}
      <section className="container mx-auto px-4 py-16 text-center">
        <div className="animate-fade-in-up">
          <h1 className="text-4xl md:text-6xl font-bold mb-4">
            <span className="gradient-text">Privacy-Preserving</span>
            <br />
            Token Launches
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-8">
            Fair token distribution where no one sees individual bids,
            creators see only aggregates, and claims are unlinkable.
          </p>
        </div>

        {/* Privacy Features */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-4xl mx-auto mb-12">
          <Card className="animate-fade-in-up" style={{ animationDelay: "0.1s" }}>
            <CardContent className="p-6 text-center">
              <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center mx-auto mb-4">
                <EyeOff className="w-6 h-6 text-primary" />
              </div>
              <h3 className="font-semibold mb-2">Encrypted Bids</h3>
              <p className="text-sm text-muted-foreground">
                Bid amounts hidden via Inco TEE encryption
              </p>
            </CardContent>
          </Card>
          <Card className="animate-fade-in-up" style={{ animationDelay: "0.2s" }}>
            <CardContent className="p-6 text-center">
              <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center mx-auto mb-4">
                <Eye className="w-6 h-6 text-primary" />
              </div>
              <h3 className="font-semibold mb-2">Aggregate Only</h3>
              <p className="text-sm text-muted-foreground">
                Creators see total committed, not individual bids
              </p>
            </CardContent>
          </Card>
          <Card className="animate-fade-in-up" style={{ animationDelay: "0.3s" }}>
            <CardContent className="p-6 text-center">
              <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center mx-auto mb-4">
                <Shield className="w-6 h-6 text-primary" />
              </div>
              <h3 className="font-semibold mb-2">Stealth Claims</h3>
              <p className="text-sm text-muted-foreground">
                Claim from fresh wallet unlinkable to bid
              </p>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Demo Section */}
      <section className="container mx-auto px-4 pb-16">
        <Card className="max-w-2xl mx-auto">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-primary" />
              Interactive Demo
            </CardTitle>
            <CardDescription>
              Experience the Blind Launch flow on Solana Devnet
            </CardDescription>
          </CardHeader>
          <CardContent>
            {/* Step Progress */}
            <div className="flex items-center justify-between mb-8">
              {steps.map((step, index) => (
                <div key={step.id} className="flex items-center">
                  <div
                    className={cn(
                      "w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300",
                      activeStep >= step.id
                        ? "bg-primary text-primary-foreground glow"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {activeStep > step.id ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : (
                      <step.icon className="w-5 h-5" />
                    )}
                  </div>
                  {index < steps.length - 1 && (
                    <div
                      className={cn(
                        "w-12 md:w-20 h-0.5 mx-2 transition-all duration-300",
                        activeStep > step.id ? "bg-primary" : "bg-muted"
                      )}
                    />
                  )}
                </div>
              ))}
            </div>

            {/* Step Content */}
            <div className="space-y-6">
              {!connected ? (
                <div className="text-center py-8">
                  <Wallet className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                  <p className="text-muted-foreground mb-4">
                    Connect your wallet to start the demo
                  </p>
                  <WalletMultiButton className="!bg-primary !text-primary-foreground hover:!bg-primary/90 !rounded-lg !h-12 !px-6 !font-medium mx-auto" />
                </div>
              ) : activeStep === 0 ? (
                <div className="text-center py-4">
                  <CheckCircle2 className="w-12 h-12 text-primary mx-auto mb-4" />
                  <p className="text-foreground mb-2">
                    Connected: <span className="font-mono text-primary">{shortenAddress(publicKey?.toString() || "", 6)}</span>
                  </p>
                  <Button onClick={() => setActiveStep(1)} className="mt-4">
                    Start Demo <ArrowRight className="w-4 h-4" />
                  </Button>
                </div>
              ) : activeStep === 1 ? (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="bid">Bid Amount (SOL)</Label>
                    <Input
                      id="bid"
                      type="number"
                      value={bidAmount}
                      onChange={(e) => setBidAmount(e.target.value)}
                      placeholder="0.5"
                      step="0.1"
                      min="0.1"
                    />
                  </div>
                  <div className="bg-muted/50 rounded-lg p-4 border border-border">
                    <p className="text-sm text-muted-foreground flex items-center gap-2">
                      <Lock className="w-4 h-4 text-primary" />
                      Your bid will be encrypted using Inco Lightning TEE.
                      No one can see your bid amount.
                    </p>
                  </div>
                  <Button
                    onClick={handleEncryptBid}
                    disabled={isEncrypting}
                    className="w-full"
                  >
                    {isEncrypting ? (
                      <>
                        <Clock className="w-4 h-4 animate-spin" />
                        Encrypting...
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4" />
                        Encrypt Bid
                      </>
                    )}
                  </Button>
                </div>
              ) : activeStep === 2 ? (
                <div className="space-y-4">
                  <div className="bg-card rounded-lg p-4 border border-primary/30">
                    <p className="text-sm font-medium mb-2 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-primary" />
                      Bid Encrypted Successfully
                    </p>
                    <div className="bg-muted/50 rounded p-2 font-mono text-xs text-muted-foreground overflow-hidden">
                      0x7f3e9a2b...{Math.random().toString(16).substring(2, 10)}
                    </div>
                  </div>
                  <div className="bg-muted/50 rounded-lg p-4 border border-border">
                    <p className="text-sm text-muted-foreground flex items-center gap-2">
                      <Shield className="w-4 h-4 text-primary" />
                      A stealth address will be generated for unlinkable claiming
                    </p>
                  </div>
                  <Button onClick={handleSubmitBid} className="w-full">
                    <Shield className="w-4 h-4" />
                    Submit Encrypted Bid
                  </Button>
                </div>
              ) : activeStep === 3 && bidSubmitted ? (
                <div className="space-y-4">
                  <div className="text-center py-4">
                    <div className="w-16 h-16 rounded-full bg-primary/20 flex items-center justify-center mx-auto mb-4 glow">
                      <CheckCircle2 className="w-8 h-8 text-primary" />
                    </div>
                    <h3 className="text-lg font-semibold mb-2">Bid Submitted!</h3>
                    <p className="text-sm text-muted-foreground mb-4">
                      Your encrypted bid is now on-chain
                    </p>
                  </div>

                  <div className="bg-card rounded-lg p-4 border border-primary/30 space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-muted-foreground">Original Wallet</span>
                      <span className="font-mono text-sm">{shortenAddress(publicKey?.toString() || "", 4)}</span>
                    </div>
                    <div className="border-t border-border my-2" />
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-muted-foreground">Stealth Address</span>
                      <span className="font-mono text-sm text-primary">{stealthAddress}...</span>
                    </div>
                  </div>

                  <div className="bg-primary/10 rounded-lg p-4 border border-primary/30">
                    <p className="text-sm flex items-start gap-2">
                      <Shield className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                      <span>
                        <strong className="text-primary">Privacy Guaranteed:</strong> When claiming,
                        you'll use a fresh wallet. On-chain analysis cannot link your bid wallet
                        to your claim wallet.
                      </span>
                    </p>
                  </div>

                  <Button
                    variant="secondary"
                    onClick={() => {
                      setActiveStep(0);
                      setBidSubmitted(false);
                      setBidAmount("0.5");
                    }}
                    className="w-full"
                  >
                    Try Again
                  </Button>
                </div>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/50 py-8">
        <div className="container mx-auto px-4 text-center text-sm text-muted-foreground">
          <p className="mb-2">
            Built by <span className="text-primary">Tonbi Studio</span> for Solana Hackathon 2025
          </p>
          <p>
            Program ID: <span className="font-mono text-xs">GniUzPXTAMA2xVnX7peYaWPtZ3iawT8RhvjWmhBtzD54</span>
          </p>
        </div>
      </footer>
    </main>
  );
}
