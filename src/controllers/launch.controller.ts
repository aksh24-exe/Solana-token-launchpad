import { Request, Response } from "express";
import prisma from "../db/client";
import { AuthRequest } from "../middleware/auth";

export const LAUNCH_INCLUDE = { tiers: true, vesting: true };

export function computeStatus(
  launch: { startsAt: Date; endsAt: Date; totalSupply: number },
  totalPurchased: number
): string {
  if (totalPurchased >= launch.totalSupply) return "SOLD_OUT";
  const now = new Date();
  if (now < launch.startsAt) return "UPCOMING";
  if (now > launch.endsAt) return "ENDED";
  return "ACTIVE";
}

export async function getTotalPurchased(launchId: string): Promise<number> {
  const result = await prisma.purchase.aggregate({
    where: { launchId },
    _sum: { amount: true },
  });
  return result._sum.amount ?? 0;
}

export async function launchWithStatus(launch: any) {
  const totalPurchased = await getTotalPurchased(launch.id);
  return { ...launch, status: computeStatus(launch, totalPurchased) };
}

export async function createLaunch(req: AuthRequest, res: Response): Promise<void> {
  const { name, symbol, totalSupply, pricePerToken, startsAt, endsAt, maxPerWallet, description, tiers, vesting } = req.body;
  if (!name || !symbol || totalSupply == null || pricePerToken == null || !startsAt || !endsAt || maxPerWallet == null) {
    res.status(400).json({ error: "Missing fields" });
    return;
  }
  const launch = await prisma.launch.create({
    data: {
      creatorId: req.userId!,
      name,
      symbol,
      totalSupply,
      pricePerToken,
      startsAt: new Date(startsAt),
      endsAt: new Date(endsAt),
      maxPerWallet,
      description,
      tiers: tiers
        ? { create: tiers.map((t: any) => ({ minAmount: t.minAmount, maxAmount: t.maxAmount, pricePerToken: t.pricePerToken })) }
        : undefined,
      vesting: vesting
        ? { create: { cliffDays: vesting.cliffDays, vestingDays: vesting.vestingDays, tgePercent: vesting.tgePercent } }
        : undefined,
    },
    include: LAUNCH_INCLUDE,
  });
  res.status(201).json(await launchWithStatus(launch));
}

export async function listLaunches(req: Request, res: Response): Promise<void> {
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.max(1, parseInt(req.query.limit as string) || 10);
  const statusFilter = req.query.status as string | undefined;

  const allLaunches = await prisma.launch.findMany({
    include: LAUNCH_INCLUDE,
    orderBy: { createdAt: "desc" },
  });

  const withStatus = await Promise.all(allLaunches.map((l: any) => launchWithStatus(l)));
  const filtered = statusFilter ? withStatus.filter((l) => l.status === statusFilter) : withStatus;

  const total = filtered.length;
  const launches = filtered.slice((page - 1) * limit, page * limit);

  res.json({ launches, total, page, limit });
}

export async function getLaunch(req: Request, res: Response): Promise<void> {
  const launch = await prisma.launch.findUnique({
    where: { id: req.params.id },
    include: LAUNCH_INCLUDE,
  });
  if (!launch) {
    res.status(404).json({ error: "Launch not found" });
    return;
  }
  res.json(await launchWithStatus(launch));
}

export async function updateLaunch(req: AuthRequest, res: Response): Promise<void> {
  const launch = await prisma.launch.findUnique({ where: { id: req.params.id } });
  if (!launch) {
    res.status(404).json({ error: "Launch not found" });
    return;
  }
  if (launch.creatorId !== req.userId) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const { name, symbol, totalSupply, pricePerToken, startsAt, endsAt, maxPerWallet, description } = req.body;
  const updated = await prisma.launch.update({
    where: { id: req.params.id },
    data: {
      ...(name !== undefined && { name }),
      ...(symbol !== undefined && { symbol }),
      ...(totalSupply !== undefined && { totalSupply }),
      ...(pricePerToken !== undefined && { pricePerToken }),
      ...(startsAt !== undefined && { startsAt: new Date(startsAt) }),
      ...(endsAt !== undefined && { endsAt: new Date(endsAt) }),
      ...(maxPerWallet !== undefined && { maxPerWallet }),
      ...(description !== undefined && { description }),
    },
    include: LAUNCH_INCLUDE,
  });
  res.json(await launchWithStatus(updated));
}
