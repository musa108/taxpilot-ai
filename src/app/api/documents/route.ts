import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { processTaxDocument } from "@/lib/documentProcessor";
import { uploadNoticeToAlibabaOSS } from "@/lib/alibabaCloud";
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
  } catch {
    return null;
  }
}

// GET all documents
export async function GET(request: Request) {
  try {
    const userId = await getUserIdFromRequest(request);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const documents = await prisma.document.findMany({
      where: { userId },
      orderBy: { uploadedAt: "desc" },
    });

    return NextResponse.json({ success: true, documents });
  } catch {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

// POST real file upload via multipart/form-data
export async function POST(request: Request) {
  try {
    const userId = await getUserIdFromRequest(request);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const fileName = file.name;
    const fileBuffer = Buffer.from(await file.arrayBuffer());
    let extractedText = "";

    // 1. Text extraction based on file extension
    const extension = fileName.split(".").pop()?.toLowerCase();
    if (extension === "pdf") {
      try {
        const pdf = require("pdf-parse");
        const pdfData = await pdf(fileBuffer);
        extractedText = pdfData.text || "";
      } catch (err) {
        console.error("Error parsing PDF file:", err);
        return NextResponse.json(
          { error: "Failed to parse PDF document. Ensure it is a text-based PDF." },
          { status: 422 }
        );
      }
    } else if (extension === "txt") {
      extractedText = fileBuffer.toString("utf-8");
    } else if (["png", "jpg", "jpeg"].includes(extension || "")) {
      // Fallback text hint for images or OCR failures
      extractedText = `[Image Document: ${fileName}]\nThis is a scanned tax notice file. The system detected name patterns but requires high-accuracy OCR or API settings for visual data extraction.`;
    } else {
      extractedText = fileBuffer.toString("utf-8");
    }

    if (!extractedText.trim()) {
      extractedText = `[Document: ${fileName}]\n(No text could be extracted from this document)`;
    }

    // 2. Retrieve settings config from memories if configured
    let llmConfig: { provider?: string; apiKey?: string } | undefined;
    const configMemory = await prisma.memory.findFirst({
      where: { userId, key: "llm_config" },
    });
    if (configMemory) {
      try {
        llmConfig = JSON.parse(configMemory.value);
      } catch {
        // ignore invalid JSON configs
      }
    }

    // Fall back to environment variable API keys if user has not saved settings
    if (!llmConfig?.apiKey || llmConfig?.provider === "mock") {
      if (process.env.QWEN_API_KEY) {
        llmConfig = { provider: "qwen", apiKey: process.env.QWEN_API_KEY };
      } else if (process.env.OPENAI_API_KEY) {
        llmConfig = { provider: "openai", apiKey: process.env.OPENAI_API_KEY };
      }
    }

    // 3. Process extracted text through our AI + heuristic parser pipeline
    const extracted = await processTaxDocument(fileName, extractedText, llmConfig);

    // 4. Save file to Alibaba Cloud OSS (with local fallback)
    const fileUrl = await uploadNoticeToAlibabaOSS(fileBuffer, fileName);

    // 5. Save document details in SQLite database
    const document = await prisma.document.create({
      data: {
        userId,
        fileName,
        fileUrl,
        documentType: extracted.documentType,
        fileContentText: extracted.extractedText,
        status: "Analyzed",
      },
    });

    // 6. Save key details as memories to the user profile
    await prisma.memory.create({
      data: {
        userId,
        key: `notice_ref_${document.id.substring(0, 4)}`,
        value: `Unresolved ${extracted.documentType} from ${extracted.taxAuthority} - Total Due: NGN ${extracted.totalDue.toLocaleString()} (Due: ${extracted.deadline})`,
        importanceScore: 4,
      },
    });

    // 7. Add Audit Log
    await prisma.auditLog.create({
      data: {
        userId,
        action: "UPLOAD_TAX_NOTICE",
        details: `Uploaded & parsed ${fileName} - Extracted ${extracted.taxAuthority} assessment of NGN ${extracted.totalDue.toLocaleString()}`,
      },
    });

    return NextResponse.json({
      success: true,
      document,
      extracted,
    });
  } catch (error) {
    console.error("Document API Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

// DELETE document
export async function DELETE(request: Request) {
  try {
    const userId = await getUserIdFromRequest(request);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Document ID is required" }, { status: 400 });
    }

    const document = await prisma.document.findFirst({
      where: { id, userId },
    });

    if (!document) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    await prisma.document.delete({
      where: { id },
    });

    // Audit Log
    await prisma.auditLog.create({
      data: {
        userId,
        action: "DELETE_DOCUMENT",
        details: `Deleted document ${document.fileName}`,
      },
    });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
