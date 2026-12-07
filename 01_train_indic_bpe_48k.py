from itertools import zip_longest
from datasets import load_dataset
from tokenizers import Tokenizer, Regex, models, normalizers, pre_tokenizers, decoders, trainers


def build_weighted_stream(total_docs: int = 150_000, batch_size: int = 1000):
    """Stream 40% Hindi, 40% Odia (Sangraha) and 20% English (FineWeb)."""
    hi_stream = iter(
        load_dataset("ai4bharat/sangraha", data_dir="verified/hin", split="train", streaming=True)
    )
    or_stream = iter(
        load_dataset("ai4bharat/sangraha", data_dir="verified/ori", split="train", streaming=True)
    )
    en_stream = iter(
        load_dataset("HuggingFaceFW/fineweb", name="sample-10BT", split="train", streaming=True)
    )

    batch = []
    count = 0

    for hi1, hi2, or1, or2, en1 in zip_longest(
        hi_stream, hi_stream, or_stream, or_stream, en_stream
    ):
        for row in (hi1, hi2, or1, or2, en1):
            if row is None:
                continue
            text = row.get("text", "").strip()
            if text:
                batch.append(text)
                count += 1
                if len(batch) == batch_size:
                    yield batch
                    batch = []
                if count >= total_docs:
                    if batch:
                        yield batch
                    return


def main():
    tokenizer = Tokenizer(models.BPE(unk_token="[UNK]"))

    # 1. Canonical NFC normalization + collapse redundant spaces, tabs, NBSP, and CRLF
    tokenizer.normalizer = normalizers.Sequence(
        [
            normalizers.NFC(),
            normalizers.Replace(Regex(r"\r\n?"), "\n"),
            normalizers.Replace(Regex(r"[\u00A0\t ]+"), " "),
        ]
    )

    # 2. Explicit Indic syllable (akshara) + matra/halant/nukta protection regex:
    #    - Base letters/vowels: Devanagari (\u0904-\u0939, \u0958-\u0961, \u0972-\u097F)
    #                           Odia (\u0B05-\u0B39, \u0B5C-\u0B61, \u0B71)
    #    - Combining marks (matras, nuktas, halants, chandrabindu, anusvara, visarga, ZWJ/ZWNJ):
    #      Devanagari (\u0900-\u0903, \u093A-\u094F, \u0951-\u0957, \u0962-\u0963)
    #      Odia (\u0B01-\u0B03, \u0B3C-\u0B57, \u0B62-\u0B63) + \u200C\u200D
    deva_base = r"\u0904-\u0939\u0958-\u0961\u0972-\u097F"
    deva_marks = r"\u0900-\u0903\u093A-\u094F\u0951-\u0957\u0962-\u0963\u200C\u200D"

    odia_base = r"\u0B05-\u0B39\u0B5C-\u0B61\u0B71"
    odia_marks = r"\u0B01-\u0B03\u0B3C-\u0B57\u0B62-\u0B63\u200C\u200D"

    indic_akshara_regex = Regex(
        rf" ?(?:[{deva_base}][{deva_marks}]*|[{odia_base}][{odia_marks}]*)+"
        r"| ?[a-zA-Z]+"
        r"| ?[0-9]+"
        r"| ?[^\s\w]+"
        r"|\n+"
    )

    tokenizer.pre_tokenizer = pre_tokenizers.Sequence(
        [
            pre_tokenizers.Split(pattern=indic_akshara_regex, behavior="isolated"),
            pre_tokenizers.Digits(individual_digits=True),
            pre_tokenizers.ByteLevel(add_prefix_space=True, use_regex=False),
        ]
    )
    tokenizer.decoder = decoders.ByteLevel()

    # 3. Train 48k BPE vocabulary
    trainer = trainers.BpeTrainer(
        vocab_size=48_000,
        min_frequency=5,
        special_tokens=["[UNK]", "[PAD]", "[BOS]", "[EOS]"],
    )

    print("Training 48k Indic BPE (NFC + Whitespace + Explicit Matra/Akshara protection)...")
    tokenizer.train_from_iterator(build_weighted_stream(total_docs=150_000), trainer=trainer)

    output_path = "custom_indic_bpe_48k_ws_opt.json"
    tokenizer.save(output_path)
    print(f"Saved optimized tokenizer to {output_path}")


if __name__ == "__main__":
    main()