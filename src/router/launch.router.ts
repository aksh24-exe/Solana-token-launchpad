import { Router } from "express";
import { auth } from "../middleware/auth";
import { createLaunch, listLaunches, getLaunch, updateLaunch } from "../controllers/launch.controller";
import { addToWhitelist, getWhitelist, removeFromWhitelist } from "../controllers/whitelist.controller";
import { createReferral, listReferrals } from "../controllers/referral.controller";
import { createPurchase, listPurchases } from "../controllers/purchase.controller";
import { getVesting } from "../controllers/vesting.controller";

const router = Router();

// Launches
router.post("/", auth, createLaunch as any);
router.get("/", listLaunches);
router.get("/:id", getLaunch);
router.put("/:id", auth, updateLaunch as any);

// Whitelist
router.post("/:id/whitelist", auth, addToWhitelist as any);
router.get("/:id/whitelist", auth, getWhitelist as any);
router.delete("/:id/whitelist/:address", auth, removeFromWhitelist as any);

// Referrals
router.post("/:id/referrals", auth, createReferral as any);
router.get("/:id/referrals", auth, listReferrals as any);

// Purchases
router.post("/:id/purchase", auth, createPurchase as any);
router.get("/:id/purchases", auth, listPurchases as any);

// Vesting
router.get("/:id/vesting", auth, getVesting as any);

export default router;
