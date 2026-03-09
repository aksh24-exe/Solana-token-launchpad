import express, { Request, Response, NextFunction } from "express";
import "express-async-errors";
import authRouter from "./router/auth.router";
import launchRouter from "./router/launch.router";

const app = express();
app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/auth", authRouter);
app.use("/api/launches", launchRouter);

// Global error handler
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

app.listen(3000, () => {
  console.log("Server running on port 3000");
});
