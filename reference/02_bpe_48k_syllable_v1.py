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

    # 1. Canonical Unicode normalization (prevents duplicate splits on nuktas/matras)
    tokenizer.normalizer = normalizers.NFC()

    # 2. Keep Indic orthographic syllables (consonant + halant/matras) intact before ByteLevel
    indic_syllable_pattern = Regex(
        r" ?[\u0900-\u097F\u0B00-\u0B7F]+| ?[a-zA-Z]+| ?[0-9]+| ?[^\s\w]+|\s+"
    )
    tokenizer.pre_tokenizer = pre_tokenizers.Sequence(
        [
            pre_tokenizers.Split(pattern=indic_syllable_pattern, behavior="isolated"),
            pre_tokenizers.ByteLevel(add_prefix_space=False, use_regex=False),
        ]
    )
    tokenizer.decoder = decoders.ByteLevel()

    # 3. Larger 48k vocabulary + higher min_frequency to filter OCR noise
    trainer = trainers.BpeTrainer(
        vocab_size=48_000,
        min_frequency=5,
        special_tokens=["[UNK]", "[PAD]", "[BOS]", "[EOS]"],
    )

    print("Training optimized 48k Indic BPE tokenizer on 150,000 weighted docs...")
    tokenizer.train_from_iterator(build_weighted_stream(total_docs=150_000), trainer=trainer)

    output_path = "custom_indic_bpe_48k_opt.json"
    tokenizer.save(output_path)
    print(f"Saved optimized tokenizer to {output_path}")


if __name__ == "__main__":
    main()