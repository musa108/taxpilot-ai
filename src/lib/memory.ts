import { prisma } from "./db";

export interface MemoryItem {
  id: string;
  userId: string;
  key: string;
  value: string;
  importanceScore: number;
  lastAccessed: Date;
  createdAt: Date;
}

/**
 * Searches and scores user memories relative to the input query.
 * Factors in keyword relevance, importance score, and recency.
 */
export async function getRelevantMemories(userId: string, query: string): Promise<MemoryItem[]> {
  try {
    const memories = await prisma.memory.findMany({
      where: { userId },
    });

    if (memories.length === 0) return [];

    const keywords = query
      .toLowerCase()
      .replace(/[^\w\s]/g, "")
      .split(/\s+/)
      .filter((w) => w.length > 2);

    const scored = await Promise.all(
      memories.map(async (memory) => {
        let score = 0;

        // Key match (high priority)
        const normalizedKey = memory.key.toLowerCase();
        if (query.toLowerCase().includes(normalizedKey)) {
          score += 15;
        }

        // Value match
        const normalizedValue = memory.value.toLowerCase();
        keywords.forEach((keyword) => {
          if (normalizedValue.includes(keyword)) {
            score += 5;
          }
          if (normalizedKey.includes(keyword)) {
            score += 8;
          }
        });

        // Add weight for importance (1 to 5)
        score += memory.importanceScore * 2;

        // Recency boost (decays over time)
        const hoursSinceAccessed = (Date.now() - new Date(memory.lastAccessed).getTime()) / (1000 * 60 * 60);
        const recencyBoost = Math.max(0, 10 - hoursSinceAccessed / 24); // max +10 points if accessed recently
        score += recencyBoost;

        return { memory, score };
      })
    );

    // Sort by score descending
    scored.sort((a, b) => b.score - a.score);

    // Take top 5 relevant memories
    const topScored = scored.slice(0, 5).map((item) => item.memory);

    // Update lastAccessed for retrieved memories to refresh their recency
    if (topScored.length > 0) {
      const now = new Date();
      await prisma.memory.updateMany({
        where: {
          id: { in: topScored.map((m) => m.id) },
        },
        data: {
          lastAccessed: now,
        },
      });
    }

    return topScored;
  } catch (error) {
    console.error("Error retrieving relevant memories:", error);
    return [];
  }
}

/**
 * Stores a key-value memory for the user.
 * If the number of memories exceeds 30, it forgets/deletes the lowest-scoring memories.
 */
export async function storeMemory(
  userId: string,
  key: string,
  value: string,
  importanceScore: number = 3
): Promise<MemoryItem> {
  // Normalize key
  const normalizedKey = key.trim();

  // Create or update
  const memory = await prisma.memory.upsert({
    where: {
      userId_key: {
        userId,
        key: normalizedKey,
      },
    },
    update: {
      value: value.trim(),
      importanceScore,
      lastAccessed: new Date(),
    },
    create: {
      userId,
      key: normalizedKey,
      value: value.trim(),
      importanceScore,
      lastAccessed: new Date(),
    },
  });

  // Log memory update
  await prisma.auditLog.create({
    data: {
      userId,
      action: "AI_MEMORY_UPDATED",
      details: `Saved memory [${normalizedKey}]: "${value.trim().substring(0, 50)}${value.length > 50 ? "..." : ""}" (Importance: ${importanceScore})`,
    },
  });

  // Trigger forgetting strategy if memory limit exceeded (cap at 25 for safe context sizing)
  const count = await prisma.memory.count({ where: { userId } });
  if (count > 25) {
    const allMemories = await prisma.memory.findMany({
      where: { userId },
      orderBy: [
        { importanceScore: "asc" },
        { lastAccessed: "asc" },
      ],
    });

    // Delete the oldest/least important items
    const toDeleteCount = count - 25;
    const toDelete = allMemories.slice(0, toDeleteCount);

    if (toDelete.length > 0) {
      await prisma.memory.deleteMany({
        where: {
          id: { in: toDelete.map((m) => m.id) },
        },
      });

      for (const m of toDelete) {
        await prisma.auditLog.create({
          data: {
            userId,
            action: "AI_MEMORY_FORGOTTEN",
            details: `Forgetting low-importance memory [${m.key}] to free context space`,
          },
        });
      }
    }
  }

  return memory;
}
