import { Response } from "express";
import prisma from "../db/client";
import { AuthRequest } from "../middleware/auth";

export async function getVesting(req: AuthRequest, res: Response): Promise<void> {
  const { walletAddress } = req.query;
  if (!walletAddress) {
    res.status(400).json({ error: "Missing walletAddress" });
    return;
  }

  const launch = await prisma.launch.findUnique({
    where: { id: req.params.id },
    include: { vesting: true },
  });
  if (!launch) {
    res.status(404).json({ error: "Launch not found" });
    return;
  }

  const aggregate = await prisma.purchase.aggregate({
    where: { launchId: req.params.id, walletAddress: walletAddress as string },
    _sum: { amount: true },
  });
  const totalPurchased = aggregate._sum.amount ?? 0;

  if (!launch.vesting) {
    res.json({
      totalPurchased,
      tgeAmount: totalPurchased,
      cliffEndsAt: null,
      vestedAmount: 0,
      lockedAmount: 0,
      claimableAmount: totalPurchased,
    });
    return;
  }

  const { cliffDays, vestingDays, tgePercent } = launch.vesting;
  const tgeAmount = Math.floor((totalPurchased * tgePercent) / 100);
  const remainingAfterTge = totalPurchased - tgeAmount;

  const cliffEndsAt = new Date(launch.startsAt.getTime() + cliffDays * 24 * 60 * 60 * 1000);
  const vestingEndsAt = new Date(cliffEndsAt.getTime() + vestingDays * 24 * 60 * 60 * 1000);
  const now = new Date();

  let vestedAmount: number;
  if (now < cliffEndsAt) {
    vestedAmount = 0;
  } else if (now >= vestingEndsAt) {
    vestedAmount = remainingAfterTge;
  } else {
    const elapsed = now.getTime() - cliffEndsAt.getTime();
    const totalVestingMs = vestingDays * 24 * 60 * 60 * 1000;
    vestedAmount = Math.floor(remainingAfterTge * (elapsed / totalVestingMs));
  }

  const claimableAmount = tgeAmount + vestedAmount;
  const lockedAmount = totalPurchased - claimableAmount;

  res.json({ totalPurchased, tgeAmount, cliffEndsAt, vestedAmount, lockedAmount, claimableAmount });
}
