import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import jwt from "jsonwebtoken";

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

// GET all active and historical workflows for active user
export async function GET(request: Request) {
  try {
    const userId = await getUserIdFromRequest(request);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const workflows = await prisma.workflow.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ success: true, workflows });
  } catch (error) {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

// POST to update a workflow (e.g. Approve a letter or advance steps)
export async function POST(request: Request) {
  try {
    const userId = await getUserIdFromRequest(request);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { workflowId, action } = await request.json();
    if (!workflowId || !action) {
      return NextResponse.json({ error: "Workflow ID and Action are required" }, { status: 400 });
    }

    const workflow = await prisma.workflow.findFirst({
      where: { id: workflowId, userId },
    });

    if (!workflow) {
      return NextResponse.json({ error: "Workflow not found" }, { status: 404 });
    }

    let nextStatus = workflow.status;
    let nextStep = workflow.stepIndex;

    if (action === "approve") {
      nextStatus = "COMPLETED";
      nextStep = 2;

      // Log the human-in-the-loop action
      await prisma.auditLog.create({
        data: {
          userId,
          action: "APPROVE_RESPONSE_DRAFT",
          details: `Approved draft letter for response workflow: ${workflowId}`,
        },
      });

      // Insert another memory to record this completion
      await prisma.memory.create({
        data: {
          userId,
          key: `workflow_status_${workflowId.substring(0, 4)}`,
          value: `Objection letter response filed and sent. Outstanding tax assessment disputed.`,
          importanceScore: 3,
        },
      });
    } else if (action === "reject") {
      nextStatus = "DISMISSED";
      
      await prisma.auditLog.create({
        data: {
          userId,
          action: "REJECT_RESPONSE_DRAFT",
          details: `Rejected/Dismissed response draft workflow: ${workflowId}`,
        },
      });
    }

    const updatedWorkflow = await prisma.workflow.update({
      where: { id: workflowId },
      data: {
        status: nextStatus,
        stepIndex: nextStep,
      },
    });

    return NextResponse.json({
      success: true,
      workflow: updatedWorkflow,
    });
  } catch (error) {
    console.error("Workflow API Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

// DELETE a workflow
export async function DELETE(request: Request) {
  try {
    const userId = await getUserIdFromRequest(request);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Workflow ID is required" }, { status: 400 });
    }

    await prisma.workflow.delete({
      where: { id, userId },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
