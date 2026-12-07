import json
from pathlib import Path
import tiktoken
from transformers import AutoTokenizer
from tokenizers import Tokenizer


SAMPLES = {
    "English": (
        "Farmers must complete e-KYC verification before Friday to receive "
        "the direct benefit transfer under the crop insurance scheme."
    ),
    "Hindi": (
        "फसल बीमा योजना के तहत प्रत्यक्ष लाभ अंतरण प्राप्त करने के लिए "
        "किसानों को शुक्रवार से पहले ई-केवाईसी सत्यापन पूरा करना होगा।"
    ),
    "Odia": (
        "ଫସଲ ବୀମା ଯୋଜନା ଅଧୀନରେ ପ୍ରତ୍ୟକ୍ଷ ଲାଭ ହସ୍ତାନ୍ତର ପାଇବା ପାଇଁ "
        "କୃଷକମାନଙ୍କୁ ଶୁକ୍ରବାର ପୂର୍ବରୁ ଇ-କେୱାଇସି ଯାଞ୍ଚ ସମ୍ପୂର୍ଣ୍ଣ କରିବାକୁ ପଡିବ।"
    ),
}

# Input token pricing per 1M tokens in USD (Sarvam 105B / Token Factory vs OpenAI GPT-4o)
USD_PER_1M_TOKENS = {
    "OpenAI (o200k)": 2.50,
    "Qwen 2.5": 0.15,
    "Sarvam-1": 0.11,
    "Custom 32k (Raw)": 0.11,
    "Custom 48k (Opt)": 0.11,
}

USD_TO_INR = 94.0  # Current Sarvam Token Factory reference exchange rate


def main():
    opt_path = Path("custom_indic_bpe_48k_opt.json")
    raw_path = Path("custom_indic_bpe_32k.json")

    if not opt_path.exists():
        raise FileNotFoundError(
            "custom_indic_bpe_48k_opt.json not found. Run your 48k training script first."
        )

    print("Loading tokenizers...")
    openai_enc = tiktoken.get_encoding("o200k_base")
    qwen_enc = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-7B-Instruct")
    sarvam_enc = AutoTokenizer.from_pretrained("sarvamai/sarvam-1")
    custom_opt_enc = Tokenizer.from_file(str(opt_path))

    counters = {
        "OpenAI (o200k)": lambda t: len(openai_enc.encode(t)),
        "Qwen 2.5": lambda t: len(qwen_enc.encode(t)),
        "Sarvam-1": lambda t: len(sarvam_enc.encode(t)),
    }

    # Include the 32k baseline automatically if you still have it on disk
    if raw_path.exists():
        custom_raw_enc = Tokenizer.from_file(str(raw_path))
        counters["Custom 32k (Raw)"] = lambda t: len(custom_raw_enc.encode(t).ids)

    counters["Custom 48k (Opt)"] = lambda t: len(custom_opt_enc.encode(t).ids)

    results = {}
    header = (
        f"{'Language':<9} | {'Tokenizer':<18} | {'Tokens':<6} | "
        f"{'Fertility':<9} | {'vs OpenAI':<10} | {'Cost / 100k Qs'}"
    )
    print("\n" + header)
    print("-" * len(header))

    for lang, text in SAMPLES.items():
        word_count = len(text.split())
        results[lang] = {}
        oa_baseline = counters["OpenAI (o200k)"](text)

        for name, count_fn in counters.items():
            tok_count = count_fn(text)
            fertility = round(tok_count / word_count, 2)
            reduction_pct = round(((oa_baseline - tok_count) / oa_baseline) * 100, 1)
            reduction_str = "baseline" if name == "OpenAI (o200k)" else f"-{reduction_pct}%"

            cost_usd = (tok_count * 100_000 / 1_000_000) * USD_PER_1M_TOKENS[name]
            cost_inr = cost_usd * USD_TO_INR

            results[lang][name] = {
                "tokens": tok_count,
                "words": word_count,
                "fertility": fertility,
                "token_reduction_vs_openai_pct": reduction_pct,
                "cost_per_100k_usd": round(cost_usd, 2),
                "cost_per_100k_inr": round(cost_inr, 2),
            }

            print(
                f"{lang:<9} | {name:<18} | {tok_count:<6} | "
                f"{fertility:<9} | {reduction_str:<10} | ${cost_usd:.2f} (₹{cost_inr:.2f})"
            )
        print("-" * len(header))

    # Print sample token splits on Odia so you can inspect syllable preservation
    odia_tokens = custom_opt_enc.encode(SAMPLES["Odia"]).tokens
    print(f"\nSample Odia token pieces (Custom 48k Opt) [{len(odia_tokens)} tokens]:")
    print(odia_tokens)

    with open("benchmark_results.json", "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2, ensure_ascii=False)
    print("\nSaved full comparison metrics to benchmark_results.json")


if __name__ == "__main__":
    main()