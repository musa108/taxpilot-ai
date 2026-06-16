import { getRelevantMemories, storeMemory } from "./memory";
import { prisma } from "./db";

export interface AgentResponse {
  reply: string;
  detectedMemories: Array<{ key: string; value: string; importance: number }>;
  workflowCreated?: { id: string; actionType: string; status: string };
}

/**
 * Main tax compliance assistant logic.
 * Parses user input, detects context to save to memory, runs real or mock LLM queries,
 * and handles custom actions (like triggering approval workflows).
 */
export async function runTaxAgent(
  userId: string,
  userMessage: string,
  config?: { provider?: string; apiKey?: string }
): Promise<AgentResponse> {
  const lowercaseMessage = userMessage.toLowerCase();
  const detectedMemories: Array<{ key: string; value: string; importance: number }> = [];
  let workflowCreated: { id: string; actionType: string; status: string } | undefined;

  // --- 1. MEMORY DETECTION (Learning from User in Real-Time) ---
  
  // State detection
  if (lowercaseMessage.includes("in lagos") || lowercaseMessage.includes("lagos state")) {
    detectedMemories.push({ key: "state", value: "Lagos", importance: 5 });
  } else if (lowercaseMessage.includes("in kano") || lowercaseMessage.includes("kano state")) {
    detectedMemories.push({ key: "state", value: "Kano", importance: 5 });
  } else if (lowercaseMessage.includes("in abuja") || lowercaseMessage.includes("fct abuja") || lowercaseMessage.includes("in fct")) {
    detectedMemories.push({ key: "state", value: "Abuja (FCT)", importance: 5 });
  } else if (lowercaseMessage.includes("in ibadan") || lowercaseMessage.includes("oyo state")) {
    detectedMemories.push({ key: "state", value: "Oyo", importance: 5 });
  }

  // Business Type & Industry detection
  if (lowercaseMessage.includes("bakery") || lowercaseMessage.includes("baking")) {
    detectedMemories.push({ key: "businessType", value: "Bakery / Food Retail", importance: 4 });
    detectedMemories.push({ key: "industry", value: "Food & Beverage", importance: 4 });
  } else if (lowercaseMessage.includes("restaurant") || lowercaseMessage.includes("cafe") || lowercaseMessage.includes("eatery")) {
    detectedMemories.push({ key: "businessType", value: "Restaurant", importance: 4 });
    detectedMemories.push({ key: "industry", value: "Hospitality / F&B", importance: 4 });
  } else if (lowercaseMessage.includes("software") || lowercaseMessage.includes("tech company") || lowercaseMessage.includes("it consulting") || lowercaseMessage.includes("consulting firm")) {
    detectedMemories.push({ key: "businessType", value: "IT Consulting / Tech Startup", importance: 4 });
    detectedMemories.push({ key: "industry", value: "Technology", importance: 4 });
  } else if (lowercaseMessage.includes("retail") || lowercaseMessage.includes("shop") || lowercaseMessage.includes("boutique")) {
    detectedMemories.push({ key: "businessType", value: "Retail Store", importance: 3 });
    detectedMemories.push({ key: "industry", value: "Retail / E-commerce", importance: 3 });
  } else if (lowercaseMessage.includes("manufacturer") || lowercaseMessage.includes("factory")) {
    detectedMemories.push({ key: "businessType", value: "Manufacturing Plant", importance: 5 });
    detectedMemories.push({ key: "industry", value: "Manufacturing", importance: 5 });
  }

  // CAC registration or TIN detection
  const cacMatch = userMessage.match(/rc\s*[:#-]?\s*(\d{5,8})/i);
  if (cacMatch) {
    detectedMemories.push({ key: "cacNumber", value: `RC ${cacMatch[1]}`, importance: 5 });
  }
  const tinMatch = userMessage.match(/tin\s*[:#-]?\s*(\d{8}-\d{4}|\d{8,12})/i);
  if (tinMatch) {
    detectedMemories.push({ key: "tin", value: tinMatch[1], importance: 5 });
  }

  // Turnover or business size
  if (lowercaseMessage.includes("turnover") || lowercaseMessage.includes("revenue") || lowercaseMessage.includes("make about")) {
    const amountMatch = userMessage.match(/(?:ngn|naira|n|\u20A6)?\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(million|m|billion|b)?/i);
    if (amountMatch) {
      let numericVal = parseFloat(amountMatch[1].replace(/,/g, ""));
      if (amountMatch[2]?.toLowerCase().startsWith("m")) numericVal *= 1000000;
      if (amountMatch[2]?.toLowerCase().startsWith("b")) numericVal *= 1000000000;
      
      let companySize = "Small Company (< N25m turnover)";
      if (numericVal >= 25000000 && numericVal <= 100000000) {
        companySize = "Medium Company (N25m - N100m turnover)";
      } else if (numericVal > 100000000) {
        companySize = "Large Company (> N100m turnover)";
      }
      
      detectedMemories.push({ key: "annualTurnover", value: `NGN ${numericVal.toLocaleString("en-NG")}`, importance: 4 });
      detectedMemories.push({ key: "companySizeCategory", value: companySize, importance: 4 });
    }
  }

  // Save detected memories to the DB
  for (const item of detectedMemories) {
    await storeMemory(userId, item.key, item.value, item.importance);
    // Update user's business profile details where applicable
    if (item.key === "state" || item.key === "businessType" || item.key === "industry") {
      const existingProfile = await prisma.businessProfile.findUnique({ where: { userId } });
      if (existingProfile) {
        await prisma.businessProfile.update({
          where: { userId },
          data: {
            state: item.key === "state" ? item.value : existingProfile.state,
            businessType: item.key === "businessType" ? item.value : existingProfile.businessType,
            industry: item.key === "industry" ? item.value : existingProfile.industry,
          },
        });
      }
    }
  }

  // --- 2. MEMORY RETRIEVAL (Gathering context) ---
  const relevantMemories = await getRelevantMemories(userId, userMessage);
  const memoryContext = relevantMemories.map((m) => `${m.key}: ${m.value}`).join(", ");

  // Extract variables for template customization
  const profileState = relevantMemories.find((m) => m.key === "state")?.value || "Lagos";
  const profileBiz = relevantMemories.find((m) => m.key === "businessType")?.value || "SME Retailer";
  const companySize = relevantMemories.find((m) => m.key === "companySizeCategory")?.value || "Small Company (< N25m turnover)";

  // --- 3. DRAFTING ACTION & WORKFLOW CREATION ---
  let workflowTriggered = false;
  let draftResponseLetter = "";

  if (lowercaseMessage.includes("draft") || lowercaseMessage.includes("reply") || lowercaseMessage.includes("write an objection")) {
    workflowTriggered = true;
    
    let taxAuthorityName = "FIRS";
    const noticeRef = "FIRS/AUDIT/2025/11";
    let disputeReason = "discrepancies in withholding tax credits and payroll returns";
    
    if (profileState.toLowerCase().includes("lagos")) {
      taxAuthorityName = "LIRS";
      disputeReason = "incorrect staff PAYE assessments and duplication of tax headers";
    }

    draftResponseLetter = `
THE TAX CONTROLLER,
${taxAuthorityName.toUpperCase()} INTERNAL REVENUE DIVISION,
${profileState.toUpperCase()} DISTRICT OFFICE.

Dear Sir/Ma,

LETTER OF INTENT TO OBJECT: TAX ASSESSMENT NOTICE - REF ${noticeRef}

We write on behalf of our business, registered as a ${profileBiz} in ${profileState} State, to formally acknowledge receipt of the assessment notice dated ${new Date().toLocaleDateString("en-NG")}.

We hereby state our objection to the assessed liability of NGN 1,650,000.00 due to ${disputeReason}. Specifically, on the following grounds:
1. Double-counting of computed staff salaries under Personal Income Tax headers.
2. Incomplete integration of withholding tax (WHT) credit notes already remitted.

We request a reconciliation meeting to present our bank statements, tax receipts, and payment schedules for verification.

Yours faithfully,
Taxpayer Compliance Officer
${profileBiz} Ltd.
    `.trim();

    // Create the workflow in DB
    const newWorkflow = await prisma.workflow.create({
      data: {
        userId,
        status: "PENDING_APPROVAL",
        actionType: "NOTICE_RESPONSE",
        stepIndex: 1,
        approvalRequired: true,
        data: JSON.stringify({
          letterDraft: draftResponseLetter,
          taxAuthority: taxAuthorityName,
          reference: noticeRef,
          amountDisputed: 1650000,
        }),
      },
    });

    workflowCreated = {
      id: newWorkflow.id,
      actionType: newWorkflow.actionType,
      status: newWorkflow.status,
    };

    await prisma.auditLog.create({
      data: {
        userId,
        action: "WORKFLOW_CREATED",
        details: `Created response draft workflow ${newWorkflow.id} targeting ${taxAuthorityName}`,
      },
    });
  }

  // --- 4. EXECUTE AI QUERY (Real LLM or Heuristic Agent) ---
  let reply = "";

  if (config?.apiKey && config?.provider) {
    try {
      const systemPrompt = `You are TaxPilot AI, an autonomous tax compliance assistant for Nigerian taxpayers.
User details from memory: ${memoryContext || "None loaded"}.
You must answer tax questions according to Nigerian tax laws (FIRS, LIRS, PITA, CITA, VAT).
Current local time: ${new Date().toLocaleString()}.`;

      const endpoint =
        config.provider === "openai"
          ? "https://api.openai.com/v1/chat/completions"
          : "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions"; // Qwen Cloud DashScope (international)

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
            { role: "user", content: userMessage },
          ],
        }),
      });

      if (res.ok) {
        const data = await res.json();
        reply = data.choices[0].message.content;
      } else {
        throw new Error(`API error: ${res.statusText}`);
      }
    } catch (err) {
      console.warn("Real LLM call failed, falling back to TaxPilot heuristic engine:", err);
    }
  }

  // Heuristic Engine fallback (or default if no API keys)
  if (!reply) {
    // Generate context-aware reply based on memory and message intent
    let intro = `Hello! Based on what I know about your profile (${profileBiz} in ${profileState}), here is my guidance:`;
    if (!memoryContext) {
      intro = `Hello! I'm TaxPilot AI, your Nigerian tax compliance assistant. Let's get started.`;
    }

    if (workflowTriggered) {
      reply = `${intro}
      
I've successfully generated a response letter to dispute the tax assessment. 

Since this requires **Human-in-the-Loop approval**, I have created a compliance workflow for you. 

Go to the **Workflows panel** on your dashboard to review, edit, or approve the drafted response. Once approved, we can finalize the filing draft.
      
Here is a preview of the drafted objection:
\`\`\`text
${draftResponseLetter.substring(0, 250)}...
[Full draft loaded in Workflows tab]
\`\`\``;
    } else if (lowercaseMessage.includes("vat") || lowercaseMessage.includes("value added")) {
      reply = `${intro}
      
In Nigeria, **Value Added Tax (VAT)** is charged at a flat rate of **7.5%** on all taxable goods and services.
- **Filing Deadline:** VAT returns must be filed on or before the **21st day** of the month following the transaction month.
- **CAC Registration:** Since you operate a business, ensure you file through the FIRS **Taxpromax** portal.
- **Exemptions:** Basic food items, medical products, and educational materials are exempt from VAT. 

Let me know if you would like me to set up a VAT calculation tracker.`;
    } else if (lowercaseMessage.includes("cit") || lowercaseMessage.includes("company income")) {
      reply = `${intro}
      
Under the Nigerian Finance Act, **Company Income Tax (CIT)** rates depend on your company size:
1. **Small Companies** (Turnover under NGN 25 million): **0% CIT rate** (exempt, but must still file tax returns).
2. **Medium Companies** (Turnover NGN 25m - NGN 100m): **20% CIT rate**.
3. **Large Companies** (Turnover over NGN 100m): **30% CIT rate**.

Your current registered turnover profile is: **${companySize}**. Therefore, your applicable rate bracket is based on this classification. CIT filings are due within 6 months of your financial year-end.`;
    } else if (lowercaseMessage.includes("paye") || lowercaseMessage.includes("lirs") || lowercaseMessage.includes("salary") || lowercaseMessage.includes("personal income")) {
      const stateNotice = profileState.toLowerCase().includes("lagos")
        ? "Since you're in Lagos, PAYE tax is remitted to the **LIRS (Lagos State Internal Revenue Service)**."
        : `Since you're registered in ${profileState}, Personal Income Tax is remitted to the **${profileState} State Internal Revenue Service**.`;

      reply = `${intro}
      
${stateNotice}
- **Remittance Deadline:** Employers must remit PAYE tax deducted from employees' salaries within **10 days** of the end of each month (i.e. by the 10th of the following month).
- **Tax Rates:** PIT uses a progressive scale from **7% to 24%** of taxable income.
- **Annual Returns:** Every individual must file an annual tax return (Form A) by **March 31st** of every year.

Would you like me to generate a PAYE calculator draft?`;
    } else if (lowercaseMessage.includes("hello") || lowercaseMessage.includes("hi") || lowercaseMessage.includes("who are you")) {
      reply = `Hello there! I am **TaxPilot AI**, your autonomous tax compliance copilot.

I can help you:
1. **Understand tax obligations** (VAT at 7.5%, CIT, PAYE, WHT).
2. **Upload & parse tax assessments** (like LIRS or FIRS audit notices).
3. **Draft response letters** & objections to tax notices.
4. **Manage local user memory** (I will remember details you share to tailor my answers).

What aspect of your tax compliance can I assist you with today?`;
    } else {
      reply = `${intro}
      
I've noted your query regarding tax compliance. 

Under Nigerian tax laws, corporate taxes (CIT/VAT/WHT) are administered by the **FIRS**, while individual/PAYE taxes are handled by your state's internal revenue service (e.g. **LIRS** in Lagos).

Let me know if you would like me to:
- Compute potential liabilities.
- Classify a tax notice (just drag/drop it in the Document Center).
- Review or draft compliance documents for you.`;
    }
  }

  return {
    reply,
    detectedMemories,
    workflowCreated,
  };
}
