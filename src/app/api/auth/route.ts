import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "taxpilot-super-secret-dev-key";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { action, name, email, password, businessType, industry, state } = body;

    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required" }, { status: 400 });
    }

    if (action === "register") {
      if (!name) {
        return NextResponse.json({ error: "Name is required for registration" }, { status: 400 });
      }

      // Check if user exists
      const existingUser = await prisma.user.findUnique({
        where: { email },
      });

      if (existingUser) {
        return NextResponse.json({ error: "User already exists with this email" }, { status: 400 });
      }

      // Hash password
      const hashedPassword = await bcrypt.hash(password, 10);

      // Create user with business profile
      const user = await prisma.user.create({
        data: {
          name,
          email,
          password: hashedPassword,
          businessProfile: {
            create: {
              businessType: businessType || "Individual Taxpayer",
              industry: industry || "General Retail",
              state: state || "Lagos",
            },
          },
        },
        include: {
          businessProfile: true,
        },
      });

      // Write default memory context based on profile
      await prisma.memory.createMany({
        data: [
          { userId: user.id, key: "businessType", value: user.businessProfile?.businessType || "Individual Taxpayer", importanceScore: 4 },
          { userId: user.id, key: "industry", value: user.businessProfile?.industry || "General Retail", importanceScore: 4 },
          { userId: user.id, key: "state", value: user.businessProfile?.state || "Lagos", importanceScore: 5 },
        ],
      });

      // Audit Log
      await prisma.auditLog.create({
        data: {
          userId: user.id,
          action: "USER_REGISTERED",
          details: `Registered as ${user.name} (${user.email})`,
        },
      });

      // Create JWT
      const token = jwt.sign({ userId: user.id, email: user.email, name: user.name }, JWT_SECRET, {
        expiresIn: "7d",
      });

      const response = NextResponse.json({
        success: true,
        user: { id: user.id, name: user.name, email: user.email, profile: user.businessProfile },
      });

      // Set cookie
      response.cookies.set("taxpilot_session", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 60 * 24 * 7, // 7 days
        path: "/",
      });

      return response;
    } 
    
    if (action === "login") {
      // Find user
      const user = await prisma.user.findUnique({
        where: { email },
        include: { businessProfile: true },
      });

      if (!user) {
        return NextResponse.json({ error: "Invalid email or password" }, { status: 400 });
      }

      // Verify password
      const isPasswordValid = await bcrypt.compare(password, user.password);
      if (!isPasswordValid) {
        return NextResponse.json({ error: "Invalid email or password" }, { status: 400 });
      }

      // Audit Log
      await prisma.auditLog.create({
        data: {
          userId: user.id,
          action: "USER_LOGIN",
          details: `User logged in`,
        },
      });

      // Create JWT
      const token = jwt.sign({ userId: user.id, email: user.email, name: user.name }, JWT_SECRET, {
        expiresIn: "7d",
      });

      const response = NextResponse.json({
        success: true,
        user: { id: user.id, name: user.name, email: user.email, profile: user.businessProfile },
      });

      // Set cookie
      response.cookies.set("taxpilot_session", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 60 * 24 * 7, // 7 days
        path: "/",
      });

      return response;
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    console.error("Auth API Error:", error);
    return NextResponse.json({ error: "An unexpected error occurred" }, { status: 500 });
  }
}

// GET handler to check session status
export async function GET(request: Request) {
  try {
    const cookiesStr = request.headers.get("cookie") || "";
    // Quick token parser from headers
    const token = cookiesStr
      .split("; ")
      .find((row) => row.startsWith("taxpilot_session="))
      ?.split("=")[1];

    if (!token) {
      return NextResponse.json({ authenticated: false }, { status: 401 });
    }

    const decoded = jwt.verify(token, JWT_SECRET) as { userId: string; email: string; name: string };
    
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      include: { businessProfile: true },
    });

    if (!user) {
      return NextResponse.json({ authenticated: false }, { status: 401 });
    }

    return NextResponse.json({
      authenticated: true,
      user: { id: user.id, name: user.name, email: user.email, profile: user.businessProfile },
    });
  } catch (err) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
}

// DELETE to logout
export async function DELETE() {
  const response = NextResponse.json({ success: true });
  response.cookies.set("taxpilot_session", "", {
    maxAge: -1,
    path: "/",
  });
  return response;
}
