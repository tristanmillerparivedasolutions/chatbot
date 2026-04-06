import {
  getAvailableModels,
  getCapabilities,
  isDemo,
} from "@/lib/ai/models";

export async function GET() {
  const headers = {
    "Cache-Control": "public, max-age=86400, s-maxage=86400",
  };

  const [curatedCapabilities, availableModels] = await Promise.all([
    getCapabilities(),
    getAvailableModels(),
  ]);

  return Response.json(
    { capabilities: curatedCapabilities, models: availableModels },
    { headers }
  );
}
