import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  parseModelSpec,
  resolveLanguageModel,
} from "@/lib/ai/assistant/models";
import { AIAPIError, NoAIKeyConfiguredError } from "@/lib/ai/errors";

beforeEach(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", "test-anthropic-key");
  vi.stubEnv("OPENAI_API_KEY", "test-openai-key");
  vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "test-google-key");
  vi.stubEnv("XAI_API_KEY", "test-xai-key");
  vi.stubEnv("LOCAL_AI_API_KEY", "");
  vi.stubEnv("LOCAL_AI_BASE_URL", "http://127.0.0.1:11434/v1");
  vi.stubEnv("ASSISTANT_CHAT_MODEL", "");
  vi.stubEnv("ASSISTANT_UTILITY_MODEL", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("parseModelSpec", () => {
  it("parses provider:modelId", () => {
    expect(parseModelSpec("anthropic:claude-sonnet-4-6")).toEqual({
      provider: "anthropic",
      modelId: "claude-sonnet-4-6",
    });
  });

  it("keeps colons inside the model id", () => {
    expect(parseModelSpec("openai:ft:gpt-5.1:org")).toEqual({
      provider: "openai",
      modelId: "ft:gpt-5.1:org",
    });
  });

  it.each(["", "claude-sonnet-4-6", "unknown:model", "anthropic:"])(
    "rejects %j",
    (spec) => {
      expect(() => parseModelSpec(spec)).toThrow(AIAPIError);
    }
  );
});

describe("resolveLanguageModel", () => {
  it.each([
    "anthropic:claude-sonnet-4-6",
    "openai:gpt-5.1",
    "google:gemini-3-flash",
    "xai:grok-4.7",
    "local:llama3.1",
  ])("resolves %s", (spec) => {
    const resolved = resolveLanguageModel(spec);
    expect(resolved.spec).toBe(spec);
    expect(resolved.model).toBeTruthy();
  });

  it("throws NoAIKeyConfiguredError when no key is available", () => {
    vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "");
    expect(() => resolveLanguageModel("google:gemini-3-flash")).toThrow(
      NoAIKeyConfiguredError
    );
  });

  it("reports where the key came from", () => {
    expect(resolveLanguageModel("anthropic:claude-sonnet-4-6").keySource).toBe(
      "server"
    );
    expect(
      resolveLanguageModel("anthropic:claude-sonnet-4-6", "sk-user").keySource
    ).toBe("user");
  });

  it("resolves a local model without an API key when a server URL is set", () => {
    vi.stubEnv("LOCAL_AI_API_KEY", "");
    const resolved = resolveLanguageModel("local:qwen2.5");
    expect(resolved.keySource).toBe("server");
    expect(resolved.model).toBeTruthy();
  });

  it("rejects a local model with no server URL", () => {
    vi.stubEnv("LOCAL_AI_BASE_URL", "");
    expect(() => resolveLanguageModel("local:llama3.1")).toThrow(
      NoAIKeyConfiguredError
    );
  });

  it("rejects a local URL with embedded credentials", () => {
    vi.stubEnv("LOCAL_AI_BASE_URL", "http://user:secret@127.0.0.1:11434/v1");
    expect(() => resolveLanguageModel("local:llama3.1")).toThrow(AIAPIError);
  });

  it("uses an explicit key even when the server has none", () => {
    vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "");
    const resolved = resolveLanguageModel("google:gemini-3-flash", "sk-user");
    expect(resolved.keySource).toBe("user");
    expect(resolved.model).toBeTruthy();
  });
});
