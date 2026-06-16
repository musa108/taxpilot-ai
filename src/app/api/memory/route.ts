import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import jwt from "jsonwebtoken";
import { storeMemory } from "@/lib/memory";

const JWT_SECRET = process.env.JWT_SECRET || "taxpilot-super-secret-dev-key";

async function getUserIdFromRequest(request: Request): Promise<string | null> {
  const cookiesStr = request.headers.get("cookie") || "";
  const token = cookiesStr
    .split("; ")
    .find((row) => row.startsWith("taxpilot_session="))
    ?.split("=")[1];

  if (!token) return null;

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { userId: string };
    return decoded.userId;
  } catch (err) {
    return null;
  }
}

// GET all memories for active user
export async function GET(request: Request) {
  try {
    const userId = await getUserIdFromRequest(request);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const memories = await prisma.memory.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ success: true, memories });
  } catch (error) {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

// POST to create or update a memory manually
export async function POST(request: Request) {
  try {
    const userId = await getUserIdFromRequest(request);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { key, value, importanceScore } = await request.json();
    if (!key || !value) {
      return NextResponse.json({ error: "Key and Value are required" }, { status: 400 });
    }

    const importance = importanceScore ? parseInt(importanceScore) : 3;

    const memory = await storeMemory(userId, key, value, importance);

    // Update profile if state/industry/businessType changes manually
    if (key === "state" || key === "businessType" || key === "industry") {
      const profile = await prisma.businessProfile.findUnique({ where: { userId } });
      if (profile) {
        await prisma.businessProfile.update({
          where: { userId },
          data: {
            state: key === "state" ? value : profile.state,
            businessType: key === "businessType" ? value : profile.businessType,
            industry: key === "industry" ? value : profile.industry,
          },
        });
      }
    }

    return NextResponse.json({ success: true, memory });
  } catch (error) {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

// DELETE to forget a memory
export async function DELETE(request: Request) {
  try {
    const userId = await getUserIdFromRequest(request);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Memory ID is required" }, { status: 400 });
    }

    const targetMemory = await prisma.memory.findFirst({
      where: { id, userId },
    });

    if (!targetMemory) {
      return NextResponse.json({ error: "Memory not found" }, { status: 404 });
    }

    await prisma.memory.delete({
      where: { id },
    });

    // Audit Log
    await prisma.auditLog.create({
      data: {
        userId,
        action: "MANUAL_MEMORY_DELETED",
        details: `Deleted memory for [${targetMemory.key}]`,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
