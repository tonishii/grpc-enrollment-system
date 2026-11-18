import { Router, type Request, type Response } from "express";
import { db } from "../db/index.js";
import { users } from "../db/schema.js";
import { eq } from "drizzle-orm";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { authenticateJWT, type AuthRequest, type AuthUser } from "../middleware/auth.js";

const router = Router();

router.post("/login", async (req: Request, res: Response) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required" });
  }

  try {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (!user) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const isValid = await bcrypt.compare(password, user.passwordHash);
    if (!isValid) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const payload: AuthUser = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role as "student" | "faculty",
    };

    const token = jwt.sign(payload, process.env.JWT_SECRET!, { expiresIn: "2h" });

    res.json({ token, user: payload });
  } catch (err) {
    console.error("[Auth Error]", err);
    res.status(500).json({ error: "Database error during login" });
  }
});

router.get("/me", authenticateJWT, (req: AuthRequest, res: Response) => {
  res.json({ user: req.user });
});

router.post("/logout", (_req: Request, res: Response) => {
  // MAKE SURE CLIENT DISCARDS TOKEN
  res.json({ message: "Logged out successfully" });
});

export default router;