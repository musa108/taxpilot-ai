import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { runTaxAgent } from "@/lib/agent";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "taxpilot-super-secret-dev-key";

// Helper to authenticate user from cookies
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

export async function POST(request: Request) {
  try {
    const userId = await getUserIdFromRequest(request);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { message } = await request.json();
    if (!message) {
      return NextResponse.json({ error: "Message is required" }, { status: 400 });
    }

    // Retrieve active AI config from memories if stored (e.g. key="llm_config")
    let config: { provider?: string; apiKey?: string } = {};
    const configMemory = await prisma.memory.findUnique({
      where: {
        userId_key: {
          userId,
          key: "llm_config",
        },
      },
    });

    if (configMemory) {
      try {
        config = JSON.parse(configMemory.value);
      } catch (e) {
        // invalid JSON, ignore
      }
    }

    // If no user-saved config, fall back to environment variable keys
    // This ensures Qwen works out of the box when QWEN_API_KEY is set in .env
    if (!config.apiKey || config.provider === "mock") {
      if (process.env.QWEN_API_KEY) {
        config = { provider: "qwen", apiKey: process.env.QWEN_API_KEY };
      } else if (process.env.OPENAI_API_KEY) {
        config = { provider: "openai", apiKey: process.env.OPENAI_API_KEY };
      }
    }

    // Run the agent
    const agentResult = await runTaxAgent(userId, message, config);


    // Save user query and agent reply in audit log or chat logs
    await prisma.auditLog.create({
      data: {
        userId,
        action: "CHAT_MESSAGE_SENT",
        details: `User: "${message.substring(0, 40)}..." | Agent: "${agentResult.reply.substring(0, 40)}..."`,
      },
    });

    return NextResponse.json({
      success: true,
      reply: agentResult.reply,
      detectedMemories: agentResult.detectedMemories,
      workflowCreated: agentResult.workflowCreated,
    });
  } catch (error) {
    console.error("Chat API Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

// GET handler to retrieve recent logs and current business memories for chat view
export async function GET(request: Request) {
  try {
    const userId = await getUserIdFromRequest(request);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const memories = await prisma.memory.findMany({
      where: { userId },
      orderBy: { lastAccessed: "desc" },
    });

    const auditLogs = await prisma.auditLog.findMany({
      where: { userId },
      orderBy: { timestamp: "desc" },
      take: 15,
    });

    return NextResponse.json({
      success: true,
      memories,
      auditLogs,
    });
  } catch (error) {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
