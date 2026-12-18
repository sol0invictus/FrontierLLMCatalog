/*
 * Block diagrams, one per model. Drawn by assets/app.js as inline SVG.
 *
 * A diagram is: inputs (steps above the repeated block) -> block -> outputs.
 * A step is { l: label, s: sub-label, n: true if it departs from a standard
 * Llama-style block }, or { row: [step, step, ...] } for parallel boxes.
 * Each step is drawn by kind (norm, proj, core, route, ffn, op), guessed from its
 * label by dgKind in assets/app.js; set `k` on a step when the guess is wrong.
 * A block with two branches is drawn as two columns on model pages.
 * A block has either `branches` (sequential sub-blocks on one residual stream,
 * each ending in a merge) or `variants` (alternative block types, one per layer).
 * Optional per step: `o` labels the edge leaving the step with the tensor it hands on
 * (e.g. "[T, 128, 192]"); `side: true` puts the step in the side column (indexers that
 * feed an attention step go there on their own); `from` on a side step names an input
 * from outside the block, drawn as a dashed line.
 * Labels stay short; everything comes from the transformers model code (tier 3)
 * unless the model's `s` says otherwise.
 */
window.DIAGRAMS = {
  muse: {
    s: "C",
    caption: "One Muse Spark Open decoder layer, repeated 62 times. Every input modality is RMS-normalized before it enters the FP32 residual stream. Both branches are sandwich-normed and merge through a learned norm-preserving gate rather than a plain add.",
    inputs: [
      { row: [
        { l: "Token embedding", s: "202,048 × 8192" },
        { l: "Vision encoder", s: "1.8B ViT, 14px" },
        { l: "Audio encoder", s: "conv, 80 ms/token" },
      ] },
      { row: [
        { l: "RMSNorm", s: "weightless", n: true },
        { l: "Projection + RMSNorm", s: "→ 8192, weightless", n: true },
        { l: "RMSNorm", s: "weightless", n: true },
      ] },
    ],
    block: {
      title: "Decoder layer",
      repeat: "× 62",
      stream: "residual stream, FP32",
      branches: [
        {
          title: "Attention (46 sliding-window + 16 global)",
          steps: [
            { l: "RMSNorm", s: "gain-centered: weight + 1", n: true },
            { l: "Q, K, V projections", s: "128 Q heads / 16 KV heads, d = 64", o: "q [T, 128, 64] · kv [T, 16, 64]" },
            { l: "QK-norm, then q × 5.47", s: "weightless; 43.78/√64 query scale", n: true },
            { l: "RoPE θ = 500k on SWA layers", s: "global layers: no RoPE", n: true },
            { l: "Attention", s: "window 2048, or full context", o: "[T, 128, 64]" },
            { l: "Per-head output RMSNorm", s: "weightless", n: true },
            { l: "× σ(W_g x)", s: "sigmoid gate, 8192 → 8192", n: true, o: "[T, 8192]" },
            { l: "Output projection", s: "8192 → 8192" },
            { l: "Post-norm", s: "RMSNorm, no weight", n: true },
          ],
          merge: { l: "α·x + β·h", s: "β = σ(g/0.3), α² + β² = 1", n: true },
        },
        {
          title: "Compressed MoE (every layer)",
          steps: [
            { l: "RMSNorm", s: "gain-centered" },
            { row: [
              { l: "Sigmoid router (FP32)", s: "+ bias → top-8", o: "8 ids + weights" },
              { l: "Down-projection", s: "8192 → 4096 + RMSNorm", n: true, o: "[T, 4096]" },
            ] },
            { l: "256 SwiGLU experts, top-8", s: "4096 → 4096 → 4096", o: "8 × [T, 4096]" },
            { l: "Per-expert RMSNorm", s: "before routing weights", n: true },
            { l: "Weighted sum", s: "weights renormalized over 8", o: "[T, 4096]" },
            { l: "Up-projection", s: "4096 → 8192", n: true },
            { l: "Post-norm", s: "gain applied before normalizing", n: true },
          ],
          merge: { l: "α·x + β·h", s: "second gate, same form", n: true },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm", s: "plain weight (init 1), BF16 input" },
      { l: "LM head", s: "logits × 1/√32, then 20·tanh(z/20)", n: true },
    ],
  },

  glimmer: {
    s: "R+C",
    caption: "One Muse Glimmer layer, repeated 52 times. It keeps Muse Spark's attention (3:1 sliding/global, weightless QK-norm, sigmoid gate) but uses a dense SwiGLU FFN and plain residual adds.",
    inputs: [
      { row: [
        { l: "Token embedding", s: "202,048 × 6656" },
        { l: "Perception Encoder", s: "1.8B ViT-G/14, frozen" },
      ] },
      { row: [
        { l: "RMSNorm", s: "weightless", n: true },
        { l: "Pixel shuffle → MLP → RMSNorm", s: "2×2, weightless norm", n: true },
      ] },
    ],
    block: {
      title: "Decoder layer",
      repeat: "× 52",
      stream: "residual stream",
      branches: [
        {
          title: "Attention (39 sliding-window + 13 global)",
          steps: [
            { l: "RMSNorm", s: "gain-centered: weight + 1", n: true },
            { l: "Q, K, V projections", s: "32 Q heads / 2 KV heads, d = 128", o: "q [T, 32, 128] · kv [T, 2, 128]" },
            { l: "QK-norm, then q × 3.87", s: "weightless; 43.78/√128 query scale", n: true },
            { l: "RoPE θ = 500k on SWA layers", s: "global layers: no RoPE", n: true },
            { l: "Attention", s: "window 2048, or full context", o: "[T, 32, 128]" },
            { l: "× σ(W_g x)", s: "sigmoid gate, 6656 → 4096", n: true, o: "[T, 4096]" },
            { l: "Output projection", s: "4096 → 6656", o: "[T, 6656]" },
            { l: "Post-norm", s: "gain-centered", n: true },
          ],
          merge: { l: "x + h", s: "plain add (no residual gate)" },
        },
        {
          title: "Dense FFN (every layer)",
          steps: [
            { l: "RMSNorm", s: "gain-centered" },
            { l: "SwiGLU FFN", s: "6656 → 19,968 → 6656" },
            { l: "Post-norm", s: "gain-centered", n: true },
          ],
          merge: { l: "x + h" },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { l: "LM head", s: "× 1/√(6656/256), then 20·tanh(z/20)", n: true },
    ],
  },

  inkling: {
    s: "B+C",
    caption: "One Inkling layer, repeated 66 times. Positions come from a learned relative bias instead of RoPE, and short causal convolutions sit on K, V and both branch outputs. The 2 shared experts compete in the same normalization as the 6 routed picks.",
    inputs: [
      { row: [
        { l: "Token embedding", s: "201,024 × 6144" },
        { l: "Image patches", s: "40×40 px → 4-layer hMLP", n: true },
        { l: "Audio", s: "dMel, 80 bins", n: true },
      ] },
      { row: [
        { l: "RMSNorm", s: "learned gain", n: true },
        { l: "RMSNorm" },
        { l: "RMSNorm" },
      ] },
    ],
    block: {
      title: "Decoder layer",
      repeat: "× 66",
      stream: "residual stream",
      note: "Layers 0–1: dense SwiGLU FFN (24576) instead of MoE",
      branches: [
        {
          title: "Attention (55 sliding-window + 11 global)",
          steps: [
            { l: "RMSNorm", s: "learned gain" },
            { row: [
              { l: "Q projection", s: "64 heads × 128", o: "[T, 64, 128]" },
              { l: "K, V + short conv", s: "16 or 8 KV heads, k=4", n: true, o: "[T, 16 or 8, 128]" },
              { l: "Relative coeffs", s: "16 per head", n: true },
            ] },
            { l: "QK-norm", s: "per head, learned weight" },
            { l: "Attention + relative bias", s: "scale 1/d; window 512, or full", n: true, o: "[T, 64, 128]" },
            { l: "Output projection", s: "8192 → 6144", o: "[T, 6144]" },
            { l: "Short conv", s: "kernel 4, residual, FP32", n: true },
          ],
          merge: { l: "x + h" },
        },
        {
          title: "MoE (layers 2–65)",
          steps: [
            { l: "RMSNorm", s: "learned gain" },
            { l: "Sigmoid router", s: "258 columns: 256 routed + 2 shared", n: true, o: "8 weights" },
            { row: [
              { l: "6 of 256 experts", s: "SwiGLU 6144 → 3072", o: "6 × [T, 6144]" },
              { l: "2 shared experts", s: "weighted by the router", n: true, o: "2 × [T, 6144]" },
            ] },
            { l: "Weighted sum", s: "8 weights normalized jointly, × 8 × g", n: true, o: "[T, 6144]" },
            { l: "Short conv", s: "kernel 4, residual, FP32", n: true },
          ],
          merge: { l: "x + h" },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { row: [
        { l: "LM head", s: "hidden ÷ 24 (μP), no softcap", n: true },
        { l: "MTP stack", s: "8 layers (6 SWA + 2 global)", n: true },
      ] },
    ],
  },

  dsv41: {
    s: "R+C",
    caption: "One DeepSeek-V4.1-Flash layer, repeated 40 times on four mHC residual streams. Every layer keeps its own query and 128-token SWA KV. Most layers borrow the shared FP4 main KV and top-512 indices from an earlier Full or Reindex layer. In the decoder, only L20 builds main KV, from the encoder's output.",
    inputs: [
      { row: [
        { l: "Text embedding", s: "129,280 × 5120" },
        { l: "DeepSeek-ViT", s: "32 layers, 3×3 unshuffle → MLP", n: true },
      ] },
    ],
    block: {
      title: "Layer",
      repeat: "× 40",
      stream: "4 mHC residual streams",
      note: "L0–1 SWA only · Engram at L1, L14 · decoder KV from encoder output",
      branches: [
        {
          title: "CSA2 + sliding-window attention",
          steps: [
            { l: "mHC input mix → RMSNorm", s: "uses the previous block's mix", n: true },
            { row: [
              { l: "Query", s: "LoRA 1280 → 64 × 512", n: true, o: "q [T, 64, 512]" },
              { l: "SWA KV (own)", s: "latent, window 128, FP8", n: true, o: "kv [T, 512]" },
              { l: "Main KV", s: "Full: new · else shared, FP4", n: true },
            ] },
            { l: "Indexer", s: "Full / Reindex: own top-512 · Reuse: borrowed", n: true, o: "top-512 picks" },
            { l: "Sparse attention + sink", s: "one shared K = V latent, softmax 1/√512", n: true, o: "[T, 64, 512]" },
            { l: "Grouped output projection", s: "8 groups × 1024 → 5120", n: true },
          ],
          merge: { l: "X ← B·X + C·h", s: "Sinkhorn-mixed, 4 streams", n: true },
        },
        {
          title: "DeepSeekMoE (every layer)",
          steps: [
            { l: "mHC input mix → RMSNorm", s: "uses the previous block's mix", n: true },
            { l: "√softplus router (FP32)", s: "+ text or image bias → top-6", n: true, o: "6 ids + weights" },
            { row: [
              { l: "6 of 384 experts", s: "SwiGLU 2304, clamp 10", n: true, o: "6 × [T, 5120]" },
              { l: "1 shared expert", s: "SwiGLU 2304", o: "[T, 5120]" },
            ] },
            { l: "Weighted sum × 1.5", s: "weights renormalized over 6" },
          ],
          merge: { l: "X ← B·X + C·h", s: "Sinkhorn-mixed, 4 streams", n: true },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { row: [
        { l: "LM head", s: "logits in FP32" },
        { l: "DSpark drafter", s: "3 SWA-128 blocks, 5 tokens", n: true },
      ] },
    ],
  },

  beam: {
    s: "R+C",
    caption: "One Beam decoder layer, repeated 52 times. Token embeddings enter unnormalized. Global layers drop RoPE for a position-dependent query scale, and each residual add uses the report's DSRes depth schedule, which preserves the stream's norm.",
    inputs: [{ l: "Token embedding", s: "151,936 × 5120, no norm or scale" }],
    block: {
      title: "Decoder layer",
      repeat: "× 52",
      stream: "residual stream, FP32",
      note: "Layers 0–2: dense SwiGLU FFN (20480) instead of MoE",
      branches: [
        {
          title: "Attention (43 sliding-window + 9 global)",
          steps: [
            { l: "RMSNorm", s: "learned gain" },
            { l: "Q, K, V projections", s: "48 Q heads / 8 KV heads, d = 128", o: "q [T, 48, 128] · kv [T, 8, 128]" },
            { l: "QK-norm", s: "per head, learned weight" },
            { l: "RoPE θ = 10k on SWA layers", s: "global: no RoPE, q × (1+(p+1)/2048)^0.1", n: true },
            { l: "Attention", s: "window 512, or full context", o: "[T, 48, 128]" },
            { l: "× σ(W_g x + b_head)", s: "elementwise gate, bias init −2.5", n: true, o: "[T, 6144]" },
            { l: "Output projection", s: "6144 → 5120", o: "[T, 5120]" },
            { l: "Post-norm", s: "sandwich, gain init 1/√L", n: true },
          ],
          merge: { l: "h/√k + x·√((k−1)/k)", s: "DSRes, k = 2(l+1)", n: true },
        },
        {
          title: "MoE (layers 3–51)",
          steps: [
            { l: "RMSNorm" },
            { l: "Sigmoid router (FP32)", s: "+ bias; top-4 of 8 groups → top-8", n: true, o: "8 ids + weights" },
            { l: "256 SwiGLU experts, top-8", s: "5120 → 2560 → 5120, FP32, no clamp", n: true, o: "8 × [T, 5120]" },
            { l: "Weighted sum × 2.5", s: "routed scale after combine", o: "[T, 5120]" },
            { l: "Post-norm", s: "RMSNorm (sandwich)", n: true },
          ],
          merge: { l: "h/√k + x·√((k−1)/k)", s: "DSRes, k = 2(l+1) + 1", n: true },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { l: "LM head", s: "30·tanh(z/30) in FP32, no multiplier", n: true },
    ],
  },

  super: {
    s: "R+C",
    caption: "Nemotron 3.5 Super stacks 88 single-purpose blocks. Each block is one of three types, chosen by layers_block_type, and every block is a pre-norm plus a plain residual add.",
    inputs: [
      { row: [
        { l: "Token embedding", s: "131,072 × 4096, no norm" },
        { l: "C-RADIO ViT-H/16", s: "pixel shuffle 0.5× → MLP", n: true },
      ] },
    ],
    block: {
      title: "Block",
      repeat: "× 88",
      stream: "residual stream",
      variants: [
        {
          title: "Mamba-2 × 40",
          steps: [
            { l: "RMSNorm" },
            { l: "in_proj", s: "→ x, z, B, C, dt", o: "x, z [T, 8192] · B, C, dt" },
            { l: "Causal conv1d", s: "kernel 4" },
            { l: "SSM scan", s: "128 heads × 64, state 128, + D·x", n: true, o: "[T, 128, 64]" },
            { l: "Gated RMSNorm", s: "× SiLU(z), 8 groups", n: true, o: "[T, 8192]" },
            { l: "out_proj", s: "8192 → 4096" },
          ],
          merge: { l: "x + h" },
        },
        {
          title: "Attention × 8",
          steps: [
            { l: "RMSNorm" },
            { l: "Q, K, V projections", s: "32 Q / 2 KV, d = 128, no QK-norm", o: "q 32×128 · kv 2×128" },
            { l: "Attention, no RoPE", s: "full context, no gate, 1/√d", n: true, o: "[T, 32, 128]" },
            { l: "Output projection", s: "4096 → 4096" },
          ],
          merge: { l: "x + h" },
        },
        {
          title: "LatentMoE × 40",
          steps: [
            { l: "RMSNorm" },
            { row: [
              { l: "Sigmoid router", s: "+ bias → top-22", o: "top-22" },
              { l: "Latent proj", s: "4096 → 1024", n: true, o: "[T, 1024]" },
            ] },
            { l: "512 experts, relu²", s: "1024 → 2688 → 1024, no gate", n: true, o: "[T, 1024]" },
            { l: "Latent up-proj", s: "1024 → 4096", n: true, o: "[T, 4096]" },
            { l: "+ shared expert", s: "full width, 4096 → 5376", n: true },
          ],
          merge: { l: "x + h" },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { row: [
        { l: "LM head", s: "plain: no multiplier or softcap" },
        { l: "MTP head", s: "1 shared layer, 7 drafts", n: true },
      ] },
    ],
  },

  lightning: {
    s: "R+C",
    caption: "Nemotron 3.5 Lightning uses the same three block types as Super at smaller width: 52 blocks, plain MoE without the latent projection, and a single MTP layer.",
    inputs: [{ l: "Token embedding", s: "131,072 × 2688, no norm" }],
    block: {
      title: "Block",
      repeat: "× 52",
      stream: "residual stream",
      variants: [
        {
          title: "Mamba-2 × 23",
          steps: [
            { l: "RMSNorm" },
            { l: "in_proj", s: "→ x, z, B, C, dt", o: "x, z [T, 4096] · B, C, dt" },
            { l: "Causal conv1d", s: "kernel 4" },
            { l: "SSM scan", s: "64 heads × 64, state 128, + D·x", n: true, o: "[T, 64, 64]" },
            { l: "Gated RMSNorm", s: "× SiLU(z), 8 groups", n: true, o: "[T, 4096]" },
            { l: "out_proj", s: "4096 → 2688" },
          ],
          merge: { l: "x + h" },
        },
        {
          title: "Attention × 6",
          steps: [
            { l: "RMSNorm" },
            { l: "Q, K, V projections", s: "32 Q / 2 KV, d = 128, no QK-norm", o: "q 32×128 · kv 2×128" },
            { l: "Attention, no RoPE", s: "full context, no gate, 1/√d", n: true, o: "[T, 32, 128]" },
            { l: "Output projection", s: "4096 → 2688" },
          ],
          merge: { l: "x + h" },
        },
        {
          title: "MoE × 23",
          steps: [
            { l: "RMSNorm" },
            { l: "Sigmoid router", s: "+ bias → top-6 of 128", o: "6 ids + weights" },
            { l: "128 experts, relu²", s: "2688 → 1856 → 2688, no gate", n: true, o: "6 × [T, 2688]" },
            { l: "+ shared expert", s: "2688 → 3712 → 2688", n: true },
          ],
          merge: { l: "x + h" },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { row: [
        { l: "LM head", s: "plain: no multiplier or softcap" },
        { l: "MTP head", s: "pruned from Super 3", n: true },
      ] },
    ],
  },

  ergo: {
    s: "C",
    caption: "One Ergo decoder layer, repeated 64 times (layer 0 has a dense ReLU² FFN of width 32,768 in place of the MoE). Both branches are sandwich-normed and merge through a learned per-channel gate with α² + β² = 1 instead of a plain add.",
    inputs: [
      { l: "Token embedding", s: "262,144 × 8192, FP32, unscaled" },
    ],
    block: {
      title: "Decoder layer",
      repeat: "× 64",
      stream: "residual stream, FP32",
      branches: [
        {
          title: "Attention (48 sliding-window + 16 global)",
          steps: [
            { l: "RMSNorm", s: "eps 1e-12, FP32" },
            { l: "Fused QKV projection", s: "64 Q heads / 8 KV heads, d = 128", o: "q [T, 64, 128] · kv [T, 8, 128]" },
            { l: "Per-head QK RMSNorm", s: "learned gains" },
            { l: "RoPE θ = 1M on SWA layers", s: "interleaved pairs; globals: no RoPE", n: true },
            { l: "Attention", s: "window 512, or full context", n: true, o: "[T, 64, 128]" },
            { l: "Output projection", s: "8192 → 8192", o: "[T, 8192]" },
            { l: "Post-norm", s: "RMSNorm", n: true },
          ],
          merge: { l: "β·h + α·x", s: "β = σ(w), α = √(1 − β²)", n: true },
        },
        {
          title: "MoE (layers 1–63)",
          steps: [
            { l: "RMSNorm", s: "FP32" },
            { row: [
              { l: "Sigmoid router (FP32)", s: "+ bias → top-8", o: "8 ids + weights" },
              { l: "Shared expert", s: "ReLU², 8192 wide", n: true, o: "[T, 8192]" },
            ] },
            { l: "256 ReLU² experts, top-8", s: "up → relu² → down, 4096, no gate", n: true, o: "8 × [T, 8192]" },
            { l: "Per-expert RMSNorm", s: "own gain per expert", n: true },
            { l: "Weighted sum × √8", s: "weights renormalized over 8", o: "[T, 8192]" },
            { l: "+ shared expert", s: "after its own RMSNorm", n: true },
            { l: "Post-norm", s: "RMSNorm", n: true },
          ],
          merge: { l: "β·h + α·x", s: "second gate, same form", n: true },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm", s: "FP32" },
      { l: "LM head", s: "untied, FP32-accumulated logits" },
    ],
  },
  kimik3: {
    s: "R+C",
    caption: "One Kimi K3 layer, repeated 93 times. Three of every four layers use Kimi Delta Attention; the fourth (and the last) uses NoPE Gated MLA. Before each sublayer, Attention Residuals mix the embedding and earlier block summaries instead of reading one running sum.",
    inputs: [
      { row: [
        { l: "Token embedding", s: "163,840 × 7168" },
        { l: "MoonViT-V2", s: "27 layers, from scratch, 2×2 shuffle → MLP", n: true },
      ] },
    ],
    block: {
      title: "Layer",
      repeat: "× 93",
      stream: "AttnRes: 9 block summaries",
      note: "Layer 0: dense SiTU-GLU FFN (33,792) instead of MoE",
      branches: [
        {
          title: "Token mixer (69 KDA + 24 MLA)",
          steps: [
            { l: "AttnRes mix", s: "softmax(w · RMSNorm(blocks))", n: true },
            { l: "RMSNorm" },
            { l: "KDA: q, k, v → conv4 + SiLU", s: "q, k L2-norm; 96 heads × 128", n: true, o: "q, k, v [T, 96, 128]" },
            { l: "Gated delta rule", s: "α = exp(−5σ(e^A z)), β = σ(Wx)", n: true, o: "[T, 96, 128]" },
            { l: "or Gated MLA (NoPE)", s: "latent 512, 96 heads, no RoPE", n: true, o: "[T, 96, 128]" },
            { l: "× σ(W_g x), full rank", s: "KDA: after head-wise RMSNorm", n: true, o: "[T, 12288]" },
            { l: "Output projection" },
          ],
          merge: { l: "add to block partial sum", s: "summary every 12 layers", n: true },
        },
        {
          title: "Stable LatentMoE",
          steps: [
            { l: "AttnRes mix", s: "own pseudo-query", n: true },
            { l: "RMSNorm" },
            { l: "Sigmoid router (FP32)", s: "+ QB bias → top-16 of 896", n: true, o: "16 ids + weights" },
            { row: [
              { l: "W↓ 7168 → 3584", s: "16 SiTU-GLU experts (3072)", n: true, o: "Σ [T, 3584]" },
              { l: "2 shared experts", s: "full width, SiTU-GLU", o: "[T, 7168]" },
            ] },
            { l: "RMSNorm → W↑ 3584 → 7168", s: "on the weighted sum", n: true },
          ],
          merge: { l: "add to block partial sum", s: "plus shared output", n: true },
        },
      ],
    },
    outputs: [
      { l: "AttnRes over all blocks → RMSNorm", n: true },
      { row: [
        { l: "LM head", s: "untied, no softcap" },
        { l: "EAGLE-3 draft", s: "from MTP; reads blocks 1, 4, final", n: true },
      ] },
    ],
  },

  kimik31: {
    s: "R+C+X",
    base: "Kimi K3",
    caption: "One Kimi K3.1 Pro layer, repeated 93 times. It is Kimi K3's layer with one change: the fourth layer of each block (and the last) is now Gated MLA with DeepSeek Sparse Attention. Its own indexer picks 2,048 earlier tokens per query, and MLA attends only to those. The KDA layers, AttnRes and the latent MoE keep K3's design, though every weight was retrained. Orange tags mark the four steps that are new or changed from K3. Built from config.json and the weight index; the repo ships no modeling code, so the K3 code and the vLLM indexer fill the rest.",
    inputs: [
      { row: [
        { l: "Token embedding", s: "163,840 × 7168" },
        { l: "MoonViT-V2", s: "27 layers, as in K3" },
      ] },
    ],
    block: {
      title: "Layer",
      repeat: "× 93",
      stream: "AttnRes: 9 block summaries",
      note: "Layer 0: dense SiTU-GLU FFN (33,792) instead of MoE",
      branches: [
        {
          title: "Token mixer (69 KDA + 24 DSA)",
          steps: [
            { l: "AttnRes mix", s: "softmax(w · RMSNorm(blocks))", n: true },
            { l: "RMSNorm" },
            { l: "KDA: q, k, v → conv4 + SiLU", s: "gated delta rule, 96 × 128", n: true, o: "q, k, v [T, 96, 128]" },
            { l: "or Gated MLA + DSA (NoPE)", s: "K3: dense MLA; latent 512", n: true, c: "changed" },
            { l: "Indexer: 32 heads × 128", s: "q from the Q latent (1536); k: 7168 → 128, LayerNorm, no RoPE", n: true, c: "new", o: "top-2,048 ids" },
            { l: "Sparse MLA, top-2,048", s: "96 heads over picked tokens", n: true, c: "new", o: "[T, 96, 128]" },
            { l: "× σ(W_g x), full rank", s: "KDA: after head-wise RMSNorm", n: true, o: "[T, 12288]" },
            { l: "Output projection" },
          ],
          merge: { l: "add to block partial sum", s: "summary every 12 layers", n: true },
        },
        {
          title: "Stable LatentMoE",
          steps: [
            { l: "AttnRes mix", s: "own pseudo-query", n: true },
            { l: "RMSNorm" },
            { l: "Sigmoid router (FP32)", s: "+ QB bias → top-16 of 896", n: true, o: "16 ids + weights" },
            { row: [
              { l: "W↓ 7168 → 3584", s: "16 SiTU-GLU experts (3072)", n: true, o: "Σ [T, 3584]" },
              { l: "2 shared experts", s: "full width, SiTU-GLU", o: "[T, 7168]" },
            ] },
            { l: "RMSNorm → W↑ 3584 → 7168", s: "on the weighted sum", n: true },
          ],
          merge: { l: "add to block partial sum", s: "plus shared output", n: true },
        },
      ],
    },
    outputs: [
      { l: "AttnRes over all blocks → RMSNorm", n: true },
      { l: "LM head", s: "untied, no softcap; no draft shipped" },
    ],
  },


  glm54: {
    s: "B+C",
    base: "GLM-5.3",
    caption: "One GLM-5.4 layer. 78 layers are stored, as in the GLM-5 base; layers 27–54 (1-based, as in the blog's figure) run twice with shared weights, so a token makes 106 layer visits. A damp gate blends each pass's output into the stream. In pass 2 the looped layers run no indexer and attend over pass 1's selected KV plus their own 128-token window, in one softmax. Orange tags mark what is new or changed from GLM-5.3. Built from the launch blog's figure; the layer internals come from GLM-5.3's config and the transformers glm_moe_dsa code, since GLM-5.4's code is not published.",
    inputs: [
      { row: [
        { l: "Token embedding", s: "154,880 × 6144" },
        { l: "24-layer ViT → projection", s: "added to the input embedding", n: true, c: "new" },
      ] },
      { l: "Loop schedule", s: "L1–26 once → L27–54 × 2 → L55–78 once", n: true, c: "new" },
    ],
    block: {
      title: "Decoder layer",
      repeat: "× 78 (106 visits)",
      stream: "residual stream",
      note: "After each pass of L27–54: damp gate x ← x + β(h − x), β = σ(Linear(RMSNorm x)), per token",
      branches: [
        {
          title: "MLA + DeepSeek Sparse Attention",
          steps: [
            { l: "RMSNorm" },
            { row: [
              { l: "Q: 6144 → 2048 → 64 × 256", s: "pass 2: from pass-2 state", o: "q [T, 64, 256]" },
              { l: "KV latent 512 + RoPE 64", s: "pass 1 cached; pass 2 window", o: "c [T, 512 + 64]" },
            ] },
            { l: "Interleaved RoPE θ = 8M", s: "64 of 256 query dims", n: true },
            { l: "Indexer: top-2,048 tokens", s: "pass 2 reuses pass 1's picks", n: true, c: "changed", o: "2,048 ids" },
            { l: "Sparse attention, 64 × 256", s: "pass 2: + own 128-tok window, one softmax", n: true, c: "changed", o: "[T, 64, 256]" },
            { l: "Output projection", s: "64 × 256 → 6144" },
          ],
          merge: { l: "+ residual" },
        },
        {
          title: "MoE (layers 4–78)",
          steps: [
            { l: "RMSNorm" },
            { l: "Sigmoid router (FP32)", s: "+ bias → top-8 of 256", o: "8 ids + weights" },
            { row: [
              { l: "8 SwiGLU experts", s: "6144 → 2048 → 6144", o: "8 × [T, 6144]" },
              { l: "1 shared expert", s: "SwiGLU 2048", o: "[T, 6144]" },
            ] },
            { l: "Weighted sum × 2.5", s: "weights renormalized over 8" },
          ],
          merge: { l: "+ residual" },
        },
      ],
    },
    outputs: [
      { l: "Damp gates after pass 1 and pass 2", s: "x₁ = x₀ + β₁(h₁ − x₀); x₂ = x₁ + β₂(h₂ − x₁)", n: true, c: "new" },
      { l: "Final RMSNorm" },
      { l: "LM head", s: "MTP not stated", c: "changed" },
    ],
  },

  glm53: {
    s: "R+B+C",
    caption: "One GLM-5.3 layer, repeated 78 times (the same base as GLM-5.2). Every layer is MLA with DeepSeek Sparse Attention; only 21 layers run the lightning indexer, and the rest reuse the top-2,048 tokens it picked.",
    inputs: [{ l: "Token embedding", s: "154,880 × 6144" }],
    block: {
      title: "Decoder layer",
      repeat: "× 78",
      stream: "residual stream",
      note: "Layers 0–2: dense SwiGLU FFN (12,288) instead of MoE",
      branches: [
        {
          title: "MLA + DeepSeek Sparse Attention",
          steps: [
            { l: "RMSNorm" },
            { row: [
              { l: "Q: 6144 → 2048 → 64 × 256", s: "RMSNorm on the latent", o: "q [T, 64, 256]" },
              { l: "KV latent 512 + RoPE 64", s: "RMSNorm, cached", o: "c [T, 512 + 64]" },
            ] },
            { l: "Interleaved RoPE θ = 8M", s: "64 of 256 query dims", n: true },
            { l: "Indexer: top-2,048 tokens", s: "21 layers compute, 57 reuse (IndexShare)", n: true, o: "2,048 ids" },
            { l: "Sparse attention", s: "64 heads × 256 over selected tokens", n: true, o: "[T, 64, 256]" },
            { l: "Output projection", s: "64 × 256 → 6144" },
          ],
          merge: { l: "+ residual" },
        },
        {
          title: "MoE (layers 3–77)",
          steps: [
            { l: "RMSNorm" },
            { l: "Sigmoid router (FP32)", s: "+ bias → top-8 of 256", o: "8 ids + weights" },
            { row: [
              { l: "8 SwiGLU experts", s: "6144 → 2048 → 6144", o: "8 × [T, 6144]" },
              { l: "1 shared expert", s: "SwiGLU 2048", o: "[T, 6144]" },
            ] },
            { l: "Weighted sum × 2.5", s: "weights renormalized over 8" },
          ],
          merge: { l: "+ residual" },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { row: [
        { l: "LM head", s: "untied" },
        { l: "MTP layer (shared steps)", s: "reuses step-1 KV and top-k", n: true },
      ] },
    ],
  },


  mimo26: {
    s: "R+C",
    caption: "One MiMo-V2.6-Pro layer, repeated 70 times. Sixty layers see only the last 128 tokens and add a learned sink logit; ten global layers use RoPE θ = 10M on a third of each head. No shared experts.",
    inputs: [
      { row: [
        { l: "Token embedding", s: "152,576 × 6144" },
        { l: "MiMo-ViT + audio encoder", s: "681M ViT, 20-codebook RVQ", n: true },
      ] },
    ],
    block: {
      title: "Decoder layer",
      repeat: "× 70",
      stream: "residual stream",
      note: "Layer 0: global attention with a dense SwiGLU FFN (16,384)",
      branches: [
        {
          title: "Attention (60 SWA + 10 global)",
          steps: [
            { l: "RMSNorm" },
            { l: "Fused QKV", s: "128 Q / 8 KV, QK 192, V 128", o: "q 128×192 · k 8×192 · v 8×128" },
            { l: "Partial RoPE, 64 of 192 dims", s: "θ 10k (SWA) or 10M (global)", n: true },
            { l: "V × 0.612", s: "fixed value scale", n: true },
            { l: "Attention + sink logit", s: "window 128 (SWA) or full", n: true, o: "[T, 128, 128]" },
            { l: "Output projection" },
          ],
          merge: { l: "+ residual" },
        },
        {
          title: "MoE (layers 1–69)",
          steps: [
            { l: "RMSNorm" },
            { l: "Sigmoid router (FP32)", s: "+ bias → top-8 of 384; frozen in RL", n: true, o: "8 ids + weights" },
            { l: "8 SwiGLU experts", s: "6144 → 2048 → 6144, no shared", n: true, o: "8 × [T, 6144]" },
            { l: "Weighted sum", s: "renormalized over 8" },
          ],
          merge: { l: "+ residual" },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { row: [
        { l: "LM head", s: "untied" },
        { l: "DFlash drafter", s: "5 SWA layers, 7 tokens per pass", n: true },
      ] },
    ],
  },


  qwen38: {
    s: "C",
    caption: "One Qwen3.8 layer, repeated 92 times. Three of every four use Gated DeltaNet; the fourth uses softmax attention with a sigmoid output gate. Norms are zero-centered (1 + w) and the shared expert has its own gate.",
    inputs: [{ l: "Token embedding", s: "248,320 × 8192" }],
    block: {
      title: "Decoder layer",
      repeat: "× 92",
      stream: "residual stream",
      note: "Every layer is MoE; no dense layers",
      branches: [
        {
          title: "Token mixer (69 DeltaNet + 23 attention)",
          steps: [
            { l: "RMSNorm (1 + w)", n: true },
            { l: "DeltaNet: q, k, v → conv4", s: "16 QK / 128 V heads × 128", n: true, o: "q, k [T, 16, 128] · v [T, 128, 128]" },
            { l: "Gated delta rule (FP32)", s: "g = −e^A·softplus(a + dt), β = σ(b)", n: true, o: "[T, 128, 128]" },
            { l: "or attention: 64 Q / 4 KV × 256", s: "QK-norm, RoPE 64 dims, θ 10M", n: true, o: "[T, 64, 256]" },
            { l: "Output gate", s: "attn: × σ(gate); DeltaNet: SiLU-gated norm", n: true, o: "[T, 16384]" },
            { l: "Output projection" },
          ],
          merge: { l: "+ residual" },
        },
        {
          title: "MoE",
          steps: [
            { l: "RMSNorm (1 + w)", n: true },
            { l: "Softmax router", s: "top-10 of 512, renormalized", o: "10 ids + weights" },
            { row: [
              { l: "10 SwiGLU experts", s: "8192 → 2048 → 8192", o: "10 × [T, 8192]" },
              { l: "Shared expert × σ(w·x)", s: "SwiGLU 2048", n: true, o: "[T, 8192]" },
            ] },
          ],
          merge: { l: "+ residual" },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm (1 + w)", n: true },
      { row: [
        { l: "LM head", s: "untied" },
        { l: "MTP layer", s: "multi-step trained" },
      ] },
    ],
  },


  ultra3: {
    s: "R+C",
    caption: "Nemotron 3 Ultra stacks 108 single-purpose blocks of three types (layers_block_type), each a pre-norm plus a plain residual add. It is Super's design at 2× width: 256 Mamba heads, 512 latent experts with top-22, and 12 attention blocks.",
    inputs: [{ l: "Token embedding", s: "131,072 × 8192, no norm" }],
    block: {
      title: "Block",
      repeat: "× 108",
      stream: "residual stream",
      variants: [
        {
          title: "Mamba-2 × 48",
          steps: [
            { l: "RMSNorm" },
            { l: "in_proj", s: "→ x, z, B, C, dt", o: "x, z [T, 16384] · B, C, dt" },
            { l: "Causal conv1d", s: "kernel 4" },
            { l: "SSM scan", s: "256 heads × 64, state 128, + D·x", n: true, o: "[T, 256, 64]" },
            { l: "Gated RMSNorm", s: "× SiLU(z), 8 groups", n: true, o: "[T, 16384]" },
            { l: "out_proj", s: "16384 → 8192" },
          ],
          merge: { l: "x + h" },
        },
        {
          title: "Attention × 12",
          steps: [
            { l: "RMSNorm" },
            { l: "Q, K, V projections", s: "64 Q / 2 KV, d = 128, no QK-norm", o: "q 64×128 · kv 2×128" },
            { l: "Attention, no RoPE", s: "full context, no gate, 1/√d", n: true, o: "[T, 64, 128]" },
            { l: "Output projection", s: "8192 → 8192" },
          ],
          merge: { l: "x + h" },
        },
        {
          title: "LatentMoE × 48",
          steps: [
            { l: "RMSNorm" },
            { row: [
              { l: "Sigmoid router", s: "+ bias → top-22", o: "top-22" },
              { l: "Latent proj", s: "8192 → 2048", n: true, o: "[T, 2048]" },
            ] },
            { l: "512 experts, relu²", s: "2048 → 5120 → 2048, no gate", n: true, o: "[T, 2048]" },
            { l: "Latent up-proj", s: "2048 → 8192", n: true, o: "[T, 8192]" },
            { l: "+ shared expert", s: "full width, 8192 → 10240", n: true },
          ],
          merge: { l: "x + h" },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { row: [
        { l: "LM head", s: "plain: no multiplier or softcap" },
        { l: "MTP head", s: "shared weights, 2 steps in training", n: true },
      ] },
    ],
  },


  gemma4: {
    s: "R+C",
    caption: "One Gemma 4 31B layer, repeated 60 times. Every branch is sandwich-normed. Global layers (one in six) have no value projection: values are the normalized keys, and RoPE touches only a quarter of each head.",
    inputs: [
      { row: [
        { l: "Token embedding × √5376", s: "262,144 × 5376, tied", n: true },
        { l: "Vision encoder (550M)", s: "frozen in pretraining" },
      ] },
    ],
    block: {
      title: "Decoder layer",
      repeat: "× 60",
      stream: "residual stream",
      note: "All dense; layer scalar keeps FP16 in range",
      branches: [
        {
          title: "Attention (50 SWA + 10 global)",
          steps: [
            { l: "RMSNorm" },
            { l: "Q, K (, V) projections", s: "32 Q; SWA 16 KV × 256; global 4 KV × 512" },
            { l: "QK-norm; V = RMSNorm(K) on global", s: "no scale on V; attention scale 1.0", n: true },
            { l: "RoPE θ 10k (SWA)", s: "global: p-RoPE p = 0.25, θ 1M", n: true },
            { l: "Attention", s: "window 1,024, or full context", o: "[T, 32, 256 or 512]" },
            { l: "Output projection" },
            { l: "Post-norm", s: "RMSNorm (sandwich)", n: true },
          ],
          merge: { l: "+ residual" },
        },
        {
          title: "Dense FFN",
          steps: [
            { l: "RMSNorm" },
            { l: "GeGLU (tanh GELU)", s: "5376 → 21,504 → 5376" },
            { l: "Post-norm", s: "RMSNorm (sandwich)", n: true },
          ],
          merge: { l: "+ residual" },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { row: [
        { l: "LM head (tied)", s: "30·tanh(z/30) softcap", n: true },
        { l: "MTP drafter", s: "4 layers, cross-attends main KV", n: true },
      ] },
    ],
  },


  gptoss: {
    s: "R+C",
    caption: "One gpt-oss-120b layer, repeated 36 times, alternating a 128-token banded window and dense attention. Each head can spend probability on a learned sink, and the expert SwiGLU is clamped with a +1 on the up branch.",
    inputs: [{ l: "Token embedding", s: "201,088 × 2880, untied" }],
    block: {
      title: "Decoder layer",
      repeat: "× 36",
      stream: "residual stream",
      note: "Even layers: banded window 128; odd layers: dense",
      branches: [
        {
          title: "Attention (18 banded + 18 dense)",
          steps: [
            { l: "RMSNorm" },
            { l: "Q, K, V (with bias)", s: "64 Q / 8 KV, d = 64", o: "q [T, 64, 64] · kv [T, 8, 64]" },
            { l: "RoPE θ 150k + YaRN ×32", s: "131K context" },
            { l: "Softmax with sink logit", s: "learned per head", n: true, o: "[T, 64, 64]" },
            { l: "Output projection (bias)" },
          ],
          merge: { l: "+ residual" },
        },
        {
          title: "MoE",
          steps: [
            { l: "RMSNorm" },
            { l: "Router (with bias)", s: "top-4 of 128, softmax over the 4", o: "4 ids + weights" },
            { l: "4 experts, clamped SwiGLU", s: "(up + 1)·g·σ(1.702 g), |·| ≤ 7", n: true, o: "4 × [T, 2880]" },
            { l: "Weighted sum", s: "MXFP4 expert weights", n: true },
          ],
          merge: { l: "+ residual" },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { l: "Unembedding", s: "untied, no softcap" },
    ],
  },


  inklingsm: {
    s: "B+C",
    caption: "One Inkling-Small layer, repeated 42 times. It is Inkling's block at 4096 width: learned relative position bias instead of RoPE, short causal convolutions on K, V and both branch outputs, and 2 shared experts normalized with the 6 routed picks.",
    inputs: [
      { row: [
        { l: "Token embedding", s: "201,024 × 4096" },
        { l: "Image patches", s: "40×40 px → 4-layer hMLP", n: true },
        { l: "Audio", s: "dMel spectrogram", n: true },
      ] },
      { row: [
        { l: "RMSNorm", s: "learned gain", n: true },
        { l: "RMSNorm" },
        { l: "RMSNorm" },
      ] },
    ],
    block: {
      title: "Decoder layer",
      repeat: "× 42",
      stream: "residual stream",
      note: "Layers 0–1: dense SwiGLU FFN (16,384) instead of MoE",
      branches: [
        {
          title: "Attention (35 sliding-window + 7 global)",
          steps: [
            { l: "RMSNorm", s: "learned gain" },
            { row: [
              { l: "Q projection", s: "32 heads × 128", o: "[T, 32, 128]" },
              { l: "K, V + short conv", s: "8 KV heads, k=4", n: true, o: "[T, 8, 128]" },
              { l: "Relative coeffs", s: "16 per head", n: true },
            ] },
            { l: "QK-norm", s: "per head, learned weight" },
            { l: "Attention + relative bias", s: "scale 1/d; window 512, or full", n: true, o: "[T, 32, 128]" },
            { l: "Output projection", s: "4096 → 4096", o: "[T, 4096]" },
            { l: "Short conv", s: "kernel 4, residual, FP32", n: true },
          ],
          merge: { l: "x + h" },
        },
        {
          title: "MoE (layers 2–41)",
          steps: [
            { l: "RMSNorm", s: "learned gain" },
            { l: "Sigmoid router", s: "256 routed + 2 shared columns", n: true, o: "8 weights" },
            { row: [
              { l: "6 of 256 experts", s: "SwiGLU 4096 → 2048", o: "6 × [T, 4096]" },
              { l: "2 shared experts", s: "weighted by the router", n: true, o: "2 × [T, 4096]" },
            ] },
            { l: "Weighted sum", s: "8 weights normalized jointly, × 8 × g", n: true, o: "[T, 4096]" },
            { l: "Short conv", s: "kernel 4, residual, FP32", n: true },
          ],
          merge: { l: "x + h" },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { row: [
        { l: "LM head", s: "hidden ÷ 16 (μP), no softcap", n: true },
        { l: "MTP stack", s: "8 layers (6 SWA + 2 global)", n: true },
      ] },
    ],
  },


  inkling2s: {
    s: "C",
    base: "Inkling-Small",
    caption: "One Inkling 2 Small layer, repeated 48 times (40 sliding-window, 8 global). Inkling's relative bias and short convolutions stay. The residual stream is gone: each sublayer reads a learned softmax mix of 6-layer block sums. Attention clips Q and K instead of normalizing them, adds a per-token sink and gates its output, and the experts are softcapped. Orange tags mark steps that are new or changed from Inkling-Small. Built from modular_inkling2.py (transformers PR #50682) and the weight index.",
    inputs: [
      { row: [
        { l: "Token embedding", s: "201,024 × 4608" },
        { l: "PE ViT", s: "23 layers × 1024, 20 px patches", c: "new", n: true },
      ] },
      { row: [
        { l: "RMSNorm", s: "learned gain", n: true },
        { l: "2×2 merge → MLP", s: "4096 → 4608", c: "changed" },
      ] },
    ],
    block: {
      title: "Decoder layer",
      repeat: "× 48",
      stream: "AttnRes: 6-layer block sums",
      note: "Global layers 5, 11 … 47: 3 AttnRes queries (Q, K, V), dynamic K/V convs, log scaling past 128K",
      branches: [
        {
          title: "Attention (40 sliding-window + 8 global)",
          steps: [
            { l: "AttnRes mix", s: "softmax(w · RMSNorm(blocks)), FP32", n: true, c: "new" },
            { l: "RMSNorm", s: "learned gain; global: one per Q, K, V" },
            { row: [
              { l: "Q projection", s: "48 heads × 128", c: "changed", o: "[T, 48, 128]" },
              { l: "K, V + short conv", s: "8 KV heads, k=4", n: true, c: "changed", o: "[T, 8, 128]" },
              { l: "Relative coeffs", s: "16 per head, clip 8", n: true, c: "changed" },
            ] },
            { l: "Q, K L2 clip 22.6; V RMSNorm", s: "replaces QK-norm", n: true, c: "changed" },
            { l: "Attention + rel. bias + sink", s: "1/√d; window 1024, or full", n: true, c: "changed", o: "[T, 48, 128]" },
            { l: "× σ(W_g x), elementwise", s: "48 × 128 gate", n: true, c: "new", o: "[T, 6144]" },
            { l: "Output projection", s: "6144 → 4608", o: "[T, 4608]" },
            { l: "Short conv", s: "kernel 4, ÷√5, FP32", n: true, c: "changed" },
          ],
          merge: { l: "add to block partial sum", s: "new block every 6 layers", n: true, c: "changed" },
        },
        {
          title: "MoE (all 48 layers)",
          steps: [
            { l: "AttnRes mix", s: "own query", n: true, c: "new" },
            { l: "RMSNorm", s: "learned gain" },
            { l: "Sigmoid router (FP32)", s: "bias picks top-8 of 384", n: true, c: "changed", o: "8 ids + weights" },
            { l: "8 of 384 experts", s: "softcapped SwiGLU, 2304 wide", n: true, c: "changed", o: "8 × [T, 4608]" },
            { l: "Weighted sum (FP32)", s: "renormalized × 8, no shared", n: true, c: "changed", o: "[T, 4608]" },
            { l: "Short conv", s: "kernel 4, ÷√5, FP32", n: true, c: "changed" },
          ],
          merge: { l: "add to block partial sum", n: true, c: "changed" },
        },
      ],
    },
    outputs: [
      { l: "AttnRes over all blocks → RMSNorm", n: true, c: "new" },
      { row: [
        { l: "LM head", s: "untied, tanh softcap 30", n: true, c: "changed" },
        { l: "Block drafter", s: "5 layers, 8 tokens per step", n: true, c: "changed" },
      ] },
    ],
  },

  inkling2m: {
    s: "B+C",
    base: "Inkling 2 Small",
    caption: "One Inkling 2 Mini layer. 24 layers are stored (20 sliding-window, 4 global); layers 6–17 run three times, so a token makes 48 layer visits. The layer itself is Inkling 2 Small's at half the width. What is new is the loop: passes 2 and 3 restart from layer 5's output, and each looped layer gates a message from the previous pass into its Q, K, V and MoE inputs. Orange tags mark steps that are new or changed from Inkling 2 Small. Built from modular_inkling2_loop.py and config.json; the loop schedule is also in the launch post.",
    inputs: [
      { row: [
        { l: "Token embedding", s: "201,024 × 2304", c: "changed" },
        { l: "PE ViT", s: "23 layers × 1024, 20 px patches", n: true },
      ] },
      { row: [
        { l: "RMSNorm", s: "learned gain", n: true },
        { l: "2×2 merge → MLP", s: "4096 → 2304", c: "changed" },
      ] },
      { l: "Loop schedule", s: "L0–5 once → L6–17 × 3 → L18–23 once", n: true, c: "new" },
    ],
    block: {
      title: "Decoder layer",
      repeat: "× 24 (48 visits)",
      stream: "AttnRes: 6-layer block sums",
      note: "Passes 2–3 restart from L5's state and add the messages; each pass keeps its own KV and conv cache",
      branches: [
        {
          title: "Attention (20 sliding-window + 4 global)",
          steps: [
            { l: "AttnRes mix", s: "softmax(w · RMSNorm(blocks)), FP32", n: true },
            { l: "Message gate (passes 2–3)", s: "(1−tanh f)·h + tanh(m)·msg, rank 64", n: true, c: "new" },
            { l: "RMSNorm", s: "learned gain; global: one per Q, K, V" },
            { row: [
              { l: "Q projection", s: "24 heads × 128", c: "changed", o: "[T, 24, 128]" },
              { l: "K, V + short conv", s: "8 KV heads, k=4", n: true, o: "[T, 8, 128]" },
              { l: "Relative coeffs", s: "16 per head, clip 8", n: true },
            ] },
            { l: "Q, K L2 clip 22.6; V RMSNorm", s: "replaces QK-norm", n: true },
            { l: "Attention + rel. bias + sink", s: "1/√d; window 1024, or full", n: true, o: "[T, 24, 128]" },
            { l: "× σ(W_g x), elementwise", s: "24 × 128 gate", n: true, c: "changed", o: "[T, 3072]" },
            { l: "Output projection", s: "3072 → 2304", c: "changed", o: "[T, 2304]" },
            { l: "Short conv", s: "kernel 4, ÷√5, FP32", n: true },
          ],
          merge: { l: "add to block partial sum", s: "new block every 6 layers", n: true },
        },
        {
          title: "MoE (all layers)",
          steps: [
            { l: "AttnRes mix", s: "own query", n: true },
            { l: "Message gate (passes 2–3)", s: "own message and gate", n: true, c: "new" },
            { l: "RMSNorm", s: "learned gain" },
            { l: "Sigmoid router (FP32)", s: "bias picks top-8 of 128", n: true, c: "changed", o: "8 ids + weights" },
            { l: "8 of 128 experts", s: "softcapped SwiGLU, 1152 wide", n: true, c: "changed", o: "8 × [T, 2304]" },
            { l: "Weighted sum (FP32)", s: "renormalized × 8, no shared", n: true, o: "[T, 2304]" },
            { l: "Short conv", s: "kernel 4, ÷√5, FP32", n: true },
          ],
          merge: { l: "add to block partial sum", n: true },
        },
      ],
    },
    outputs: [
      { l: "AttnRes over all blocks → RMSNorm", n: true },
      { row: [
        { l: "LM head", s: "untied, tanh softcap 30", n: true },
        { l: "Block drafter", s: "3 layers, 8 tokens per step", n: true, c: "changed" },
      ] },
    ],
  },

  dsv4pro: {
    s: "R+C",
    caption: "One DeepSeek-V4-Pro layer, repeated 61 times on four mHC residual streams. Each layer attends over its own 128-token window plus either CSA entries (4 tokens each, top-1024 picked by an indexer) or HCA entries (128 tokens each, all of them). One 512-dim vector serves as both key and value.",
    inputs: [{ l: "Token embedding", s: "129,280 × 7168" }],
    block: {
      title: "Layer",
      repeat: "× 61",
      stream: "4 mHC residual streams",
      note: "L0–1 HCA · even layers CSA, odd HCA · L0–2 hash-routed",
      branches: [
        {
          title: "CSA or HCA + sliding window",
          steps: [
            { l: "mHC input mix → RMSNorm", s: "Sinkhorn-constrained, FP32", n: true },
            { row: [
              { l: "Query", s: "LoRA 1536 → 128 × 512, RMS-normed", n: true, o: "q [T, 128, 512]" },
              { l: "Window KV", s: "last 128 tokens", o: "kv [T, 512]" },
              { l: "Compressed KV", s: "CSA 4→1 · HCA 128→1", n: true, o: "[T/m, 512]" },
            ] },
            { l: "Indexer (CSA only)", s: "64 × 128 heads, FP4, top-1024", n: true, o: "top-1,024 ids" },
            { l: "Attention + sink, K = V", s: "partial RoPE, output rotated by −i", n: true, o: "[T, 128, 512]" },
            { l: "Grouped output projection", s: "16 groups × 1024 → 7168", n: true },
          ],
          merge: { l: "X ← B·X + C·h", s: "doubly stochastic B, 4 streams", n: true },
        },
        {
          title: "DeepSeekMoE",
          steps: [
            { l: "mHC input mix → RMSNorm", s: "Sinkhorn-constrained, FP32", n: true },
            { l: "√softplus router (FP32)", s: "bias picks top-6 · L0–2: token-ID hash", n: true, o: "6 ids + weights" },
            { row: [
              { l: "6 of 384 experts", s: "SwiGLU 3072, clamp 10", n: true, o: "6 × [T, 7168]" },
              { l: "1 shared expert", s: "SwiGLU 3072", o: "[T, 7168]" },
            ] },
            { l: "Weighted sum × 2.5", s: "weights renormalized over 6" },
          ],
          merge: { l: "X ← B·X + C·h", s: "doubly stochastic B, 4 streams", n: true },
        },
      ],
    },
    outputs: [
      { l: "Merge 4 streams → RMSNorm", s: "sigmoid weights", n: true },
      { row: [
        { l: "LM head", s: "untied, FP32 logits" },
        { l: "MTP + DSpark", s: "1 MTP layer · DSpark in -0813", n: true },
      ] },
    ],
  },


  dsv4flash: {
    s: "R+C",
    caption: "One DeepSeek-V4-Flash layer, repeated 43 times on four mHC residual streams. Each layer attends over its own 128-token window plus either CSA entries (4 tokens each, top-512 picked by an indexer) or HCA entries (128 tokens each, all of them). One 512-dim vector serves as both key and value.",
    inputs: [{ l: "Token embedding", s: "129,280 × 4096" }],
    block: {
      title: "Layer",
      repeat: "× 43",
      stream: "4 mHC residual streams",
      note: "L0–1 window only · even layers CSA, odd HCA · L0–2 hash-routed",
      branches: [
        {
          title: "CSA or HCA + sliding window",
          steps: [
            { l: "mHC input mix → RMSNorm", s: "Sinkhorn-constrained, FP32", n: true },
            { row: [
              { l: "Query", s: "LoRA 1024 → 64 × 512, RMS-normed", n: true, o: "q [T, 64, 512]" },
              { l: "Window KV", s: "last 128 tokens", o: "kv [T, 512]" },
              { l: "Compressed KV", s: "CSA 4→1 · HCA 128→1", n: true, o: "[T/m, 512]" },
            ] },
            { l: "Indexer (CSA only)", s: "64 × 128 heads, FP4, top-512", n: true, o: "top-512 ids" },
            { l: "Attention + sink, K = V", s: "partial RoPE, output rotated by −i", n: true, o: "[T, 64, 512]" },
            { l: "Grouped output projection", s: "8 groups × 1024 → 4096", n: true },
          ],
          merge: { l: "X ← B·X + C·h", s: "doubly stochastic B, 4 streams", n: true },
        },
        {
          title: "DeepSeekMoE",
          steps: [
            { l: "mHC input mix → RMSNorm", s: "Sinkhorn-constrained, FP32", n: true },
            { l: "√softplus router (FP32)", s: "bias picks top-6 · L0–2: token-ID hash", n: true, o: "6 ids + weights" },
            { row: [
              { l: "6 of 256 experts", s: "SwiGLU 2048, clamp 10", n: true, o: "6 × [T, 4096]" },
              { l: "1 shared expert", s: "SwiGLU 2048", o: "[T, 4096]" },
            ] },
            { l: "Weighted sum × 1.5", s: "weights renormalized over 6" },
          ],
          merge: { l: "X ← B·X + C·h", s: "doubly stochastic B, 4 streams", n: true },
        },
      ],
    },
    outputs: [
      { l: "Merge 4 streams → RMSNorm", s: "sigmoid weights", n: true },
      { row: [
        { l: "LM head", s: "untied, FP32 logits" },
        { l: "MTP + DSpark", s: "1 MTP layer · DSpark in -0731", n: true },
      ] },
    ],
  },


  minimaxm4: {
    s: "R",
    base: "MiniMax M3",
    caption: "One MiniMax M4 layer, repeated 68 times, drawn from the report (Figure 3 and §2; no model code is published yet). Every layer runs MSA2: 128 query heads share one 256-dim vector that is both key and value, and an indexer fed from layer n − 2 picks 128 blocks of 16 tokens. Layers 0–3 use a dense FFN; the rest route text to 4 of 384 experts plus a shared one, and image tokens by block-wise expert choice.",
    inputs: [
      { row: [
        { l: "Token embedding", s: "vocab not published × 7168", c: "changed" },
        { l: "MiniMax ViT, ≈ 631M", s: "32 layers, 3D RoPE, 2 × 2 merge MLP", n: true, c: "changed" },
      ] },
    ],
    block: {
      title: "Decoder layer",
      repeat: "× 68",
      stream: "residual stream",
      note: "Layers 0–3: MSA2 + dense FFN · layers 4–67: MSA2 + MoE · layers 0–1 index from their own input",
      branches: [
        {
          title: "Attention (MSA2)",
          steps: [
            { l: "RMSNorm", s: "zero-centered", c: "changed" },
            { l: "Q and shared-KV projections", s: "128 Q heads / 1 KV, d = 256", n: true, c: "changed", o: "q [T, 128, 256] · kv [T, 256]" },
            { l: "QK-norm + partial RoPE", s: "per head; RoPE on 64 of 256 dims", n: true, o: "q, kv rotated" },
            { l: "Lookahead indexer", s: "16 heads, d = 128", from: "input from layer n − 2", n: true, c: "changed", o: "block scores" },
            { l: "Pool keys 4 → 1, top-128", s: "blocks of 16; first + local forced", n: true, c: "new", o: "2,048 token ids" },
            { l: "Block-sparse MQA", s: "K = full 256, V = 192 non-RoPE dims", n: true, c: "changed", o: "[T, 128, 192]" },
            { l: "Output projection" },
          ],
          merge: { l: "+ residual" },
        },
        {
          title: "MoE (layers 4–67)",
          steps: [
            { l: "RMSNorm", s: "zero-centered", c: "changed" },
            { l: "Sigmoid router + bias", s: "text: top-4 of 384, renormalized", c: "changed", o: "4 ids + weights" },
            { l: "Visual tokens: expert choice", s: "each expert picks its top tokens per visual run", n: true, c: "new" },
            { row: [
              { l: "4 experts", s: "SwiGLU 5120, FP4", c: "changed", o: "4 × [T, 7168]" },
              { l: "1 shared expert", s: "SwiGLU 5120, FP8", c: "changed", o: "[T, 7168]" },
            ] },
            { l: "Weighted sum" },
          ],
          merge: { l: "+ residual" },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { row: [
        { l: "LM head" },
        { l: "DSpark drafter", s: "5 dense layers, no gradient to the model", n: true, c: "new" },
      ] },
    ],
  },


  minimaxm3: {
    s: "R+C",
    caption: "One MiniMax M3 layer, repeated 60 times. Attention is plain GQA with per-head QK-norm and partial RoPE; in MSA layers a small indexer first picks 16 blocks of 128 tokens per KV group, and attention reads only those. The FFN is a sigmoid-routed MoE with gpt-oss-style clamped SwiGLU experts.",
    inputs: [
      { row: [
        { l: "Token embedding", s: "200,064 × 6144" },
        { l: "Vision encoder", s: "CLIP-style ViT, 32 layers, 3D RoPE", n: true },
      ] },
    ],
    block: {
      title: "Decoder layer",
      repeat: "× 60",
      stream: "residual stream",
      note: "Layers 0–2: full attention + dense FFN (12,288) · layers 3–59: MSA + MoE",
      branches: [
        {
          title: "Attention (MSA)",
          steps: [
            { l: "RMSNorm", s: "Gemma-style (1 + w)" },
            { l: "Q, K, V projections", s: "64 Q / 4 KV, d = 128", o: "q [T, 64, 128] · kv [T, 4, 128]" },
            { l: "QK-norm + partial RoPE", s: "per head; RoPE on 64 of 128 dims", n: true },
            { l: "Block indexer", s: "4 × 128 index q, 1 shared k; top-16 blocks of 128", n: true, o: "16 block ids" },
            { l: "Block-sparse attention", s: "≤ 2,048 tokens per query, own block forced", n: true, o: "[T, 64, 128]" },
            { l: "Output projection" },
          ],
          merge: { l: "+ residual" },
        },
        {
          title: "MoE (layers 3–59)",
          steps: [
            { l: "RMSNorm", s: "Gemma-style (1 + w)" },
            { l: "Sigmoid router + bias", s: "top-4 of 128, renormalized, × 2.0", o: "4 ids + weights" },
            { row: [
              { l: "4 experts", s: "clamped SwiGLU 3072, up + 1", n: true, o: "4 × [T, 6144]" },
              { l: "1 shared expert", s: "clamped SwiGLU 3072", n: true, o: "[T, 6144]" },
            ] },
            { l: "Weighted sum" },
          ],
          merge: { l: "+ residual" },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { row: [
        { l: "LM head", s: "untied" },
        { l: "MTP module", n: true },
      ] },
    ],
  },


  minimaxm31f: {
    s: "R+C",
    caption: "One MiniMax M3.1-Flash layer, repeated 60 times. Attention is plain GQA with per-head QK-norm and partial RoPE; in MSA layers a small indexer first picks 16 blocks of 128 tokens per KV group, and attention reads only those. The FFN is a sigmoid-routed MoE with gpt-oss-style clamped SwiGLU experts.",
    inputs: [
      { row: [
        { l: "Token embedding", s: "200,064 × 6144" },
        { l: "Vision encoder", s: "CLIP-style ViT, 32 layers, 3D RoPE", n: true },
      ] },
    ],
    block: {
      title: "Decoder layer",
      repeat: "× 60",
      stream: "residual stream",
      note: "MSA in all 60 layers · layers 0–2 dense FFN (12,288) · NVFP4 experts by QAT",
      branches: [
        {
          title: "Attention (MSA)",
          steps: [
            { l: "RMSNorm", s: "Gemma-style (1 + w)" },
            { l: "Q, K, V projections", s: "64 Q / 4 KV, d = 128", o: "q [T, 64, 128] · kv [T, 4, 128]" },
            { l: "QK-norm + partial RoPE", s: "per head; RoPE on 64 of 128 dims", n: true },
            { l: "Block indexer", s: "4 × 128 index q, 1 shared k; top-16 blocks of 128", n: true, o: "16 block ids" },
            { l: "Block-sparse attention", s: "≤ 2,048 tokens per query, own block forced", n: true, o: "[T, 64, 128]" },
            { l: "Output projection" },
          ],
          merge: { l: "+ residual" },
        },
        {
          title: "MoE (layers 3–59)",
          steps: [
            { l: "RMSNorm", s: "Gemma-style (1 + w)" },
            { l: "Sigmoid router + bias", s: "top-4 of 128, renormalized, × 2.0", o: "4 ids + weights" },
            { row: [
              { l: "4 experts", s: "clamped SwiGLU 3072, up + 1", n: true, o: "4 × [T, 6144]" },
              { l: "1 shared expert", s: "clamped SwiGLU 3072", n: true, o: "[T, 6144]" },
            ] },
            { l: "Weighted sum" },
          ],
          merge: { l: "+ residual" },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { row: [
        { l: "LM head", s: "untied" },
        { l: "DSpark drafter (5 layers)", n: true },
      ] },
    ],
  },


  glm53f: {
    s: "B+C",
    caption: "One GLM-5.3-Flash layer, repeated 45 times on four mHC residual streams. Three of every four layers use Kimi Delta Attention; the fourth uses NoPE MLA whose DSA indexer picks 2,048 tokens from pooled keys. The first three layers have a dense FFN instead of the MoE.",
    inputs: [
      { row: [
        { l: "Token embedding", s: "154,880 × 4096" },
        { l: "GLM-OCR ViT", s: "24 layers, 2×2 merge → 4096", n: true },
      ] },
    ],
    block: {
      title: "Layer",
      repeat: "× 45",
      stream: "4 mHC residual streams",
      note: "Layers 0–2: dense SwiGLU FFN (12,288) instead of MoE",
      branches: [
        {
          title: "Token mixer (34 KDA + 11 MLA-DSA)",
          steps: [
            { l: "mHC input mix → RMSNorm", s: "Sinkhorn-constrained", n: true },
            { l: "KDA: q, k, v → conv4 + SiLU", s: "q, k L2-norm; 64 heads × 128", n: true, o: "q, k, v [T, 64, 128]" },
            { l: "Gated delta rule", s: "decay −5σ(e^A g), β = σ(W x)", n: true, o: "[T, 64, 128]" },
            { l: "IndexPool top-2,048", s: "4 keys → 1 pool, top-512 pools + tail", n: true, o: "2,048 ids" },
            { l: "or NoPE MLA + DSA", s: "latent 512, 64 heads × 256, no RoPE", n: true, o: "[T, 64, 256]" },
            { l: "Output (KDA: σ-gated RMSNorm)" },
          ],
          merge: { l: "X ← B·X + C·h", s: "doubly stochastic B", n: true },
        },
        {
          title: "MoE",
          steps: [
            { l: "mHC input mix → RMSNorm", s: "Sinkhorn-constrained", n: true },
            { l: "Sigmoid router (FP32)", s: "+ bias → top-8 of 288, × 2.5", o: "8 ids + weights" },
            { row: [
              { l: "8 experts", s: "SwiGLU 2048, clamp 10", n: true, o: "8 × [T, 4096]" },
              { l: "1 shared expert", s: "SwiGLU, clamp 10", o: "[T, 4096]" },
            ] },
            { l: "Weighted sum" },
          ],
          merge: { l: "X ← B·X + C·h", s: "doubly stochastic B", n: true },
        },
      ],
    },
    outputs: [
      { l: "Merge 4 streams → RMSNorm", n: true },
      { row: [
        { l: "LM head", s: "untied" },
        { l: "MTP layer", s: "1" },
      ] },
    ],
  },


  qwen4max: {
    s: "B+C",
    caption: "One Qwen4-Max layer on a 4-branch Gated Residual. Qwen4-Max is API only and has no published config, so the layer count, widths, head counts and expert counts are not shown. The blog gives the layout: 3 Gated DeltaNet layers to 1 QSA layer, each followed by MoE, Gated Residual around every block, a 328B n-gram embedding into the second layer, and MTP modules. The mechanisms inside each box come from the open Qwen4 family code (transformers qwen4_exp), not from a Qwen4-Max config.",
    inputs: [
      { row: [
        { l: "Token embedding", s: "into 4 branches; size not published", n: true },
        { l: "N-gram embedding (layer 2)", s: "hashed n-grams, 328B parameters", n: true },
        { l: "Vision encoder", s: "details not published" },
      ] },
    ],
    block: {
      title: "Layer",
      repeat: "× n/d",
      stream: "4 residual branches (GR)",
      note: "Repeating unit: 3 Gated DeltaNet layers, then 1 QSA layer (blog) · every mixer is followed by MoE · layer count not published",
      branches: [
        {
          title: "Token mixer (3 GDN : 1 QSA)",
          steps: [
            { l: "GR read", s: "per-branch RMSNorm, σ-gated low-rank mix", n: true },
            { l: "GDN: q, k, v → conv4 + SiLU", s: "L2-norm q, k; head counts not published", n: true },
            { l: "Gated delta rule → σ-gated RMSNorm", s: "FP32 state, 128 × 128 per value head", n: true },
            { l: "QSA indexer", s: "pooled key blocks, top blocks + tail", n: true, o: "picked blocks" },
            { l: "or QSA: gated attention", s: "QK-norm, partial M-RoPE, σ output gate", n: true },
            { l: "Output projection" },
          ],
          merge: { l: "GR write", s: "block output scaled per branch", n: true },
        },
        {
          title: "MoE",
          steps: [
            { l: "GR read", s: "σ-gated mix of the branches", n: true },
            { l: "Router", s: "expert count and top-k not published", k: "route" },
            { l: "Routed experts", s: "SwiGLU in the family code; widths not published" },
            { l: "Weighted sum" },
          ],
          merge: { l: "GR write", s: "per-branch scale", n: true },
        },
      ],
    },
    outputs: [
      { l: "Final GR read (replaces final norm)", n: true },
      { row: [
        { l: "LM head", s: "tied or untied not published" },
        { l: "MTP modules", s: "fed the 4-branch stream before the final GR read; count n/d", n: true },
      ] },
    ],
  },
  qwen435: {
    s: "C",
    base: "Qwen3.8-Flash-Next",
    caption: "One Qwen4-35B-A3B layer, repeated 40 times on a 4-branch Gated Residual. The mechanisms are Qwen3.8-Flash-Next's (transformers' qwen4_moe subclasses qwen4_exp unchanged); orange tags mark the sizes that differ. Three of four layers use Gated DeltaNet and the fourth Qwen Sparse Attention; a hashed bigram/trigram embedding is added at layer 2. Built from config.json and the transformers code.",
    inputs: [
      { row: [
        { l: "Token embedding", s: "248,320 × 2048, into 4 branches", n: true, c: "changed" },
        { l: "N-gram embedding (layer 2)", s: "2- and 3-gram hashes, 20B", n: true, c: "changed" },
        { l: "Vision encoder", s: "27 layers × 1152, patch 16", c: "changed" },
      ] },
    ],
    block: {
      title: "Layer",
      repeat: "× 40",
      stream: "4 residual branches (GR)",
      note: "Layers 4, 8, … 40 use QSA; the rest Gated DeltaNet · every FFN is MoE",
      branches: [
        {
          title: "Token mixer (30 GDN + 10 QSA)",
          steps: [
            { l: "GR read", s: "per-branch RMSNorm, σ gate (rank 256), mean", n: true, c: "changed" },
            { l: "GDN: q, k, v → conv4 + SiLU", s: "16 QK / 32 V heads × 128, L2-norm q, k", n: true, c: "changed", o: "q, k [T, 16, 128] · v [T, 32, 128]" },
            { l: "Gated delta rule → σ-gated RMSNorm", s: "FP32 state", n: true, o: "[T, 4096]" },
            { l: "QSA indexer", s: "4-token pooled keys, top-512 blocks + tail", n: true, o: "top-512 blocks" },
            { l: "or QSA: gated attention", s: "16 Q / 2 KV × 256, partial M-RoPE", n: true, c: "changed", o: "[T, 4096]" },
            { l: "Output projection" },
          ],
          merge: { l: "GR write: Rᵢ += sᵢ·y", s: "sᵢ = 2σ(·) per branch, no mixing", n: true },
        },
        {
          title: "MoE",
          steps: [
            { l: "GR read", s: "elementwise σ gate", n: true },
            { l: "Softmax router", s: "top-8 of 256", c: "changed", o: "8 ids + weights" },
            { row: [
              { l: "8 experts", s: "SwiGLU 512", c: "changed", o: "8 × [T, 2048]" },
              { l: "1 shared expert", s: "SwiGLU 512, σ-gated", c: "changed", o: "[T, 2048]" },
            ] },
            { l: "Weighted sum" },
          ],
          merge: { l: "GR write", s: "per-branch scalar", n: true },
        },
      ],
    },
    outputs: [
      { l: "Final GR read (replaces final norm)", n: true },
      { row: [
        { l: "LM head", s: "untied" },
        { l: "MTP (QSA)", s: "1 layer, multi-step", n: true },
      ] },
    ],
  },


  qwen38fn: {
    s: "R+C",
    caption: "One Qwen3.8-Flash-Next layer, repeated 48 times on a 4-branch Gated Residual. Each sublayer reads the branches through an elementwise sigmoid gate and writes its output back to every branch with a per-branch scalar. Three of four layers use Gated DeltaNet; the fourth uses Qwen Sparse Attention. A hashed bigram/trigram embedding is added at layer 2.",
    inputs: [
      { row: [
        { l: "Token embedding", s: "248,320 × 2560, copied to 4 branches", n: true },
        { l: "N-gram embedding (layer 2)", s: "2- and 3-gram hashes, 51B, host memory", n: true },
      ] },
    ],
    block: {
      title: "Layer",
      repeat: "× 48",
      stream: "4 residual branches (GR)",
      note: "Layers 3, 7, … 47 use QSA; the rest Gated DeltaNet · every FFN is MoE",
      branches: [
        {
          title: "Token mixer (36 GDN + 12 QSA)",
          steps: [
            { l: "GR read", s: "per-branch RMSNorm, σ gate (rank 320), mean", n: true },
            { l: "GDN: q, k, v → conv4 + SiLU", s: "16 QK / 48 V heads × 128, L2-norm q, k", n: true, o: "q, k [T, 16, 128] · v [T, 48, 128]" },
            { l: "Gated delta rule → σ-gated RMSNorm", s: "FP32 state", n: true, o: "[T, 6144]" },
            { l: "QSA indexer", s: "4-token pooled keys, top-512 blocks + tail", n: true, o: "top-512 blocks" },
            { l: "or QSA: gated attention", s: "24 Q / 2 KV × 256, partial M-RoPE", n: true, o: "[T, 6144]" },
            { l: "Output projection" },
          ],
          merge: { l: "GR write: Rᵢ += sᵢ·y", s: "sᵢ = 2σ(·) per branch, no mixing", n: true },
        },
        {
          title: "MoE",
          steps: [
            { l: "GR read", s: "elementwise σ gate", n: true },
            { l: "Softmax router", s: "top-10 of 512", o: "10 ids + weights" },
            { row: [
              { l: "10 experts", s: "SwiGLU 640", o: "10 × [T, 2560]" },
              { l: "1 shared expert", s: "SwiGLU 640", o: "[T, 2560]" },
            ] },
            { l: "Weighted sum" },
          ],
          merge: { l: "GR write", s: "per-branch scalar", n: true },
        },
      ],
    },
    outputs: [
      { l: "Final GR read (replaces final norm)", n: true },
      { row: [
        { l: "LM head", s: "untied" },
        { l: "MTP (QSA)", s: "reuses top-k indices", n: true },
      ] },
    ],
  },


  qwen3827: {
    s: "C",
    caption: "One Qwen3.8-27B layer, repeated 64 times. Three of every four layers use Gated DeltaNet; the fourth uses gated softmax attention with partial M-RoPE. Every layer has the same dense SwiGLU FFN.",
    inputs: [
      { row: [
        { l: "Token embedding", s: "248,320 × 5120" },
        { l: "Vision encoder", s: "27-layer ViT, 2×2 merge → 5120" },
      ] },
    ],
    block: {
      title: "Decoder layer",
      repeat: "× 64",
      stream: "residual stream",
      note: "Layers 3, 7, … 63 use gated attention; the rest Gated DeltaNet",
      branches: [
        {
          title: "Token mixer (48 GDN + 16 attention)",
          steps: [
            { l: "RMSNorm", s: "zero-centered (1 + w)", n: true },
            { l: "GDN: q, k, v → conv4 + SiLU", s: "16 QK / 48 V heads × 128, L2-norm q, k", n: true, o: "q, k [T, 16, 128] · v [T, 48, 128]" },
            { l: "Gated delta rule → SiLU-gated RMSNorm", s: "FP32 state", n: true, o: "[T, 6144]" },
            { l: "or gated attention", s: "24 Q / 4 KV × 256, QK-norm, RoPE on 64 dims", n: true, o: "[T, 6144]" },
            { l: "× σ(gate) → output projection", s: "attention layers", n: true },
          ],
          merge: { l: "+ residual" },
        },
        {
          title: "Dense FFN",
          steps: [
            { l: "RMSNorm", s: "zero-centered (1 + w)", n: true },
            { l: "SwiGLU", s: "5120 → 17,408 → 5120" },
          ],
          merge: { l: "+ residual" },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { row: [
        { l: "LM head", s: "untied" },
        { l: "MTP layer", s: "multi-step" },
      ] },
    ],
  },


  step5: {
    s: "C",
    caption: "One Step 5 Preview layer, repeated 92 times with an FP32 residual stream. Three of every four layers attend over the last 512 tokens; the fourth is global but sparse, attending to the 512 highest-scoring 8-token regions per KV group. Every attention output passes a per-head sigmoid gate.",
    inputs: [
      { row: [
        { l: "Token embedding", s: "128,896 × 4096" },
        { l: "Perception Encoder", s: "47 layers, width 1536", n: true },
      ] },
    ],
    block: {
      title: "Decoder layer",
      repeat: "× 92",
      stream: "residual stream, FP32",
      note: "Global sparse at layers 3, 7, … 91 · dense FFN (13,824) at layers 0–2 and 91",
      branches: [
        {
          title: "Attention (69 SWA + 23 sparse global)",
          steps: [
            { l: "RMSNorm", s: "zero-centered, FP32", n: true },
            { l: "Q, K, V + QK-norm", s: "64 Q / 4 KV, d = 192", o: "q [T, 64, 192] · kv [T, 4, 192]" },
            { l: "Region indexer (global layers)", s: "8-token regions, top-512 per KV group", n: true, o: "top-512 regions" },
            { l: "SWA 512, full RoPE θ 10k", s: "or global: RoPE on 64 dims, θ 10M", n: true, o: "[T, 64, 192]" },
            { l: "× σ(g) per head → output projection", n: true },
          ],
          merge: { l: "+ residual (FP32)", n: true },
        },
        {
          title: "MoE",
          steps: [
            { l: "RMSNorm", s: "zero-centered, FP32", n: true },
            { l: "Sigmoid router (FP32)", s: "+ bias → top-8 of 352, × 3.0", o: "8 ids + weights" },
            { row: [
              { l: "8 experts", s: "SwiGLU 1536, clamp 7", n: true, o: "8 × [T, 4096]" },
              { l: "1 shared expert", s: "SwiGLU 1536, clamp 7", n: true, o: "[T, 4096]" },
            ] },
            { l: "Weighted sum" },
          ],
          merge: { l: "+ residual (FP32)", n: true },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { row: [
        { l: "LM head", s: "untied" },
        { l: "3 MTP layers", s: "3 draft tokens", n: true },
      ] },
    ],
  },


  mimo26f: {
    s: "R+C",
    caption: "One MiMo-V2.6-Flash layer, repeated 48 times. 39 layers attend over a 128-token window with a learned sink logit per head; 9 are global with RoPE θ = 10M on a third of the head dims. Every layer after the first is a 256-expert MoE with no shared expert.",
    inputs: [
      { row: [
        { l: "Token embedding", s: "152,576 × 4096" },
        { l: "MiMo-ViT + audio encoders", s: "681M ViT, RVQ audio tokenizer", n: true },
      ] },
    ],
    block: {
      title: "Decoder layer",
      repeat: "× 48",
      stream: "residual stream",
      note: "Global at 0, 5, 11, … 47 · layer 0 dense FFN (16,384)",
      branches: [
        {
          title: "Attention (39 SWA + 9 global)",
          steps: [
            { l: "RMSNorm" },
            { l: "Q, K, V", s: "64 Q; 8 KV (SWA) or 4 KV (global); QK 192, V 128", o: "q 64×192 · kv 8 or 4 heads" },
            { l: "V × 0.707", n: true },
            { l: "Partial RoPE (64 of 192)", s: "θ 10k SWA · 10M global", n: true },
            { l: "SWA 128 + sink logit", s: "global layers: no sink", n: true, o: "[T, 64, 128]" },
            { l: "Output projection" },
          ],
          merge: { l: "+ residual" },
        },
        {
          title: "MoE",
          steps: [
            { l: "RMSNorm" },
            { l: "Sigmoid router + bias", s: "top-8 of 256, frozen in RL", n: true, o: "8 ids + weights" },
            { l: "8 experts, no shared", s: "SwiGLU 2048", n: true, o: "8 × [T, 4096]" },
            { l: "Weighted sum" },
          ],
          merge: { l: "+ residual" },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { row: [
        { l: "LM head", s: "untied" },
        { l: "DFlash drafter", s: "5 SWA layers, 7 tokens", n: true },
      ] },
    ],
  },


  hy4: {
    s: "C",
    caption: "One Hy4-preview layer, repeated 78 times on four iHC residual streams. Every layer is MLA with DeepSeek Sparse Attention over the top 2,048 tokens, a learned sink and an elementwise sigmoid output gate; 21 layers compute the indexer and the rest reuse it.",
    inputs: [{ l: "Token embedding", s: "120,832 × 6144, copied to 4 streams" }],
    block: {
      title: "Layer",
      repeat: "× 78",
      stream: "4 iHC residual streams",
      note: "Layer 0: dense FFN (18,432) · indexer in 21 layers, reused in 57",
      branches: [
        {
          title: "Gated MLA + DSA",
          steps: [
            { l: "iHC read → RMSNorm", s: "σ-weighted mix of 4 streams", n: true },
            { l: "MLA projections", s: "q LoRA 2048, KV latent 512 + 64 RoPE", o: "q [T, 64, 256] · c [T, 512 + 64]" },
            { l: "DSA indexer / IndexCache", s: "32 × 128, top-2048", n: true, o: "2,048 ids" },
            { l: "Sparse attention + sink", s: "64 heads, QK 256, V 256", n: true, o: "[T, 64, 256]" },
            { l: "× σ(W_g x), elementwise", s: "per head and channel", n: true, o: "[T, 16384]" },
            { l: "Output projection" },
          ],
          merge: { l: "X ← X + 2σ(·)·h", s: "identity, no Sinkhorn mixing", n: true },
        },
        {
          title: "MoE",
          steps: [
            { l: "iHC read → RMSNorm", n: true },
            { l: "Sigmoid router + bias", s: "top-8 of 256, × 2.827", o: "8 ids + weights" },
            { row: [
              { l: "8 experts", s: "SwiGLU 2048, clamp 10", n: true, o: "8 × [T, 6144]" },
              { l: "1 shared expert", s: "SwiGLU", o: "[T, 6144]" },
            ] },
            { l: "Weighted sum" },
          ],
          merge: { l: "X ← X + 2σ(·)·h", n: true },
        },
      ],
    },
    outputs: [
      { l: "Merge 4 streams → RMSNorm", n: true },
      { row: [
        { l: "LM head", s: "FP32", n: true },
        { l: "MTP layer", s: "1" },
      ] },
    ],
  },


  motif3: {
    s: "R+C",
    caption: "One Motif 3 layer, repeated 53 times on four mHC residual streams. Every fourth layer attends globally and the rest use a 128-token window, both with GDLA: signal heads minus λ times shared noise heads, over one compressed KV latent, then an elementwise sigmoid gate. Experts use per-expert PolyNorm activations.",
    inputs: [{ l: "Token embedding", s: "220,160 × 4096 (SuperBPE)" }],
    block: {
      title: "Layer",
      repeat: "× 53",
      stream: "4 mHC residual streams",
      note: "Full attention at 0, 4, … 52 · layers 0–1 dense FFN (12,288)",
      branches: [
        {
          title: "GDLA (14 full + 39 SWA 128)",
          steps: [
            { l: "mHC read → RMSNorm", n: true },
            { row: [
              { l: "Query latent 1024", s: "→ 64 signal + 16 noise heads", o: "q [T, 80, 192]" },
              { l: "KV latent 512 + RoPE key", s: "→ 16 shared KV heads", n: true, o: "k 16×192 · v 16×128" },
            ] },
            { l: "Signal − λ·noise", s: "λ = σ(xW_λ) per head", n: true, k: "core", o: "[T, 64, 128]" },
            { l: "× σ(gate) elementwise", s: "from the query latent", n: true },
            { l: "Output projection", s: "64 × 128 → 4096" },
          ],
          merge: { l: "mHC write", s: "post-scale annealed 2 → 1", n: true },
        },
        {
          title: "MoE",
          steps: [
            { l: "mHC read → RMSNorm", n: true },
            { l: "Sigmoid router (FP32)", s: "+ bias → top-8 of 384, × 2.0", o: "8 ids + weights" },
            { row: [
              { l: "8 experts", s: "PolyNorm GLU 1280, per-expert", n: true, o: "8 × [T, 4096]" },
              { l: "1 shared expert", s: "PolyNorm GLU", o: "[T, 4096]" },
            ] },
            { l: "Weighted sum" },
          ],
          merge: { l: "mHC write", n: true },
        },
      ],
    },
    outputs: [
      { l: "Merge streams → RMSNorm" },
      { row: [
        { l: "LM head", s: "untied" },
        { l: "MTP layer", s: "1, frozen in RL" },
      ] },
    ],
  },


  laguna: {
    s: "C",
    caption: "One Laguna S 2.1 layer, repeated 48 times. Every fourth layer attends globally with 48 query heads; the others use a 512-token window with 72 query heads. Each head's output is scaled by a softplus gate, and the FFN is a 256-expert MoE with one shared expert.",
    inputs: [{ l: "Token embedding", s: "100,352 × 3072" }],
    block: {
      title: "Decoder layer",
      repeat: "× 48",
      stream: "residual stream",
      note: "Global at 0, 4, … 44 · layer 0 dense FFN (12,288)",
      branches: [
        {
          title: "Attention (12 global + 36 SWA 512)",
          steps: [
            { l: "RMSNorm" },
            { l: "Q, K, V + QK-norm", s: "48 Q (global) or 72 Q (SWA) / 8 KV, d = 128", n: true, o: "q 48 or 72 × 128 · kv 8 × 128" },
            { l: "RoPE", s: "global: half dims, θ 500k, YaRN ×128 · SWA: θ 10k", n: true },
            { l: "Attention", s: "global or window 512", o: "[T, 48 or 72, 128]" },
            { l: "× softplus(W_g x) per head", n: true },
            { l: "Output projection" },
          ],
          merge: { l: "+ residual" },
        },
        {
          title: "MoE",
          steps: [
            { l: "RMSNorm" },
            { l: "Sigmoid router + bias", s: "top-10 of 256, renormalized", o: "10 ids + weights" },
            { row: [
              { l: "10 experts × 2.5", s: "SwiGLU 1024", n: true, o: "10 × [T, 3072]" },
              { l: "1 shared expert", s: "SwiGLU 1024", o: "[T, 3072]" },
            ] },
            { l: "Sum" },
          ],
          merge: { l: "+ residual" },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { row: [
        { l: "LM head", s: "untied" },
        { l: "DFlash drafter", s: "separate model", n: true },
      ] },
    ],
  },


  lfm25: {
    s: "R+C",
    caption: "One LFM2.5-8B-A1B layer, repeated 24 times. Most layers mix tokens with a double-gated 3-tap convolution; six use grouped-query attention. Layers 0–1 have a dense SwiGLU FFN and the rest a 32-expert MoE.",
    inputs: [{ l: "Token embedding", s: "128,000 × 2048, tied to the head" }],
    block: {
      title: "Decoder layer",
      repeat: "× 24",
      stream: "residual stream",
      note: "Attention at 2, 6, 10, 14, 18, 21 · layers 0–1 dense FFN (7,168)",
      branches: [
        {
          title: "Token mixer (18 conv + 6 GQA)",
          steps: [
            { l: "RMSNorm" },
            { l: "Project to B, C, x", s: "3 × 2048", n: true, o: "B, C, x [T, 2048]" },
            { l: "C ⊙ conv₃(B ⊙ x)", s: "depthwise causal, length 3", n: true, o: "[T, 2048]" },
            { l: "or GQA + QK-norm", s: "32 Q / 8 KV × 64, RoPE θ 5M", o: "[T, 32, 64]" },
            { l: "Output projection" },
          ],
          merge: { l: "+ residual" },
        },
        {
          title: "MoE",
          steps: [
            { l: "RMSNorm" },
            { l: "Sigmoid router + expert bias", s: "top-4 of 32, renormalized", o: "4 ids + weights" },
            { l: "4 experts", s: "SwiGLU 1792", o: "4 × [T, 2048]" },
            { l: "Weighted sum" },
          ],
          merge: { l: "+ residual" },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { l: "LM head", s: "tied to the embedding" },
    ],
  },


  smollm3: {
    s: "B+C",
    caption: "One SmolLM3 layer, repeated 36 times: a Llama-style block with grouped-query attention and a SwiGLU FFN. Every fourth layer skips RoPE entirely.",
    inputs: [{ l: "Token embedding", s: "128,256 × 2048, tied" }],
    block: {
      title: "Decoder layer",
      repeat: "× 36",
      stream: "residual stream",
      note: "Layers 3, 7, … 35: no RoPE (NoPE)",
      branches: [
        {
          title: "Attention",
          steps: [
            { l: "RMSNorm" },
            { l: "Q, K, V projections", s: "16 Q / 4 KV, d = 128", o: "q [T, 16, 128] · kv [T, 4, 128]" },
            { l: "RoPE θ 5M, or none", s: "NoPE every 4th layer", n: true },
            { l: "Causal attention", s: "intra-document mask in training", n: true, o: "[T, 16, 128]" },
            { l: "Output projection" },
          ],
          merge: { l: "+ residual" },
        },
        {
          title: "Dense FFN",
          steps: [
            { l: "RMSNorm" },
            { l: "SwiGLU", s: "2048 → 11,008 → 2048" },
          ],
          merge: { l: "+ residual" },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { l: "LM head", s: "tied to the embedding" },
    ],
  },


  olmicro: {
    s: "R+C",
    caption: "One Olmicro 2.7B layer, repeated 30 times; every size uses the same layer. Four of every five layers are Gated DeltaNet and the fifth is gated softmax attention with no positional encoding. Every sublayer is normalized on its input and its output (peri-norm), and the embeddings are RMS-normalized before the first layer.",
    inputs: [
      { l: "Token embedding", s: "100,352 × 1536, untied" },
      { l: "× √d, then RMSNorm", s: "embedding norm", n: true },
    ],
    block: {
      title: "Decoder layer",
      repeat: "× 30",
      stream: "residual stream",
      note: "Attention at layers 4, 9, … 29; Gated DeltaNet elsewhere",
      branches: [
        {
          title: "Token mixer (24 GDN + 6 attention)",
          steps: [
            { l: "RMSNorm", s: "on the input" },
            { l: "GDN: q, k, v, each conv4 + SiLU", s: "16 heads, key 128, value 256", n: true, o: "q, k [T, 16, 128] · v [T, 16, 256]" },
            { l: "Gated delta rule, β = 2σ(b)", s: "negative eigenvalues; FP32 state", n: true, o: "[T, 16, 256]" },
            { l: "SiLU-gated RMSNorm → out proj", s: "GDN layers", n: true, o: "[T, 1536]" },
            { l: "or attention, no RoPE", s: "16 Q / 8 KV × 128, per-head QK-norm", n: true, o: "[T, 16, 128]" },
            { l: "× σ(gate) → output projection", s: "elementwise, FP32", n: true },
            { l: "RMSNorm on the output", s: "peri-norm", n: true },
          ],
          merge: { l: "+ residual" },
        },
        {
          title: "Dense FFN",
          steps: [
            { l: "RMSNorm", s: "on the input" },
            { l: "SwiGLU", s: "1536 → 12,288 → 1536 (8 × d)", n: true },
            { l: "RMSNorm on the output", s: "peri-norm", n: true },
          ],
          merge: { l: "+ residual" },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { l: "LM head", s: "untied, z-loss 1e-5 in training" },
    ],
  },

  olmo3: {
    s: "R+C",
    caption: "One Olmo 3 32B layer, repeated 64 times. Three of every four layers attend over a 4,096-token window and every fourth is global. Following OLMo 2, the RMSNorm sits on each sublayer's output rather than its input, and queries and keys are normalized.",
    inputs: [{ l: "Token embedding", s: "100,278 × 5120, untied" }],
    block: {
      title: "Decoder layer",
      repeat: "× 64",
      stream: "residual stream",
      note: "Full attention at 3, 7, … 63; sliding window 4,096 elsewhere",
      branches: [
        {
          title: "Attention (16 full + 48 SWA)",
          steps: [
            { l: "Q, K, V projections", s: "40 Q / 8 KV, d = 128", o: "q [T, 40, 128] · kv [T, 8, 128]" },
            { l: "QK-Norm", n: true },
            { l: "RoPE θ 500k", s: "YaRN ×8 on full layers only", n: true },
            { l: "Attention", s: "window 4,096 or full", o: "[T, 40, 128]" },
            { l: "Output projection", o: "[T, 5120]" },
            { l: "RMSNorm on the output", s: "reordered norm", n: true },
          ],
          merge: { l: "+ residual" },
        },
        {
          title: "Dense FFN",
          steps: [
            { l: "SwiGLU", s: "5120 → 27,648 → 5120", o: "[T, 5120]" },
            { l: "RMSNorm on the output", s: "reordered norm", n: true },
          ],
          merge: { l: "+ residual" },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { l: "LM head", s: "untied" },
    ],
  },


  ripple: {
    s: "B+C",
    caption: "One Ripple-65B layer, repeated 80 times. Every fifth layer is global and has no positional encoding; the rest attend over 1,024 tokens with RoPE. Values are projected from a learned mix of the layer input and the token embedding, the attention output is gated per channel, and both sublayers are normed before and after.",
    inputs: [{ l: "Token embedding × √5120", s: "100,352 × 5120, untied; also feeds V", n: true }],
    block: {
      title: "Decoder layer",
      repeat: "× 80",
      stream: "residual stream",
      note: "Global at 4, 9, … 79; sliding window 1,024 elsewhere",
      branches: [
        {
          title: "Attention (16 global + 64 SWA)",
          steps: [
            { l: "RMSNorm" },
            { row: [
              { l: "Q, K projections", s: "80 Q / 8 KV, d = 128", o: "q 80×128 · k 8×128" },
              { l: "V from x + embedding", s: "σ(λ)·x + (1 − σ(λ))·emb", n: true, o: "v [T, 8, 128]" },
            ] },
            { l: "QK-Norm", s: "per-head RMSNorm", n: true },
            { l: "RoPE θ 10k on SWA only", s: "global layers: NoPE", n: true },
            { l: "Attention", s: "window 1,024, or full", o: "[T, 80, 128]" },
            { l: "× σ(gate) per channel", s: "gate = W_g · normed x, FP32", n: true, o: "[T, 10240]" },
            { l: "Output projection", s: "10,240 → 5120", o: "[T, 5120]" },
            { l: "Post-norm", s: "RMSNorm (pre + post)", n: true },
          ],
          merge: { l: "+ residual" },
        },
        {
          title: "Dense FFN",
          steps: [
            { l: "RMSNorm" },
            { l: "SwiGLU, clamped at 20", s: "5120 → 40,960 → 5120", n: true },
            { l: "Post-norm", s: "RMSNorm (pre + post)", n: true },
          ],
          merge: { l: "+ residual" },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { row: [
        { l: "LM head", s: "untied, no softcap" },
        { l: "DFlash2 drafter", s: "separate 4B, 16-token blocks", n: true },
      ] },
    ],
  },


  lfm3: {
    s: "B+C",
    caption: "One LFM3-1.7B layer, repeated 24 times with sandwich norms. Over half the layers mix tokens with a gated 7-tap convolution; the rest use attention, alternating 256-token sliding windows and global layers whose heads rotate only half their dims. Every attention head's output passes a sigmoid gate.",
    inputs: [{ l: "Token embedding", s: "128,000 × 2048, tied" }],
    block: {
      title: "Decoder layer",
      repeat: "× 24",
      stream: "residual stream",
      note: "Global at 2, 6, … 22 · SWA 256 at 4, 8, … 20 · conv elsewhere",
      branches: [
        {
          title: "Token mixer (13 conv + 5 SWA + 6 global)",
          steps: [
            { l: "RMSNorm (pre)" },
            { l: "C ⊙ conv₇(B ⊙ x)", s: "gated short conv, length 7", n: true, o: "[T, 2048]" },
            { l: "or GQA + QK-norm", s: "16 Q / 4 KV × 128", o: "q 16×128 · kv 4×128" },
            { l: "RoPE", s: "global: half dims, θ 1M · SWA 256: full, θ 10k", n: true },
            { l: "× σ(gate) per head", n: true },
            { l: "RMSNorm (post)", s: "sandwich norm", n: true },
          ],
          merge: { l: "+ residual" },
        },
        {
          title: "Dense FFN",
          steps: [
            { l: "RMSNorm (pre)" },
            { l: "SwiGLU", s: "2048 → 7,680 → 2048" },
            { l: "RMSNorm (post)", s: "sandwich norm", n: true },
          ],
          merge: { l: "+ residual" },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { l: "LM head", s: "tied to the embedding" },
    ],
  },


  ml4: {
    s: "C",
    caption: "One Mistral Large 4 layer, repeated 72 times. Every layer is MLA with DeepSeek Sparse Attention and no query LoRA. The indexer reads the normed hidden state alongside Q and KV and picks the 2,048 tokens attention may use. Every fourth layer drops RoPE, 28 layers reuse the previous layer's picks, and 9 late NoPE layers read layer 35's cached latent but expand it with their own up-projection, so their keys and values are their own.",
    inputs: [{ row: [
      { l: "Token embedding", s: "204,800 × 6144" },
      { l: "Pixtral ViT + projector", s: "≈ 1.6B ViT → 2×2 merge → MLP", n: true },
    ] }],
    block: {
      title: "Decoder layer",
      repeat: "× 72",
      stream: "residual stream",
      note: "Layer 0: dense SwiGLU FFN (24,576) instead of MoE",
      branches: [
        {
          title: "MLA + DeepSeek Sparse Attention",
          steps: [
            { l: "RMSNorm" },
            { row: [
              { l: "Q: 6144 → 64 × 128", s: "full rank, no Q-LoRA", n: true, o: "q [T, 64, 128]" },
              { l: "KV latent 512 + 64", s: "RMSNorm, cached", n: true, o: "c [T, 512 + 64]" },
            ] },
            { l: "LeRoPE: YaRN × learned α", s: "q and k, 64 dims; none on NoPE layers", n: true },
            { l: "SSMax query scale", s: "q · (s·log(pos+1) + b) per head", n: true },
            { l: "K, V up-projection (kv_b)", s: "own weights; L39…71 expand L35's latent", n: true, o: "k, v [T, 64, 128]" },
            { l: "Indexer: top-2,048", s: "28 layers reuse", n: true, o: "2,048 ids" },
            { l: "Sparse attention", s: "64 heads over the 2,048 picked tokens", n: true, o: "[T, 64, 128]" },
            { l: "Output projection", s: "64 × 128 → 6144" },
          ],
          merge: { l: "+ residual" },
        },
        {
          title: "MoE (layers 1–71)",
          steps: [
            { l: "RMSNorm" },
            { l: "Softmax router (FP32)", s: "top-4 of 128, renormalized", o: "4 ids + weights" },
            { row: [
              { l: "4 SwiGLU experts", s: "6144 → 6144 → 6144", o: "4 × [T, 6144]" },
              { l: "1 shared expert", s: "SwiGLU 6144, unweighted", o: "[T, 6144]" },
            ] },
            { l: "Routed sum × 1.0 + shared", s: "weights apply to routed experts only" },
          ],
          merge: { l: "+ residual" },
        },
      ],
    },
    outputs: [
      { l: "Final RMSNorm" },
      { row: [
        { l: "LM head, softcap 30", s: "30 · tanh(z / 30), untied", n: true },
        { l: "DSpark drafter, 3 layers", s: "reads L1, 18, 36, 54, 71", n: true },
      ] },
    ],
  },
  mistral5: {
    s: "C",
    caption: "One Mistral 5 Flash block, drawn from Mistral's vLLM model code and params.json. All 52 blocks share three residual streams. Each sublayer reads a gated sum of the streams and writes its output back to all three, scaling the old value by a learned retention between 0.9 and 1. The mixer is Gated DeltaProduct in 40 blocks and NoPE sparse MQA in 12. In 36 blocks the FFN is a shortcut latent MoE: the routed experts read the block input before the mixer writes, while the shared expert reads after. Four blocks have a dense clamped-ReLU² FFN instead, and 12 GDP blocks have no FFN. Nano is the same block at width 3072.",
    inputs: [{ row: [
      { l: "Token embedding", s: "262,144 × 5632, copied to 3 streams", n: true },
      { l: "Pixtral ViT + merge", s: "30 layers × 2048, 2 × 2 patch merge" },
    ] }],
    block: {
      title: "Block",
      repeat: "× 52",
      stream: "3 residual streams",
      note: "40 GDP + 12 sparse MQA · 36 MoE, 4 dense, 12 no FFN",
      branches: [
        {
          title: "Token mixer (40 GDP or 12 sparse MQA)",
          steps: [
            { l: "Wide read + RMSNorm", s: "Σ σ(rₖ)·Sₖ over 3 streams", n: true, k: "norm" },
            { l: "GDP: q, 3 × (k, v, β), gate", s: "40 heads, conv 4, L2-norm q, k", n: true, o: "q [T, 40, 128] · k, v × 3 steps" },
            { l: "Decay, then 3 delta steps", s: "β = σ(·) < 1, FP32 state 64 × 128", n: true, k: "core", o: "[T, 40, 64]" },
            { l: "SiLU gate, then RMSNorm", s: "norm after the gate, per 64-dim group", n: true },
            { l: "Indexer: top-2,048", s: "8 heads × 128, FP8, own per layer", n: true, o: "2,048 ids" },
            { l: "or sparse MQA, NoPE", s: "32 Q / 1 KV × 256, FP8 KV cache", n: true, k: "core", o: "[T, 32, 256]" },
            { l: "Output projection", s: "→ 5632" },
          ],
          merge: { l: "Wide write: Sₖ ← γₖ·Sₖ + 2σ(wₖ)·y", s: "γₖ in (0.9, 1); static per layer", n: true },
        },
        {
          title: "Shortcut latent MoE (36 blocks)",
          steps: [
            { row: [
              { l: "Shortcut read + RMSNorm", s: "block input, before the mixer", n: true, k: "norm", o: "[T, 5632]" },
              { l: "Wide read + RMSNorm", s: "after the mixer's write", k: "norm", o: "[T, 5632]" },
            ] },
            { row: [
              { l: "σ router + latent down", s: "top-10 of 512 · 5632 → 1536", n: true, k: "route", o: "10 ids · [T, 1536]" },
              { l: "Shared expert up", s: "5632 → 7168, clamped ReLU²", n: true, k: "ffn" },
            ] },
            { row: [
              { l: "10 latent experts, MXFP4", s: "ReLU² 1536 → 7168 → 1536, then RMSNorm, up to 5632", n: true, k: "ffn", o: "[T, 5632]" },
              { l: "Shared expert down", s: "7168 → 5632", k: "ffn", o: "[T, 5632]" },
            ] },
            { l: "Routed × weights + shared", s: "renormalized scores × 3.16", k: "op" },
          ],
          merge: { l: "Wide write", s: "learned per stream", n: true },
        },
      ],
    },
    outputs: [
      { l: "Final wide read + RMSNorm", s: "replaces the final norm", n: true, k: "norm" },
      { row: [
        { l: "LM head, FP32 logits", s: "untied, 262,144" },
        { l: "MTP layer, 3 drafts", s: "sparse MQA + latent MoE", n: true },
      ] },
    ],
  },
};

/*
 * Whole-network stack diagrams, for models whose layers differ in role (not just
 * attention type). Each layer gets a mode; the renderer draws the columns, which
 * layers produce shared state, and the arrows between them. Built from config.json.
 */
window.STACKS = {
  dsv41: (function () {
    // From config.json: kv_source_layer_ids, index_source_layer_ids, compress_ratios, engram_layer_ids.
    const kvSrc = [2, 8, 14, 20];
    const idxSrc = [2, 8, 14, 20, 24, 28, 32, 36];
    const latest = (list, i) => list.filter((x) => x <= i).pop();
    const layers = Array.from({ length: 40 }, (_, i) => {
      if (i < 2) return { i, mode: "swa", t: "SWA only (window 128)" };
      const m = i < 20 ? 2 : 1;
      const kv = latest(kvSrc, i), idx = latest(idxSrc, i);
      if (kvSrc.includes(i))
        return { i, mode: "full", t: i === 20 ? "Full · m=1 · main KV from H19 · builds pool" : `Full · m=2 · makes main KV + top-512` };
      if (idxSrc.includes(i)) return { i, mode: "reindex", t: `Reindex · KV of L${kv} · own top-512 from pool` };
      return { i, mode: "reuse", t: `Reuse · KV of L${kv} · indices of L${idx}` };
    });
    return {
      s: "R+C",
      columns: [
        { title: "Causal encoder · L0–19", note: ["Prefill: every prompt token runs here", "8B active per token"], from: 0, to: 19 },
        { title: "Decoder · L20–39", note: ["Prefill: last 128 tokens only (bounded replay)", "Decode: every new token · 16B active"], from: 20, to: 39 },
      ],
      layers,
      kvSrc,
      reindex: [24, 28, 32, 36],
      pool: { from: 20, label: "candidate pool: 2,048 blocks × 8 = 16,384 positions" },
      engram: [1, 14],
      input: "Text + DeepSeek-ViT embeddings → 4 mHC residual streams",
      bridge: "H19 feeds L20: residual input + source of decoder main KV",
      output: ["Final RMSNorm → LM head", "DSpark drafter (reads L37–39)"],
      caption: "All 40 layers of DeepSeek-V4.1-Flash, bottom to top. Every layer computes its own query and 128-token SWA KV. Only 4 layers create the shared FP4 main KV, and 8 create top-512 indices; every other layer borrows them. The 20 decoder layers share one main KV, projected from the encoder's output, which is why prefill can stop after the encoder.",
    };
  })(),
  ml4: (function () {
    // From params.json / config.json: dsa.sharing (indexer_types), kv_sharing (kv_source_layers), nope pattern.
    const sharing = "full,full,full,full,full,full,full,full,full,full,full,full,full,full,full,full,full,shared,shared,full,full,shared,shared,full,full,shared,shared,full,full,shared,shared,full,full,shared,shared,full,full,shared,shared,full,full,shared,shared,full,full,shared,shared,full,full,shared,shared,full,full,shared,shared,full,full,shared,shared,full,full,shared,shared,full,full,shared,shared,full,full,shared,shared,full".split(",");
    const kvSource = "0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,35,40,41,42,35,44,45,46,35,48,49,50,35,52,53,54,35,56,57,58,35,60,61,62,35,64,65,66,35,68,69,70,35".split(",").map(Number);
    const nope = (i) => (i + 1) % 4 === 0; // no_rope_layer_interval = 4
    const lastFull = (i) => { let j = i; while (sharing[j] !== "full") j--; return j; };
    const isSource = (i) => kvSource.some((src, j) => j !== i && src === i);
    const layers = Array.from({ length: 72 }, (_, i) => {
      const pos = nope(i) ? "NoPE" : "RoPE";
      if (kvSource[i] !== i) return { i, mode: "reindex", t: `${pos} · KV of L${kvSource[i]} · own top-2048` };
      if (sharing[i] === "shared") return { i, mode: "reuse", t: `${pos} · own KV · top-k of L${lastFull(i)}` };
      if (isSource(i)) return { i, mode: nope(i) ? "nope" : "full", t: `${pos} · own KV, read by 9 more · own top-k` };
      return { i, mode: nope(i) ? "nope" : "full", t: `${pos} · own KV · own top-2048${i === 0 ? " · dense FFN" : ""}` };
    });
    return {
      s: "R+C",
      columns: [
        { title: "Layers 0–35", note: ["Every layer caches its own MLA latent", "L0 dense FFN; L1–71 MoE, 128 → 4 + 1 shared"], from: 0, to: 35 },
        { title: "Layers 36–71", note: ["NoPE layers 39, 43, …, 71 read L35's cache", "Two of every four layers reuse the indexer"], from: 36, to: 71 },
      ],
      layers,
      kvRails: false,
      legend: [["full", "RoPE: own KV, own indexer"], ["nope", "NoPE: own KV, own indexer"], ["reuse", "Own KV, reuses previous top-k"], ["reindex", "NoPE: KV of L35, own indexer"]],
      input: "Text + Pixtral image tokens",
      bridge: "L35 → L36",
      output: ["LM head, softcap 30", "DSpark drafter, 3 layers"],
      caption: "All 72 layers of Mistral Large 4, bottom to top. Each layer's role comes from three config fields: the NoPE pattern, indexer_types and kv_source_layers. The NoPE layers are the original full-attention layers; the others were 512-token sliding-window layers until the model surgery opened them (report §3). Only 63 layers store KV: the YOCO sharing that survived surgery has the 9 late NoPE layers attend over layer 35's latent, though each still picks its own top-2,048 tokens.",
    };
  })(),
};

// Mechanism close-ups drawn under a model's block diagram. Kind "gr": one Gated Residual (Qwen4
// family), drawn by grFigure in assets/app.js. d and r are null when the lab has not published them.
window.DETAILS = {
  mistral5: [{
    kind: "gdp",
    title: "Gated DeltaProduct, close up",
    s: "C+D",
    steps: 3, heads: 40, dk: 128, dv: 64, d: 5632, group: 64, floor: "−20",
    cmpTitle: "Gated DeltaNet, for comparison",
    cmp: { state: "dv × dk per head, FP32", norm: "RMSNorm(o) ⊙ SiLU(gate) in Qwen3-Next" },
    caption: "One head of one Gated DeltaProduct (GDP) layer in Mistral 5 Flash, processing one token, beside the one-step Gated DeltaNet used by the Qwen3-Next line. The state S is a 64 × 128 matrix per head that maps keys to values. Each token first decays it once, α = exp(−e^A·softplus(a + dt_bias)), floored at log α ≥ −20 in Flash (Nano has no floor). Then 3 delta-rule steps each overwrite what S returns for key kᵢ, moving it toward vᵢ by βᵢ = σ(·), which stays below 1, so no step flips the state's sign. q reads the state once, after the third step. Gated DeltaNet does the same with one step. Mistral's vLLM code runs each token as 3 consecutive gated delta-rule steps, with the decay on the first and q on the last (gdp.py, _expand_householder_updates). The output is multiplied by SiLU(gate) and then RMSNormed per 64-dim group (norm_before_gate=False); Qwen3-Next normalizes first. Sizes from params.json: 40 heads, k 128, v 64, 3 steps (num_householder). Derived: the state is 32 KiB per head in FP32, 50 MiB per sequence across 40 heads and 40 GDP layers (Nano: 24 heads × 32 layers, 24 MiB). The median half-life at zero input, read from the released A_log and dt_bias, is 15.1 tokens in Flash and 33.1 in Nano.",
  }],
  qwen435: [{
    kind: "gr",
    title: "Gated Residual, close up",
    s: "R+C+D",
    n: 4, d: 2048, r: 256, layers: 40,
    block: "The block",
    blockSub: "Gated DeltaNet, QSA or MoE, with no pre-norm of its own",
    head: "untied, 248,320 rows",
    caption: "One Gated Residual (GR) wrapped around one block. The residual state is 4 branches of 2048. The read normalises each branch on its own, predicts an elementwise sigmoid gate for every branch and channel from all four through a rank-256 bottleneck (d/8), gates the branches and averages them into the block's input (family report Eq. 30–32). The block's output goes back to every branch scaled by its own sᵢ = 2σ(Ww·R̂ / 4) (Eq. 33–34). The un-normalised branches pass the block untouched, and there is no branch-mixing matrix. Each GR holds about 4.2M weights (Wd and Wu 2.1M each, Ww 33K, gains 8K), so the 81 in the main model (two per layer plus the final read) come to about 343M; the MTP layer has 3 more. Mechanism from the family report §2.2 and transformers' Qwen4ExpTextGatedResidual; sizes from config.json and the weight index; weight counts derived.",
  }],
  qwen38fn: [{
    kind: "gr",
    title: "Gated Residual, close up",
    s: "R+C+D",
    n: 4, d: 2560, r: 320, layers: 48,
    block: "The block",
    blockSub: "Gated DeltaNet, QSA or MoE, with no pre-norm of its own",
    head: "untied, 248,320 rows",
    caption: "One Gated Residual (GR) wrapped around one block. The residual state is 4 branches of 2560. The read normalises each branch on its own, predicts an elementwise sigmoid gate for every branch and channel from all four through a rank-320 bottleneck (d/8), gates the branches and averages them into the block's input (report Eq. 30–32). The block's output goes back to every branch scaled by its own sᵢ = 2σ(Ww·R̂ / 4) (Eq. 33–34). The un-normalised branches pass the block untouched, and there is no branch-mixing matrix. Each GR holds about 6.6M weights (Wd and Wu 3.3M each, Ww 41K, gains 10K), so the 97 in the main model (two per layer plus the final read) come to about 641M. Mechanism from the report §2.2 and transformers' Qwen4ExpTextGatedResidual; sizes from config.json; weight counts derived.",
  }],
  qwen4max: [{
    kind: "gr",
    title: "Gated Residual, close up",
    s: "B+C",
    n: 4, d: null, r: null, layers: null,
    block: "The block",
    blockSub: "Gated DeltaNet, QSA or MoE, with no pre-norm of its own",
    head: "",
    caption: "One Gated Residual (GR) wrapped around one block. Qwen's blog confirms four branches, a GR around every token mixer and MoE block, and a final GR read before the head. The read and write math is drawn from the family's open code (transformers' qwen4_exp), not from Qwen4-Max's own config: the read normalises each branch on its own, predicts an elementwise sigmoid gate from all branches through a low-rank bottleneck, gates the branches and averages them; the write scales the block's output by one 2σ(·) scalar per branch. Qwen has not published Qwen4-Max's width d or gate rank r; both open models use r = d/8.",
  }],
};
