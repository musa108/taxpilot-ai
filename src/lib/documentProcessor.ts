export interface ExtractedNotice {
  documentType: string;
  taxAuthority: string;
  taxType: string;
  year: number;
  amount: number;
  penalty: number;
  totalDue: number;
  deadline: string; // ISO date string or formatted date
  tin: string;
  actionRequired: string;
  extractedText: string;
}

/**
 * Parses real text extracted from an uploaded document using smart heuristics (regex, keywords)
 * tailored for FIRS, LIRS, CIT, PAYE, and VAT notices.
 */
export function parseNoticeHeuristics(text: string, fileName: string): ExtractedNotice {
  const textLower = text.toLowerCase();
  const searchStr = `${fileName.toLowerCase()} ${textLower}`;

  let taxAuthority = "FIRS (Federal Inland Revenue Service)";
  let documentType = "Tax Notice / Demand Letter";
  let taxType = "Company Income Tax (CIT)";
  let year = new Date().getFullYear() - 1;
  let amount = 100000;
  let penalty = 10000;
  let tin = "23894711-0001";
  let actionRequired = "Please review the document details and file an objection or make payment.";
  let deadline = "";

  // 1. Tax Authority detection
  if (searchStr.includes("lirs") || searchStr.includes("lagos state internal") || searchStr.includes("lagos internal")) {
    taxAuthority = "LIRS (Lagos State Internal Revenue Service)";
  } else if (searchStr.includes("firs") || searchStr.includes("federal inland revenue")) {
    taxAuthority = "FIRS (Federal Inland Revenue Service)";
  }

  // 2. Tax Type detection
  if (searchStr.includes("vat") || searchStr.includes("value added")) {
    taxType = "Value Added Tax (VAT)";
    documentType = "VAT Assessment notice";
  } else if (searchStr.includes("paye") || searchStr.includes("pay-as-you-earn") || searchStr.includes("personal income") || searchStr.includes("pit")) {
    taxType = "Personal Income Tax / PAYE";
    documentType = "LIRS PAYE Demand notice";
  } else if (searchStr.includes("wht") || searchStr.includes("withholding")) {
    taxType = "Withholding Tax (WHT)";
    documentType = "WHT Demand Notice";
  } else if (searchStr.includes("cit") || searchStr.includes("company income")) {
    taxType = "Company Income Tax (CIT)";
    documentType = "CIT Assessment Notice";
  }

  // 3. Year detection (looks for a 4-digit year preceding/following text)
  const yearMatch = text.match(/\b(20\d{2})\b/);
  if (yearMatch) {
    year = parseInt(yearMatch[1], 10);
  }

  // 4. TIN detection (looks for standard Nigerian taxpayer ID patterns)
  const tinMatch = text.match(/\b(\d{8}-\d{4}|\d{10}|T-\d{8})\b/i);
  if (tinMatch) {
    tin = tinMatch[1];
  }

  // 5. Amount detection using regex (captures large numbers and parses them)
  const amountRegex = /(?:ngn|naira|n|\u20A6|\$)?\s*(\d{1,3}(?:,\d{3})+(?:\.\d{2})?|\d{5,10}(?:\.\d{2})?)/gi;
  const amounts: number[] = [];
  let match;
  while ((match = amountRegex.exec(text)) !== null) {
    const parsedAmount = parseFloat(match[1].replace(/,/g, ""));
    if (!isNaN(parsedAmount) && parsedAmount > 1000) {
      amounts.push(parsedAmount);
    }
  }

  if (amounts.length > 0) {
    // Rank amounts. The largest is typically the total due. The next largest is the principal.
    amounts.sort((a, b) => b - a);
    if (amounts.length >= 2) {
      amount = amounts[1];
      penalty = amounts[0] - amounts[1];
    } else {
      amount = amounts[0];
      penalty = Math.round(amount * 0.1); // default 10% penalty estimate
    }
  }

  const totalDue = amount + penalty;

  // 6. Action Required
  if (taxAuthority.includes("LIRS")) {
    actionRequired = "Submit staff salary schedules, PAYE remittance receipts, and file objections within 14 days.";
  } else {
    actionRequired = "File a written response disputing the assessment, or pay the total liabilities within 21 days.";
  }

  // 7. Deadline
  const deadlineMatch = text.match(/(?:deadline|due|by|before)\s+(?:date\s+)?(?:is\s+)?([a-zA-Z]+\s+\d{1,2},\s+\d{4}|\d{1,2}\s+[a-zA-Z]+,\s+\d{4}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})/i);
  if (deadlineMatch) {
    deadline = deadlineMatch[1];
  } else {
    const deadlineDate = new Date();
    deadlineDate.setDate(deadlineDate.getDate() + (taxAuthority.includes("LIRS") ? 14 : 21));
    deadline = deadlineDate.toLocaleDateString("en-NG", { year: "numeric", month: "long", day: "numeric" });
  }

  return {
    documentType,
    taxAuthority,
    taxType,
    year,
    amount,
    penalty,
    totalDue,
    deadline,
    tin,
    actionRequired,
    extractedText: text,
  };
}

/**
 * Contacts the configured LLM endpoint (OpenAI or Qwen API) to parse text dynamically.
 */
export async function parseNoticeWithLLM(
  text: string,
  config: { provider: string; apiKey: string }
): Promise<ExtractedNotice> {
  const systemPrompt = `You are an expert tax notice analyzer for Nigerian taxation. 
Extract key fields from the tax notice text and return ONLY a valid JSON object matching this schema:
{
  "documentType": "string (e.g. FIRS Direct Assessment Notice)",
  "taxAuthority": "string (e.g. FIRS or LIRS)",
  "taxType": "string (e.g. Company Income Tax (CIT) or VAT)",
  "year": 2024,
  "amount": 1500000,
  "penalty": 150000,
  "totalDue": 1650000,
  "deadline": "string (due date formatted nicely, e.g. July 25, 2025)",
  "tin": "string (tax identification number if found, otherwise empty)",
  "actionRequired": "string (brief summary of what taxpayer must do next)"
}
Response must contain nothing but the JSON block. Do not include markdown tags other than the JSON itself.`;

  const endpoint =
    config.provider === "openai"
      ? "https://api.openai.com/v1/chat/completions"
      : "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions"; // Qwen Cloud DashScope (intl)

  const model = config.provider === "openai" ? "gpt-4o-mini" : "qwen-plus";

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Here is the tax notice text:\n\n${text}` },
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(`LLM Error: ${res.statusText}`);
  }

  const data = await res.json();
  let content = data.choices[0].message.content.trim();

  // Strip possible markdown fences
  if (content.startsWith("```json")) {
    content = content.replace(/^```json/, "").replace(/```$/, "").trim();
  } else if (content.startsWith("```")) {
    content = content.replace(/^```/, "").replace(/```$/, "").trim();
  }

  const parsed = JSON.parse(content);
  return {
    documentType: parsed.documentType || "Tax Notice",
    taxAuthority: parsed.taxAuthority || "FIRS",
    taxType: parsed.taxType || "Tax",
    year: parsed.year || new Date().getFullYear(),
    amount: parsed.amount || 0,
    penalty: parsed.penalty || 0,
    totalDue: parsed.totalDue || (parsed.amount || 0) + (parsed.penalty || 0),
    deadline: parsed.deadline || "Immediate",
    tin: parsed.tin || "",
    actionRequired: parsed.actionRequired || "Contact tax authority.",
    extractedText: text,
  };
}

/**
 * Main orchestrator for parsing real tax notices.
 */
export async function processTaxDocument(
  fileName: string,
  rawText: string,
  config?: { provider?: string; apiKey?: string }
): Promise<ExtractedNotice> {
  if (config?.apiKey && config?.provider) {
    try {
      return await parseNoticeWithLLM(rawText, {
        provider: config.provider,
        apiKey: config.apiKey,
      });
    } catch (err) {
      console.warn("LLM notice extraction failed. Falling back to heuristic parsing:", err);
    }
  }

  return parseNoticeHeuristics(rawText, fileName);
}

