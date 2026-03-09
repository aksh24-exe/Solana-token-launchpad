import { Response } from "express";
import prisma from "../db/client";
import { AuthRequest } from "../middleware/auth";

export async function createReferral(req: AuthRequest, res: Response): Promise<void> {
  const launch = await prisma.launch.findUnique({ where: { id: req.params.id } });
  if (!launch) {
    res.status(404).json({ error: "Launch not found" });
    return;
  }
  if (launch.creatorId !== req.userId) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const { code, discountPercent, maxUses } = req.body;
  if (!code || discountPercent == null || maxUses == null) {
    res.status(400).json({ error: "Missing fields" });
    return;
  }
  const existing = await prisma.referralCode.findUnique({
    where: { launchId_code: { launchId: req.params.id, code } },
  });
  if (existing) {
    res.status(409).json({ error: "Duplicate referral code" });
    return;
  }
  const referral = await prisma.referralCode.create({
    data: { launchId: req.params.id, code, discountPercent, maxUses },
  });
  res.status(201).json({
    id: referral.id,
    code: referral.code,
    discountPercent: referral.discountPercent,
    maxUses: referral.maxUses,
    usedCount: 0,
  });
}

export async function listReferrals(req: AuthRequest, res: Response): Promise<void> {
  const launch = await prisma.launch.findUnique({ where: { id: req.params.id } });
  if (!launch) {
    res.status(404).json({ error: "Launch not found" });
    return;
  }
  if (launch.creatorId !== req.userId) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const codes = await prisma.referralCode.findMany({ where: { launchId: req.params.id } });
  res.json(codes.map((c: any) => ({ id: c.id, code: c.code, discountPercent: c.discountPercent, maxUses: c.maxUses, usedCount: c.usedCount })));
}
