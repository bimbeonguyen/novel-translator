"use client";

import { useState } from "react";
import { TranslationConfig } from "@/hooks/useTranslation";

interface TranslationConfigFormProps {
    config: TranslationConfig;
    onChange: (config: TranslationConfig) => void;
    disabled?: boolean;
}

// Platform presets with their API URLs
const PLATFORMS = [
    { id: "custom", name: "Custom", url: "" },
    { id: "302ai", name: "302.AI", url: "https://api.302.ai/v1" },
    { id: "openai", name: "OpenAI", url: "https://api.openai.com/v1" },
    { id: "gemini", name: "Google Gemini", url: "https://generativelanguage.googleapis.com/v1beta/openai/" },
    { id: "deepseek", name: "DeepSeek", url: "https://api.deepseek.com/v1" },
    { id: "dashscope", name: "阿里云百炼", url: "https://dashscope.aliyuncs.com/compatible-mode/v1" },
    { id: "volces", name: "火山引擎", url: "https://ark.cn-beijing.volces.com/api/v3" },
    { id: "siliconflow", name: "硅基流动", url: "https://api.siliconflow.cn/v1" },
    { id: "bigmodel", name: "智谱AI", url: "https://open.bigmodel.cn/api/paas/v4" },
    { id: "openrouter", name: "OpenRouter", url: "https://openrouter.ai/api/v1" },
    { id: "lmstudio", name: "LM Studio", url: "http://127.0.0.1:1234/v1" },
    { id: "ollama", name: "Ollama", url: "http://127.0.0.1:11434/v1" },
];

// Suggested models for each platform
const SUGGESTED_MODELS: Record<string, string[]> = {
    openai: ["gpt-4o", "gpt-4o-mini", "gpt-4-turbo", "gpt-3.5-turbo"],
    gemini: ["gemini-2.0-flash-exp", "gemini-1.5-pro", "gemini-1.5-flash"],
    deepseek: ["deepseek-chat", "deepseek-reasoner"],
    "302ai": ["gpt-4o", "claude-3-5-sonnet-latest", "gemini-2.0-flash-exp"],
    dashscope: ["qwen-max", "qwen-plus", "qwen-turbo"],
    bigmodel: ["glm-4-plus", "glm-4", "glm-4-flash"],
    openrouter: ["anthropic/claude-3.5-sonnet", "openai/gpt-4o", "google/gemini-pro"],
    siliconflow: ["deepseek-ai/DeepSeek-V3", "Qwen/Qwen2.5-72B-Instruct"],
};

const LANGUAGES = [
    { code: "Vietnamese", name: "Vietnamese (Tiếng Việt)" },
    { code: "Simplified Chinese", name: "Chinese (简体中文)" },
    { code: "English", name: "English" },
    { code: "Japanese", name: "Japanese (日本語)" },
    { code: "Korean", name: "Korean (한국어)" },
    { code: "French", name: "French (Français)" },
    { code: "German", name: "German (Deutsch)" },
    { code: "Spanish", name: "Spanish (Español)" },
    { code: "Portuguese", name: "Portuguese (Português)" },
    { code: "Russian", name: "Russian (Русский)" },
    { code: "Arabic", name: "Arabic (العربية)" },
    { code: "Thai", name: "Thai (ไทย)" },
    { code: "custom", name: "Custom..." },
];

export function TranslationConfigForm({ config, onChange, disabled }: TranslationConfigFormProps) {
    const [showApiKey, setShowApiKey] = useState(false);
    const [selectedPlatform, setSelectedPlatform] = useState(() => {
        // Find platform by URL
        const found = PLATFORMS.find((p) => p.url === config.baseUrl);
        return found?.id ?? "custom";
    });
    const [customLanguage, setCustomLanguage] = useState("");

    const handleChange = (field: keyof TranslationConfig, value: string | boolean) => {
        onChange({ ...config, [field]: value });
    };

    const handlePlatformChange = (platformId: string) => {
        setSelectedPlatform(platformId);
        const platform = PLATFORMS.find((p) => p.id === platformId);
        if (platform && platformId !== "custom") {
            handleChange("baseUrl", platform.url);
        }
    };

    const handleLanguageChange = (langCode: string) => {
        if (langCode === "custom") {
            // Don't update yet, wait for custom input
        } else {
            handleChange("targetLanguage", langCode);
        }
    };

    const suggestedModels = SUGGESTED_MODELS[selectedPlatform] ?? [];

    return (
        <div className="space-y-4">
            {/* Platform Selection */}
            <div>
                <label className="block text-sm text-slate-400 mb-2">
                    <span className="flex items-center gap-2">
                        <span>🌐</span> Platform
                    </span>
                </label>
                <select
                    value={selectedPlatform}
                    onChange={(e) => handlePlatformChange(e.target.value)}
                    disabled={disabled}
                    className="w-full bg-slate-800 border border-slate-600 rounded-lg p-3 text-white focus:outline-none focus:border-blue-500 disabled:opacity-50"
                >
                    {PLATFORMS.map((platform) => (
                        <option key={platform.id} value={platform.id}>
                            {platform.name}
                        </option>
                    ))}
                </select>
            </div>

            {/* Base URL - shown for custom or editable for all */}
            <div>
                <label className="block text-sm text-slate-400 mb-2">
                    API Base URL
                    {selectedPlatform !== "custom" && (
                        <span className="text-slate-600 ml-2">(auto-filled)</span>
                    )}
                </label>
                <input
                    type="text"
                    value={config.baseUrl ?? ""}
                    onChange={(e) => handleChange("baseUrl", e.target.value)}
                    placeholder="https://api.openai.com/v1"
                    disabled={disabled || selectedPlatform !== "custom"}
                    className={`w-full bg-slate-800 border border-slate-600 rounded-lg p-3 text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 disabled:opacity-50 ${selectedPlatform !== "custom" ? "text-slate-400" : ""
                        }`}
                />
            </div>

            {/* API Key with toggle */}
            <div>
                <label className="block text-sm text-slate-400 mb-2">
                    <span className="flex items-center gap-2">
                        <span>🔑</span> API Key
                    </span>
                </label>
                <div className="relative">
                    <input
                        type={showApiKey ? "text" : "password"}
                        value={config.apiKey}
                        onChange={(e) => handleChange("apiKey", e.target.value)}
                        placeholder="sk-... or your API key"
                        disabled={disabled}
                        className="w-full bg-slate-800 border border-slate-600 rounded-lg p-3 pr-12 text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 disabled:opacity-50"
                    />
                    <button
                        type="button"
                        onClick={() => setShowApiKey(!showApiKey)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors"
                    >
                        {showApiKey ? "🙈" : "👁️"}
                    </button>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                    Your API key is stored locally and never sent to our servers
                </p>
            </div>

            {/* Model ID - free text with suggestions */}
            <div>
                <label className="block text-sm text-slate-400 mb-2">
                    <span className="flex items-center gap-2">
                        <span>🤖</span> Model ID
                    </span>
                </label>
                <input
                    type="text"
                    value={config.modelId}
                    onChange={(e) => handleChange("modelId", e.target.value)}
                    placeholder="gpt-4o-mini"
                    disabled={disabled}
                    list="model-suggestions"
                    className="w-full bg-slate-800 border border-slate-600 rounded-lg p-3 text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 disabled:opacity-50"
                />
                <datalist id="model-suggestions">
                    {suggestedModels.map((model) => (
                        <option key={model} value={model} />
                    ))}
                </datalist>
                {suggestedModels.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                        {suggestedModels.slice(0, 4).map((model) => (
                            <button
                                key={model}
                                type="button"
                                onClick={() => handleChange("modelId", model)}
                                disabled={disabled}
                                className="text-xs px-2 py-1 rounded bg-slate-700 text-slate-300 hover:bg-slate-600 disabled:opacity-50"
                            >
                                {model}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {/* Target Language */}
            <div>
                <label className="block text-sm text-slate-400 mb-2">
                    <span className="flex items-center gap-2">
                        <span>🌍</span> Target Language
                    </span>
                </label>
                <select
                    value={LANGUAGES.find((l) => l.code === config.targetLanguage) ? config.targetLanguage : "custom"}
                    onChange={(e) => handleLanguageChange(e.target.value)}
                    disabled={disabled}
                    className="w-full bg-slate-800 border border-slate-600 rounded-lg p-3 text-white focus:outline-none focus:border-blue-500 disabled:opacity-50"
                >
                    {LANGUAGES.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                            {lang.name}
                        </option>
                    ))}
                </select>
                {(!LANGUAGES.find((l) => l.code === config.targetLanguage) ||
                    LANGUAGES.find((l) => l.code === config.targetLanguage)?.code === "custom") && (
                        <input
                            type="text"
                            value={config.targetLanguage === "custom" ? customLanguage : config.targetLanguage}
                            onChange={(e) => {
                                setCustomLanguage(e.target.value);
                                handleChange("targetLanguage", e.target.value);
                            }}
                            placeholder="Enter custom language..."
                            disabled={disabled}
                            className="w-full mt-2 bg-slate-800 border border-slate-600 rounded-lg p-3 text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 disabled:opacity-50"
                        />
                    )}
            </div>

            {/* Advanced Options Collapsible */}
            <details className="group">
                <summary className="flex items-center gap-2 cursor-pointer text-sm text-slate-400 hover:text-slate-300">
                    <span className="group-open:rotate-90 transition-transform">▶</span>
                    Advanced Options
                </summary>

                <div className="mt-4 space-y-4 pl-4 border-l-2 border-slate-700">
                    {/* Generate Glossary */}
                    <label className="flex items-center gap-3 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={config.generateGlossary ?? false}
                            onChange={(e) => handleChange("generateGlossary", e.target.checked)}
                            disabled={disabled}
                            className="w-5 h-5 rounded border-slate-600 bg-slate-800 text-blue-500 focus:ring-blue-500 focus:ring-offset-0"
                        />
                        <div>
                            <span className="text-sm text-slate-300">Generate Glossary</span>
                            <p className="text-xs text-slate-500">Auto-extract key terms for consistent translation</p>
                        </div>
                    </label>

                    {/* Extract Characters (for novels/fiction) */}
                    <label className="flex items-center gap-3 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={config.extractCharacters ?? false}
                            onChange={(e) => onChange({ ...config, extractCharacters: e.target.checked })}
                            disabled={disabled}
                            className="w-5 h-5 rounded border-slate-600 bg-slate-800 text-purple-500 focus:ring-purple-500 focus:ring-offset-0"
                        />
                        <div>
                            <span className="text-sm text-slate-300">Extract Characters</span>
                            <span className="ml-2 text-xs bg-purple-500/20 text-purple-300 px-2 py-0.5 rounded">Novel</span>
                            <p className="text-xs text-slate-500">
                                Pre-analyze document to extract character names, relationships & terminology.
                                Recommended for fiction/novels to maintain consistency.
                            </p>
                        </div>
                    </label>

                    {/* Insert Mode */}
                    <div>
                        <label className="block text-sm text-slate-400 mb-2">Output Mode</label>
                        <div className="grid grid-cols-3 gap-2">
                            {(["replace", "append", "prepend"] as const).map((mode) => (
                                <button
                                    key={mode}
                                    type="button"
                                    onClick={() => handleChange("insertMode", mode)}
                                    disabled={disabled}
                                    className={`
                    py-2 px-3 rounded-lg text-sm font-medium transition-colors
                    ${config.insertMode === mode
                                            ? "bg-blue-500 text-white"
                                            : "bg-slate-700 text-slate-300 hover:bg-slate-600"}
                    disabled:opacity-50
                  `}
                                >
                                    {mode.charAt(0).toUpperCase() + mode.slice(1)}
                                </button>
                            ))}
                        </div>
                        <p className="text-xs text-slate-500 mt-2">
                            {config.insertMode === "replace" && "Replace original text with translation"}
                            {config.insertMode === "append" && "Add translation after original text"}
                            {config.insertMode === "prepend" && "Add translation before original text"}
                        </p>
                    </div>

                    {/* Chunk Size */}
                    <div>
                        <label className="block text-sm text-slate-400 mb-2">
                            <span className="flex items-center gap-2">
                                <span>📦</span> Chunk Size
                                <span className="text-slate-600">({config.chunkSize ?? 50000} bytes)</span>
                            </span>
                        </label>
                        <input
                            type="range"
                            min="1000"
                            max="100000"
                            step="500"
                            value={config.chunkSize ?? 50000}
                            onChange={(e) => onChange({ ...config, chunkSize: Number(e.target.value) })}
                            disabled={disabled}
                            className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-blue-500 disabled:opacity-50"
                        />
                        <div className="flex justify-between text-xs text-slate-600 mt-1">
                            <span>1KB (slow)</span>
                            <span>50KB (default)</span>
                            <span>100KB (fast)</span>
                        </div>

                        {/* Workflow-specific notes */}
                        <div className="mt-3 p-3 bg-slate-800/50 rounded-lg text-xs text-slate-400">
                            <p className="font-medium text-slate-300 mb-2">📋 Chunk size meaning by file type:</p>
                            <ul className="space-y-1.5">
                                <li>
                                    <span className="text-blue-400">📄 MD/TXT:</span> Max bytes per translation request
                                </li>
                                <li>
                                    <span className="text-green-400">📊 JSON:</span> Max bytes of translatable strings per batch
                                </li>
                                <li>
                                    <span className="text-yellow-400">🎬 SRT/ASS:</span> Number of subtitle entries per batch
                                </li>
                                <li>
                                    <span className="text-purple-400">🌐 HTML:</span> Max bytes of text content per batch
                                </li>
                                <li>
                                    <span className="text-orange-400">📑 PDF/DOCX:</span> Processed by Python (uses different chunking)
                                </li>
                            </ul>
                            <p className="mt-2 text-slate-500">
                                💡 Smaller chunks = more accurate but slower. Larger = faster but may lose context.
                            </p>
                        </div>
                    </div>
                </div>
            </details>
        </div>
    );
}
