const LOCAL_PROVIDER_ID = process.env.OPENAI_COMPAT_PROVIDER_ID ?? "local";
const LOCAL_PROVIDER_NAME = process.env.OPENAI_COMPAT_PROVIDER_NAME ?? "Local";

function parseCsv(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function toAppModelId(modelId: string) {
  return `${LOCAL_PROVIDER_ID}/${modelId}`;
}

function createModelConfig(
  backendModelId: string,
  overrides?: Partial<Omit<ChatModel, "id" | "backendModelId" | "provider">>
): ChatModel {
  return {
    id: toAppModelId(backendModelId),
    backendModelId,
    name: overrides?.name ?? backendModelId,
    provider: LOCAL_PROVIDER_ID,
    description: overrides?.description ?? `Served by ${LOCAL_PROVIDER_NAME}`,
    reasoningEffort: overrides?.reasoningEffort,
  };
}

const configuredChatBackendModels = parseCsv(process.env.OPENAI_COMPAT_CHAT_MODELS);
const configuredToolModels = new Set(
  parseCsv(process.env.OPENAI_COMPAT_TOOL_MODELS).map(toAppModelId)
);
const configuredVisionModels = new Set(
  parseCsv(process.env.OPENAI_COMPAT_VISION_MODELS).map(toAppModelId)
);
const configuredReasoningModels = new Set(
  parseCsv(process.env.OPENAI_COMPAT_REASONING_MODELS).map(toAppModelId)
);

const defaultBackendModel =
  process.env.OPENAI_COMPAT_DEFAULT_CHAT_MODEL ??
  configuredChatBackendModels[0] ??
  "bedrock-agent";

const configuredTitleBackendModel =
  process.env.OPENAI_COMPAT_TITLE_MODEL ?? defaultBackendModel;

export const DEFAULT_CHAT_MODEL = toAppModelId(defaultBackendModel);

export type ModelCapabilities = {
  tools: boolean;
  vision: boolean;
  reasoning: boolean;
};

export type ChatModel = {
  id: string;
  backendModelId: string;
  name: string;
  provider: string;
  description: string;
  reasoningEffort?: "none" | "minimal" | "low" | "medium" | "high";
};

export const titleModel: ChatModel = createModelConfig(configuredTitleBackendModel, {
  name: configuredTitleBackendModel,
  description: "Fast model for title generation",
});

export const chatModels: ChatModel[] = Array.from(
  new Set([defaultBackendModel, ...configuredChatBackendModels])
).map((backendModelId) => createModelConfig(backendModelId));

function getConfiguredCapabilities(modelId: string): ModelCapabilities {
  return {
    tools:
      configuredToolModels.size > 0 ? configuredToolModels.has(modelId) : false,
    vision:
      configuredVisionModels.size > 0 ? configuredVisionModels.has(modelId) : false,
    reasoning:
      configuredReasoningModels.size > 0
        ? configuredReasoningModels.has(modelId)
        : false,
  };
}

async function fetchRemoteModels(): Promise<ChatModel[]> {
  const baseURL =
    process.env.OPENAI_COMPAT_BASE_URL ?? "http://127.0.0.1:8080/v1";
  const apiKey = process.env.OPENAI_COMPAT_API_KEY;

  try {
    const res = await fetch(`${baseURL}/models`, {
      headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : undefined,
      cache: "no-store",
    });

    if (!res.ok) {
      return [];
    }

    const json = await res.json();
    const models = Array.isArray(json.data) ? json.data : [];

    return models
      .map((model: { id?: string }) => model.id?.trim())
      .filter((modelId: string | undefined): modelId is string => Boolean(modelId))
      .map((backendModelId: string) => createModelConfig(backendModelId));
  } catch {
    return [];
  }
}

export async function getCapabilities(): Promise<
  Record<string, ModelCapabilities>
> {
  const models = await getAvailableModels();

  return Object.fromEntries(
    models.map((model) => [model.id, getConfiguredCapabilities(model.id)])
  );
}

export const isDemo = process.env.IS_DEMO === "1";

export type GatewayModelWithCapabilities = ChatModel & {
  capabilities: ModelCapabilities;
};

export async function getAllGatewayModels(): Promise<
  GatewayModelWithCapabilities[]
> {
  const models = await fetchRemoteModels();

  return models.map((model) => ({
    ...model,
    capabilities: getConfiguredCapabilities(model.id),
  }));
}

export async function getAvailableModels(): Promise<ChatModel[]> {
  const remoteModels = await fetchRemoteModels();

  if (remoteModels.length > 0) {
    return remoteModels;
  }

  return chatModels;
}

export function getActiveModels(): ChatModel[] {
  return chatModels;
}

export const allowedModelIds = new Set(chatModels.map((m) => m.id));

export const modelsByProvider = chatModels.reduce(
  (acc, model) => {
    if (!acc[model.provider]) {
      acc[model.provider] = [];
    }
    acc[model.provider].push(model);
    return acc;
  },
  {} as Record<string, ChatModel[]>
);
