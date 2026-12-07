from itertools import zip_longest
from datasets import load_dataset
from tokenizers import Tokenizer, models, pre_tokenizers, decoders, trainers


def build_stream(total_docs: int = 60_000, batch_size: int = 1000):
    """Stream equal 1/3 slices of Hindi, Odia (Sangraha) and English (FineWeb)."""
    hi_stream = iter(
        load_dataset("ai4bharat/sangraha", data_dir="verified/hin", split="train", streaming=True)
    )
    or_stream = iter(
        load_dataset("ai4bharat/sangraha", data_dir="verified/ory", split="train", streaming=True)
    )
    en_stream = iter(
        load_dataset("HuggingFaceFW/fineweb", name="sample-10BT", split="train", streaming=True)
    )

    batch = []
    count = 0

    for hi_row, or_row, en_row in zip_longest(hi_stream, or_stream, en_stream):
        for row in (hi_row, or_row, en_row):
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
    tokenizer.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)
    tokenizer.decoder = decoders.ByteLevel()

    trainer = trainers.BpeTrainer(
        vocab_size=32_000,
        min_frequency=3,
        special_tokens=["[UNK]", "[PAD]", "[BOS]", "[EOS]"],
    )

    print("Training 32k baseline tokenizer on 60,000 docs...")
    tokenizer.train_from_iterator(build_stream(total_docs=60_000), trainer=trainer)

    output_path = "custom_indic_bpe_32k.json"
    tokenizer.save(output_path)
    print(f"Saved {output_path}")


if __name__ == "__main__":
    main()