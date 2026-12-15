import { NextRequest } from "next/server";
import { proxyFastify } from "@/lib/bff-proxy";
import { resolveBackendPath } from "@/lib/api-mapping";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function POST(req: NextRequest) {
  return proxyFastify(req, resolveBackendPath("/api/support", "POST"), "user");
}
