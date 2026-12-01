# Agent guide: Frontier LLM Catalogue

This repo is a static page comparing open-weight LLMs at config-file depth. All model facts live in `data/models.js`. The page is rendered by `assets/app.js` and bundled by `scripts/build.py`. See `README.md` for layout and views.

## Source provenance (mandatory)

Every fact must cite the highest-tier source that states it. Look at the sources in this order and stop at the first one that covers the fact:

| Tier | Code | Source |
|---|---|---|
| 1 | `R` | **Technical report** from the lab (paper or PDF). |
| 2 | `B` | **Official blog** from the lab: launch posts, engineering blogs and official methodology documents published on the lab's own site. |
| 3 | `C` | **Hugging Face model page and code**: the model card on Hugging Face, the model's implementation in the `huggingface/transformers` repo (`src/transformers/models/<model>/`), and the `config.json` and weight index in the model files. The lab's own reference implementation (for example Meta's TorchTitan model definition) also counts as tier 3 code. |
| 4 | `X` | **Other sources**: posts on X/Twitter, third-party blogs, inference-engine write-ups (vLLM, SGLang, llama.cpp, Baseten), news coverage, and blogs on huggingface.co written by Hugging Face staff rather than the lab. |
| — | `D` | **Derived**: values calculated on this page from cited sources. Show the formula, either in the fact itself or in the page's method notes. |

Rules:

1. **Search every tier before using a lower one.** Do not cite tier 4 for a fact until you have checked the report, the lab's blog posts, the Hugging Face model card, the transformers implementation and config.json. A gated `config.json` is not a reason to drop to tier 4: the transformers `configuration_<model>.py` and `modeling_<model>.py` usually carry the same values.
2. **Combine tiers when one source does not cover the whole fact.** Tag the fact with each code in tier order (for example `s: "B+C"`), and say in the text which part comes from which source.
3. **When tiers disagree, show the higher tier's value** and give the lower tier's value in the note (for example, Beam benchmarks use the launch-blog table and note the model card's number for the released weights).
4. **Classify by author, not by host.** A Hugging Face blog post written by Hugging Face staff is tier 4. The model card on huggingface.co is tier 3. A lab's own post on another domain (for example pytorch.org for Meta) is tier 2.
5. **Never present tier 4 as official.** If only tier 4 covers a fact, keep it and tag it `X` so the reader can see it is unconfirmed.
6. **List each model's `docs` in tier order**, using the same codes. The Sources section groups them by tier.
7. **Re-check for new tier 1 and tier 2 sources** whenever a model is updated. Labs often publish the technical report after launch. When one appears, re-source the facts it covers.

## Data conventions

- Facts are `{ v | t, s }` objects in `data/models.js`. `s` is a source code string from the table above.
- Benchmarks: each model's `benchSource` says where its scores come from and at what tier. Put the evaluation setting for each score in `n`. Set `cmp: false` on a row when the labs' protocols differ (for example with tools versus without).
- Each model has `refs` (per-section source links: `arch`, `pretrain`, `sft`, `rl`, `tricks`, `ablations`, `bench`) and `tricks` (training tricks with `cat`, `name`, `t`, `s`). Every section shows its refs under the heading, so add the report section and blog post a section draws on.
- Read the transformers `modular_<model>.py` / `modeling_<model>.py` (and any custom `modeling_*.py` in the model repo) for every model. Record anything that differs from a standard Llama-style block: norms, residual form, gating, router math, numerics kept in FP32, positional scheme, logit caps.
- `ablations` (optional) holds controlled comparisons the lab published: one change at a time on the lab's own setup. Each study has `title`, `s`, `setup` (what was held fixed and what a cell means), `cols`, `unit`, `rows` (`k`, `t`, `vs`, `v`, optional `ext` indexes for extrapolated cells, optional `digits` that override the column's, `verdict` kept/rejected, `note`), an optional `total` row, an optional `chart` (log-log `series` of `[x, y]` points) and `notes`. The page adds an Ablations section only when a model has one. When a value is read off a chart, say how in `setup` or a note and tag it `D` alongside the chart's source. Optional study fields: `heat` (`"ratio"`, the default, for ×-savings; `"delta"` for signed differences; `"none"`), `unit` and `digits` (a value or one per column), `best` (per column `"high"`/`"low"`, bolds the best cell) and `heads` (labels for the first three columns). Columns with no data in any row (`t`, `vs`, `verdict`) are left out, and `null` cells show a dash. A study with `cols: []` lists choices the lab tested without publishing numbers.
- `baseBench` (optional) holds a lab's own base-model table: `s`, `t` (source and protocol), `cols` (this model first, then the lab's baselines), `sizes`, and `rows` of `{ cat, k, set, v, fromOwn }`, where `fromOwn` lists the columns the lab copied from that baseline's own report. It replaces the shared `BASE_BENCHMARKS` table for that model.
- Each model's URL is `/<slug>`, with the slug made from its name. Set `slug` on the model only when the name makes a poor URL (for example `qwen38` uses `qwen3.8-max`). Keep slugs stable once published, since people share them.
- Block diagrams live in `data/diagrams.js` (one per model, drawn as inline SVG by `diagramFigure` in `assets/app.js`). Build them from the transformers model code. Mark a step `n: true` only when it departs from a standard Llama-style block, and keep labels short (the renderer squeezes text that overflows its box). When a model is an update of another model on the page, set `base` on its diagram to that model's name and tag each step that differs from the base with `c: "new"` or `c: "changed"`; the renderer outlines those steps and adds a legend entry.
- When layers play different roles across the network (for example DeepSeek-V4.1-Flash: encoder vs decoder, CSA2 Full / Reindex / Reuse, Engram layers), add a whole-network entry to `window.STACKS` in `data/diagrams.js`. Derive each layer's role from config.json fields, not by hand. The page then shows a "Layer stack" figure above the one-layer diagram.
- Layer layouts come from tier 3 code or config (`layer_types`, `layers_block_type`, or the reference code). The `layersNote` names the field used.
- When a model is out before its config.json (as Inkling 2 Small was for its first week, served on Tinker with weights pending), use the `attn` layer kind for attention whose local/global split is unpublished, set `kv: null` (the page then leaves the model out of the memory charts and says so) and leave out the block diagram until the model code is published. Facts backed out of indirect tier 3 code (such as the tinker-cookbook LoRA parameter table) are tagged `C+D`, and the note shows the arithmetic.
- A closed-weights model (such as Qwen4-Max, API only) gets a full listing when its architecture belongs to a family on the page. Say "API only" in `license`, use `layers: []` when the layer count is unpublished (the page then shows "n/d" and skips the layer strip), set `kv: null`, and write "Not published" for unknown specs. Mechanism detail taken from the family's open code is tagged `C` and the text says it is the family code, not the model's own config.
- A family released as one suite (such as Olmicro: five sizes, one recipe) gets one page. Describe one size, normally the largest, in `params`, `specs`, `layers`, `kv`, `paramBreakdown` and the diagram, and add `family` (`title`, `head`, `cols`, `hl`, `big`, `rows` of `{ g, k, v, s, note }`, `note`) to show every size side by side. `hl` is the index of the size the rest of the page describes, and `big` overrides the hero numbers (for example `275M–2.7B`). The `pretrain`, `sft` and `rl` sections can carry `tables` in the same shape. A base-only release with no post-trained scores puts its base table in `baseBench`, and the Benchmarks section then shows that table open.

## Workflow

1. Edit `data/models.js`.
2. Run `python3 scripts/build.py`.
3. Check the page in a browser at desktop and phone widths: `python3 scripts/serve.py` serves `dist/` at http://localhost:8765 and handles model paths.
4. Republish `build/artifact.html` to the existing artifact URL in the memory or README.
5. Commit the source and `dist/index.html` together. `dist/` is the folder the Cloudflare Worker serves (see `wrangler.jsonc`).
