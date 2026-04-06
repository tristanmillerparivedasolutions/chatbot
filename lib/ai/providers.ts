import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { customProvider } from "ai";
import type { ProviderV3 } from "@ai-sdk/provider";
import { isTestEnvironment } from "../constants";
import { titleModel } from "./models";

const openAICompatibleProvider = createOpenAICompatible({
  name: "openai",
  apiKey: process.env.OPENAI_COMPAT_API_KEY,
  baseURL: process.env.OPENAI_COMPAT_BASE_URL ?? "http://127.0.0.1:8080/v1",
});

const LOCAL_PROVIDER_ID = process.env.OPENAI_COMPAT_PROVIDER_ID ?? "local";

function getBackendModelId(modelId: string) {
  const prefix = `${LOCAL_PROVIDER_ID}/`;
  return modelId.startsWith(prefix) ? modelId.slice(prefix.length) : modelId;
}

const localProvider = customProvider({
  languageModels: {
    [titleModel.id]: openAICompatibleProvider.languageModel(
      titleModel.backendModelId
    ),
  },
  fallbackProvider: {
    specificationVersion: "v3",
    languageModel(modelId: string) {
      return openAICompatibleProvider.languageModel(getBackendModelId(modelId));
    },
    embeddingModel(modelId: string) {
      return openAICompatibleProvider.embeddingModel(getBackendModelId(modelId));
    },
    imageModel(modelId: string) {
      return openAICompatibleProvider.imageModel(getBackendModelId(modelId));
    },
  } satisfies ProviderV3,
});

export const myProvider = isTestEnvironment
  ? (() => {
      const { chatModel, titleModel } = require("./models.mock");
      return customProvider({
        languageModels: {
          "chat-model": chatModel,
          "title-model": titleModel,
        },
      });
    })()
  : localProvider;

export function getLanguageModel(modelId: string) {
  return myProvider.languageModel(modelId);
}

export function getTitleModel() {
  if (isTestEnvironment) {
    return myProvider.languageModel("title-model");
  }

  return myProvider.languageModel(titleModel.id);
}
