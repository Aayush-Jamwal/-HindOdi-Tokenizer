FROM python:3.11-slim

# Create non-root user required by Hugging Face Spaces
RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    HF_HOME=/tmp/huggingface \
    TIKTOKEN_CACHE_DIR=/tmp/tiktoken

WORKDIR $HOME/app

# Copy and install Python dependencies first (for faster Docker layer caching)
COPY --chown=user requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Copy backend code, custom tokenizer JSONs, and benchmark results
COPY --chown=user . .

# Expose Hugging Face Spaces default port
EXPOSE 7860

CMD ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "7860"]