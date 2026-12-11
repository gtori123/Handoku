# Handoku · 判読

Handoku audits the reasoning in **already-written Japanese court judgments**. Select a review candidate to see its premises and conclusion beside the original sentences. Each citation carries a stable sentence ID and text offsets. For text PDFs, it also carries the extracted page number.

The Japanese interface runs in the browser. Opening the app loads a fictional judgment with a deliberately reversed conditional.

## Try it locally

From the repository root, start a static server with Python 3.

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open [the local app](http://localhost:8000/). Use `py` in place of `python` on Windows if the Python launcher is installed. The PDF worker, Japanese character maps and app code ship with the repository. No package installation, AI subscription or API key is required for the audit engine. Serve the files over localhost or HTTPS for JavaScript modules and Web Crypto.

**日本語クイックスタート**

1. 「判決文を開く」でPDF・テキストを選ぶか、日本語の本文を貼り付けて「監査を開始」を押します。裁判所の判断だけを抜粋した場合は、未確定の発言主体を補う欄を選べます。
2. 左の候補を選び、右の原文を照合します。「検証の内訳」には、使った式・命題の定義・真偽の組み合わせが表示されます。発言主体や形式化は編集できます。
3. 「レビューする」で指摘の採用・見送りと理由を記録します。「書き出す」でJSONを保存すれば作業を再開できます。Markdownには、第三者がたどれる引用と反例が入ります。

## Reproduce a counterexample

The built-in goods-delivery case marks these three sentences.

| Sentence | Reading | Formula |
| --- | --- | --- |
| S004 | A delivery implies that a receipt record exists. | A → B |
| S005 | There is a receipt record. | B |
| S006 | Therefore the delivery took place. | A |

Of four truth assignments, two satisfy both premises. One of those two makes the conclusion false: **A = false, B = true**. The reviewer can then ask whether the court gives another reason to exclude an independently generated record, or uses the record as probabilistic evidence. The app also includes a refund example in which modus ponens succeeds.

## What is checked

| Layer | Operation |
| --- | --- |
| Source and attribution | Preserves the input text. Tracks sentence ID, heading, page, and UTF-16 half-open offsets. Uses headings and reporting verbs to distinguish the court, parties, lower court, separate opinions and unresolved speakers. Reviewers can correct attribution. |
| Reconstructed inferences | Looks for explicit Japanese conditional clauses, repeated proposition wording and conclusion markers within one heading. Uses up to seven preceding court sentences. Omits common uncertainty markers and keeps the raw passages visible. |
| Propositional logic | Parses negation, conjunction, disjunction and right-associative implication. Enumerates up to 4,096 assignments over twelve variables. Checks premise consistency before distinguishing entailment and a counterexample. Reviewers may formulate another inference using any cited sentences. |
| Evidence and response | Flags some conflicting affirmations, amounts under the same description, evidence-of-absence transitions and amounts with no nearby evidence phrase. Character-trigram overlap helps locate possible responses to a party's submission. Each candidate provides a question for review. |
| Optional AI reading | A supported browser can run its on-device Japanese language model on a selected excerpt. Alternatively, copy a prompt to an AI of your choice and import its JSON. An import must match the document SHA-256 and cite exact substrings at permitted sentence IDs. Import rejects the entire batch on a broken anchor and deduplicates repeats. |
| Review output | Case JSON preserves the original text, attribution changes, human formalizations, AI readings and notes. Reopening verifies the fingerprint and recalculates rule-based results. Markdown records the evidence, formulae and review decisions. A Lean 4 file can be exported for one reconstructed inference. |

## Reading the results

The formal result is conditional on the chosen passages and on their translation into formulas. A countermodel identifies another logical possibility. Determining whether the factual record rules it out, and whether the judgment relies on inference to the best explanation, evidence thresholds or considerations of law, requires human review. A zero count can indicate limited automatic coverage. The app reports how many arguments it actually formalized in the **検証方法** dialog.

The text rules use a limited set of Japanese constructions. Unusual headings, paraphrases, cross-references, minority opinions, negation scope and omitted subjects can change the interpretation. The two built-in examples are synthetic regression cases. The separate public-judgment benchmark uses published court documents.

The PDF reader handles selectable text; pages with no extractable text are reported. Vertical text, tables, scans and complex layouts can require proofreading or separate OCR. Imported PDF citations refer to the extracted text layer. Input is limited to 25 MiB per file, 300,000 UTF-16 code units and 5,000 sentences.

## Public-judgment benchmark

The pilot tests 17 annotated issues across nine Japanese case families using 12 official PDFs. Fourteen issues compare specific reasons across court levels. Three local negative controls test whether a stated consideration or reply still triggers an alert. Each issue has an official page anchor, a rationale and a frozen rule-engine prediction. Open **評価セット** in the app to filter individual mistakes and follow the evidence.

| Evaluation unit | TP | FP | FN | TN | Precision | Recall |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Appellate comparison (14) | 1 | 0 | 6 | 7 | 1/1 | 1/7 |
| Local negative controls (3) | 0 | 3 | 0 | 0 | 0/3 | Undefined |
| All annotated issues (17) | 1 | 3 | 6 | 7 | 25.0% | 14.3% |

Three further alerts targeted unlabelled context passages. These counts concern designated passages in selected excerpts with supplied speaker roles. Independent legal annotators have yet to validate the labels.

`npm run benchmark:replay` scores the released predictions offline with Node.js. To run a fresh audit, install the pinned extraction dependency, restore excerpts from the court PDFs, then run the engine. Source hashes and passage hashes are checked. [Dataset card and reproduction commands](benchmark/README.md) · [Issue-level CSV](dist/downloads/handoku-benchmark.csv) · [Full results JSON](dist/benchmark-results.json)

## Batch audit with a local LLM

For an entire judgment, the repository includes a Node.js client for a locally installed Ollama model. Start Ollama, choose the name of an installed model that supports Japanese and structured output, then run the command below. Replace `MODEL_NAME` with the name shown by `ollama list`.

```sh
node scripts/ollama-audit.mjs judgment.txt MODEL_NAME reviewed.handoku.json
```

The client accepts text or a saved case. It sends document excerpts to the local Ollama service at `127.0.0.1:11434`, includes two preceding sentences of context at each chunk boundary, validates every quotation, and writes a new portable case. It retries a malformed response once. The input case and any existing output file are preserved. Open the resulting JSON in the browser to review the findings. Batch integrations are tested against a simulated provider. [Ollama structured outputs](https://docs.ollama.com/capabilities/structured-outputs)

## Tests and reproducibility

Run the JavaScript suite with Node.js 22 or later.

```sh
npm test
```

The suite covers valid and invalid forms, inconsistent premises, generated formula pairs, exact citation offsets, speaker boundaries, legal-text heuristics, AI imports, portable records and Lean export structure. Generated formula pairs are also compared against a separately implemented evaluator.

With the project Lean toolchain available, use the following command to generate and type-check four exported proofs: a counterexample, modus ponens, inconsistent premises and a compound formula.

```sh
npm run test:lean
```

The included GitHub checks run both suites on pushes and pull requests. The browser performs its own truth-table check. The optional Lean command invokes the Lean executable on the exported source; Lean is not embedded in the page. The counterexample export evaluates a concrete witness. The entailment export includes both the universal check and a satisfying assignment for the premises.

## GitHub Pages

The portable archive contains a complete repository under `handoku/`. Use the **contents** of that directory as the repository root, including `.github`. In the repository's Pages settings select **GitHub Actions**, then manually run **Publish Handoku to GitHub Pages**. The workflow tests the code, packages a source archive, and deploys `dist/`. Relative asset URLs support hosting under a repository subpath.

To create the same source archive locally, run `python scripts/package_source.py`. The output is `dist/downloads/handoku-source.zip`. The footer shows a download link when this file is available. The archive includes application code, tests, workflows and third-party notices. It omits hosting IDs, Git metadata, case records and generated archives.

## Data handling

The app keeps the current case in tab memory. Refreshing or closing the tab discards unsaved work. Case files and Markdown reports contain the selected judgment text and review notes. The optional on-device AI path uses the browser's local model. The external-AI workflow transfers text only when the user takes the copied prompt to the chosen provider. No analytics or document upload endpoint is included.

## Source layout

- `dist/audit.mjs` handles segmentation, attribution and rule-based extraction.
- `dist/logic.mjs` implements the parser, evaluator and countermodel search.
- `dist/casefile.mjs` validates evidence and portable cases, and generates Markdown and Lean output.
- `dist/documents.mjs` handles local PDF and text imports.
- `dist/app.mjs`, `dist/*dialog*.mjs`, `dist/formal-editor.mjs` and `dist/ui.mjs` implement the review interface.
- `test/` contains the Node.js regression suite.

## Licensing and dependencies

The project publisher can select a license for the original code. Bundled third-party files retain their own notices. [Third-party notices](THIRD_PARTY_NOTICES.md)

Technical references: [Lean 4 propositional logic](https://lean-lang.org/theorem_proving_in_lean4/Propositions-and-Proofs/) · [Chrome Prompt API](https://developer.chrome.com/docs/ai/prompt-api) · [GitHub Pages workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

