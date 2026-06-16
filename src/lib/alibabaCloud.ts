// @ts-ignore
import OSS from "ali-oss";
import fs from "fs";
import path from "path";

// Alibaba Cloud Object Storage Service (OSS) Credentials
const OSS_REGION = process.env.ALIBABA_OSS_REGION || ""; // e.g. "oss-cn-hangzhou" or "oss-me-east-1"
const OSS_ACCESS_KEY_ID = process.env.ALIBABA_OSS_ACCESS_KEY_ID || "";
const OSS_ACCESS_KEY_SECRET = process.env.ALIBABA_OSS_ACCESS_KEY_SECRET || "";
const OSS_BUCKET = process.env.ALIBABA_OSS_BUCKET || "";

/**
 * Autopilot Helper to upload taxpayer notices to Alibaba Object Storage Service (OSS).
 * Demonstrates direct integration with Alibaba Cloud APIs for production file hosting.
 * Falls back to local directory hosting if credentials are empty.
 */
export async function uploadNoticeToAlibabaOSS(
  fileBuffer: Buffer,
  fileName: string
): Promise<string> {
  const safeName = `${Date.now()}-${fileName.replace(/[^a-zA-Z0-9.-]/g, "_")}`;

  // Check if Alibaba OSS credentials are fully configured
  if (OSS_REGION && OSS_ACCESS_KEY_ID && OSS_ACCESS_KEY_SECRET && OSS_BUCKET) {
    try {
      const client = new OSS({
        region: OSS_REGION,
        accessKeyId: OSS_ACCESS_KEY_ID,
        accessKeySecret: OSS_ACCESS_KEY_SECRET,
        bucket: OSS_BUCKET,
        secure: true, // Force HTTPS
      });

      // Upload binary file buffer directly to Alibaba OSS
      const result = await client.put(`taxpilot/notices/${safeName}`, fileBuffer);
      
      console.log(`[Alibaba Cloud OSS] Upload succeeded: ${result.name}`);
      return result.url; // Returns the public/private cloud storage URL
    } catch (err) {
      console.error("[Alibaba Cloud OSS] Error uploading, falling back to local storage:", err);
    }
  }

  // Fallback to local storage hosting on ECS disk
  const uploadDir = path.join(process.cwd(), "public", "uploads");
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  const localPath = path.join(uploadDir, safeName);
  fs.writeFileSync(localPath, fileBuffer);
  
  return `/uploads/${safeName}`;
}
