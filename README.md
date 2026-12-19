---
title: BullModel Live LLM Pricing & Benchmarks
emoji: 🐂
colorFrom: green
colorTo: gray
sdk: static
pinned: false
license: mit
datasets:
  - bullmodel/llm-pricing-and-speed
short_description: Compare 220+ AI model prices, cache savings & tok/s speeds
---

# BullModel Live AI Pricing & Benchmark Explorer

Zero-cold-start interactive explorer for comparing live input/output pricing, prompt-cache rates, streaming speed (`tok/s`), time-to-first-token (`TTFT`), and `$1` token budgets across **220+ AI models** (Claude, GPT, Gemini, DeepSeek, Grok, Qwen).

- **Live Feed**: Fetches public `https://www.bullmodel.com/assets/price-compare.json` in real time (`Access-Control-Allow-Origin: *`), with bundled `snapshot.json` fallback.
- **Companion HF Dataset**: [bullmodel/llm-pricing-and-speed](https://huggingface.co/datasets/bullmodel/llm-pricing-and-speed)
- **Zero Auth Required**: Compare models and generate CLI / Python SDK setups without entering an API key.
- **Website & Console**: https://www.bullmodel.com/compare/ · https://www.bullmodel.com/console/sign-in
