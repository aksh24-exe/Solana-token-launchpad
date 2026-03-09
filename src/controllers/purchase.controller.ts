import { Response } from "express";
import prisma from "../db/client";
import { AuthRequest } from "../middleware/auth";
import { computeStatus, getTotalPurchased } from "./launch.controller";

function calculateTieredCost(
  amount: number,
  tiers: { minAmount: number; maxAmount: number; pricePerToken: number }[],
  flatPrice: number
): number {
  if (!tiers || tiers.length === 0) return amount * flatPrice;

  const sorted = [...tiers].sort((a, b) => (a.maxAmount - a.minAmount) - (b.maxAmount - b.minAmount));
  let remaining = amount;
  let cost = 0;

  for (const tier of sorted) {
    if (remaining <= 0) break;
    const capacity = tier.maxAmount - tier.minAmount;
    const filled = Math.min(remaining, capacity);
    cost += filled * tier.pricePerToken;
    remaining -= filled;
  }

  if (remaining > 0) {
    cost += remaining * flatPrice;
  }

  return cost;
}

export async function createPurchase(req: AuthRequest, res: Response): Promise<void> {
  const launch = await prisma.launch.findUnique({
    where: { id: req.params.id },
    include: { tiers: true, whitelist: true },
  });
  if (!launch) {
    res.status(404).json({ error: "Launch not found" });
    return;
  }

  const totalPurchased = await getTotalPurchased(launch.id);
  const status = computeStatus(launch, totalPurchased);
  if (status !== "ACTIVE") {
    res.status(400).json({ error: `Launch is ${status}` });
    return;
  }

  const { walletAddress, amount, txSignature, referralCode } = req.body;
  if (!walletAddress || amount == null || !txSignature) {
    res.status(400).json({ error: "Missing fields" });
    return;
  }

  // Whitelist check
  if (launch.whitelist.length > 0) {
    const inWhitelist = launch.whitelist.some((e: { address: string }) => e.address === walletAddress);
    if (!inWhitelist) {
      res.status(400).json({ error: "Wallet not whitelisted" });
      return;
    }
  }

  // Sybil protection: sum purchases by userId across all wallets
  const userPurchases = await prisma.purchase.aggregate({
    where: { launchId: launch.id, userId: req.userId },
    _sum: { amount: true },
  });
  const userTotal = userPurchases._sum.amount ?? 0;
  if (userTotal + amount > launch.maxPerWallet) {
    res.status(400).json({ error: "Exceeds maxPerWallet" });
    return;
  }

  // Supply check
  if (totalPurchased + amount > launch.totalSupply) {
    res.status(400).json({ error: "Exceeds totalSupply" });
    return;
  }

  // Duplicate tx
  const dupTx = await prisma.purchase.findUnique({ where: { txSignature } });
  if (dupTx) {
    res.status(400).json({ error: "Duplicate txSignature" });
    return;
  }

  // Referral code
  let referralCodeId: string | undefined;
  let discountMultiplier = 1;
  if (referralCode) {
    const rc = await prisma.referralCode.findUnique({
      where: { launchId_code: { launchId: launch.id, code: referralCode } },
    });
    if (!rc || rc.usedCount >= rc.maxUses) {
      res.status(400).json({ error: "Invalid or exhausted referral code" });
      return;
    }
    referralCodeId = rc.id;
    discountMultiplier = 1 - rc.discountPercent / 100;
  }

  const baseCost = calculateTieredCost(amount, launch.tiers, launch.pricePerToken);
  const totalCost = baseCost * discountMultiplier;

  const purchase = await prisma.$transaction(async (tx: any) => {
    if (referralCodeId) {
      await tx.referralCode.update({
        where: { id: referralCodeId },
        data: { usedCount: { increment: 1 } },
      });
    }
    return tx.purchase.create({
      data: {
        launchId: launch.id,
        userId: req.userId!,
        walletAddress,
        amount,
        totalCost,
        txSignature,
        referralCodeId,
      },
    });
  });

  res.status(201).json(purchase);
}

export async function listPurchases(req: AuthRequest, res: Response): Promise<void> {
  const launch = await prisma.launch.findUnique({ where: { id: req.params.id } });
  if (!launch) {
    res.status(404).json({ error: "Launch not found" });
    return;
  }

  const isCreator = launch.creatorId === req.userId;
  const where = isCreator
    ? { launchId: req.params.id }
    : { launchId: req.params.id, userId: req.userId };

  const purchases = await prisma.purchase.findMany({ where });
  res.json({ purchases, total: purchases.length });
}
