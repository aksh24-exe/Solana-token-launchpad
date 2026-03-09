import { Response } from "express";
import prisma from "../db/client";
import { AuthRequest } from "../middleware/auth";

export async function addToWhitelist(req: AuthRequest, res: Response): Promise<void> {
  const launch = await prisma.launch.findUnique({ where: { id: req.params.id } });
  if (!launch) {
    res.status(404).json({ error: "Launch not found" });
    return;
  }
  if (launch.creatorId !== req.userId) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const { addresses } = req.body;
  if (!Array.isArray(addresses)) {
    res.status(400).json({ error: "addresses must be an array" });
    return;
  }
  let added = 0;
  for (const address of addresses) {
    try {
      await prisma.whitelistEntry.create({ data: { launchId: req.params.id, address } });
      added++;
    } catch {
      // duplicate — skip
    }
  }
  const total = await prisma.whitelistEntry.count({ where: { launchId: req.params.id } });
  res.json({ added, total });
}

export async function getWhitelist(req: AuthRequest, res: Response): Promise<void> {
  const launch = await prisma.launch.findUnique({ where: { id: req.params.id } });
  if (!launch) {
    res.status(404).json({ error: "Launch not found" });
    return;
  }
  if (launch.creatorId !== req.userId) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const entries = await prisma.whitelistEntry.findMany({ where: { launchId: req.params.id } });
  res.json({ addresses: entries.map((e: { address: string }) => e.address), total: entries.length });
}

export async function removeFromWhitelist(req: AuthRequest, res: Response): Promise<void> {
  const launch = await prisma.launch.findUnique({ where: { id: req.params.id } });
  if (!launch) {
    res.status(404).json({ error: "Launch not found" });
    return;
  }
  if (launch.creatorId !== req.userId) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const entry = await prisma.whitelistEntry.findUnique({
    where: { launchId_address: { launchId: req.params.id, address: req.params.address } },
  });
  if (!entry) {
    res.status(404).json({ error: "Address not found in whitelist" });
    return;
  }
  await prisma.whitelistEntry.delete({
    where: { launchId_address: { launchId: req.params.id, address: req.params.address } },
  });
  res.json({ removed: true });
}
