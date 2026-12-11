# Handoku public-judgment benchmark

**判読・公開判例評価セット v1.0.0** examines whether an auditor directs attention to specific passages in previously written Japanese judgments. It contains 17 issues from nine case families and 12 Japanese Courts PDFs. The frozen baseline runs the deterministic Handoku 1.0.0 rules with known speaker roles. It uses no LLM.

## Reproduce the numbers

From the repository root with Node.js 22+:

```sh
npm run benchmark:replay
npm run benchmark:verify
```

Replay scores the archived predictions. Verify checks fingerprints and regenerates the public HTML, JSON and CSV in memory for bytewise comparison. Both work offline. Open **評価セット** from the running app, or read the CSV with a spreadsheet application. [Results with rationales (CSV)](../dist/downloads/handoku-benchmark.csv) · [Machine-readable results and fingerprints](../dist/benchmark-results.json)

For a **fresh engine run**, use Python 3.10+ with the pinned extractor in a virtual environment. Run these commands from the repository root. Windows users can use `py` instead of `python`.

```sh
python -m pip install -r benchmark/requirements.txt
python benchmark/prepare.py
npm run benchmark
```

The preparation step downloads roughly 12 MiB from the official Courts website. It verifies all 12 PDF fingerprints, all 40 input passage hashes and all 29 reference anchors before writing `benchmark/.cache/inputs.jsonl`. Each row has only an opaque item ID and ordered `{id,role,text}` passages. Reuse previously downloaded PDFs with `python benchmark/prepare.py --offline`. Supply `--pdf-dir DIRECTORY` to use your own identical copies. A source revision or an extraction mismatch raises an error. Reference annotations and the PDFs used for adjudication are excluded from the model input. For cases with a recap, the supplied input contains only the earlier reasons or arguments as reported by the reviewing court.

Save a new set of predictions to an unused path, then score it:

```sh
npm run benchmark -- my-predictions.jsonl
npm run benchmark:score -- my-predictions.jsonl
```

For an external system, pass only `inputs.jsonl` to its model. Return one JSON line per item. A finding names its primary passage, category and a short explanation. Allowed categories are `inference`, `scope`, `grounding`, `response` and `conflict`. Passage IDs restart at P1 in each item. An empty list is an explicit prediction of no alerts. A missing item, duplicate item ID, unknown passage or unknown category rejects the submission. A model may assign several findings to an item. Format examples:

```jsonl
{"id":"H01","findings":[]}
{"id":"H02","findings":[{"primary":"P3","category":"scope","title":"説明をここに記載"}]}
```

The two lines illustrate the interface. A submission needs all 17 IDs. `npm run benchmark:report` intentionally replaces the baseline snapshots and the static report after a fresh engine run. Use `npm run benchmark` for development comparisons.

## Reference standard

| Track | Unit and reference | Count |
| --- | --- | ---: |
| Separate judgments (`pair`) | Excerpts from an earlier judgment with a specific point rejected or supported in the independently sourced subsequent judgment. | 6 |
| Reasons reported on review (`recap`) | The later court's account of an earlier argument or reason, with the reviewing court's assessment withheld. | 8 |
| Local controls (`control`) | Real text containing a specified reason, calculation or response. An editor identified that evidence directly in the judgment. | 3 |

1. Each issue has a preselected primary passage or set of passages and one audit category. A positive appellate label requires a later majority decision to take issue with the specific reasoning. A negative appellate label requires affirmative support for that point. Support can be limited to the relevant premise, reasoning or need to decide an issue. A disposition by itself does not qualify.
2. A local negative is tied to a narrow claim about the presence of grounds or a reply. For example, H15 asks whether the court identifies any fee-setting considerations. The appropriateness of the precise fee is outside its label.
3. The issue selection, source spans, labels and case-family partition were fixed before the baseline run. Handoku's rule thresholds and inference logic were kept at engine version 1.0.0. The selections and labels were produced in a single AI-assisted annotation pass. No independent legal-expert annotation, agreement statistic or representative sampling is available.
4. At prediction time, passages are joined with a form feed. The existing app parser splits each passage into sentences. Curated speaker roles correspond to the app's reviewer attribution override. The engine receives every supplied passage in an item, but receives no target passage ID, gold category, rationale, title, later assessment or gold label. A dependency on other parts of the judgment may be lost. This is an excerpt-level task with supplied speaker attribution.
5. Main score (**triage**). An item receives one positive prediction if any finding's primary passage lies in its focus set. Other cited context and repeated findings do not increase counts. Each item receives exactly one TP, FP, FN or TN. Findings outside the target are reported per item and remain ungraded unless independently labelled in a different item. An issue-level TP verifies localization and does not grade the legal merit of the model's explanation.
6. The secondary score (**typed**) also requires the predicted category to match the reference category. An alert in a different category stays visible as a finding. Both tables are in the result JSON, under `summary[subset].triage` and `summary[subset].typed`.
7. Precision = TP/(TP+FP), recall = TP/(TP+FN), F1 = 2TP/(2TP+FP+FN), and false positive rate = FP/(FP+TN). Zero denominators are JSON `null` and are printed as a dash. Results use micro counts over annotated issues. Repeated issues in the same family are correlated. A public family-grouped development/evaluation split prevents related rulings from crossing the split. Both splits and their labels are visible. They are unsuitable for a claim of blind generalization once used to tune a system.

## Case coverage

| Case family | Issue IDs | Split | Record |
| --- | --- | --- | --- |
| Music schools | H01–H03, H17 | eval | Teacher and pupil performances as distinct issues, with three court levels. |
| Beauty roller patent | H04–H06, H15 | dev | Apportionment, the price difference, supply capacity and fee considerations. |
| Automobile liability insurance | H07, H16 | eval | Assessment basis and the relation between apportioned damages and prior payment. |
| Traffic injury claim | H08–H09 | dev | Order of set-off and a limitations defence which did not need resolution. |
| Promissory note | H10 | eval | Omission of a response to the allegation of deliberately bringing about a condition. |
| Apartment sale | H11 | eval | Legal protection of an expected recovery and the landowner's cooperation. A dissent is recorded in the rationale. |
| Nagoya criminal appeal | H12 | eval | The inference from an unusual request to knowledge of a particular possibility. |
| Credibility at arrest | H13 | dev | Whether calm behaviour at arrest weakens the defendant's account. |
| Agricultural land and mandate | H14 | eval | Benefit of the commissioned filing, type of action and filing deadline. |

**Reference localization.** `data/sources.json` identifies court, docket, decision date, official landing page, official PDF and its SHA-256. `data/passages.json` holds the input locators and speaker roles. `data/reference.json` holds the focus IDs, labels, adjudication locators and Japanese rationales separately. A reference may be in the same document as its input when the later court reports the earlier reasoning, or for a local control. The main appellate items have disjoint input and assessment spans within each item. The Nagoya decision has different dates on its court metadata and PDF, documented in its source record.

`from: [page, offset]` and `to: [page, offset]` identify half-open Unicode code-point ranges in normalized page text. Pages are 1-based PDF pages. The pinned PyMuPDF extractor uses text-stream order, NFC per line, removal of whitespace and removal of standalone 1–3-digit lines with optional hyphens. It concatenates the remaining lines and page segments without inserted characters. Punctuation, original spelling and masked quantities are retained. All PDF and extracted-passage fingerprints are SHA-256. The web report uses PDF page anchors and the JSON retains exact offsets. Speaker roles and paragraph breaks are editorial. The excerpts can include partial sentences. The original PDFs provide the surrounding context.

**Reading the baseline.** The upper-court comparison yielded one true positive and six missed issues. The sole targeted alert was in H10. Three alerts on context outside designated targets occurred across H01, H02 and H10. Each of the three local controls generated a false alert. These numbers measure the published excerpt protocol. Full-document attribution, optional AI, formalization by a reviewer and population-wide accuracy require separate evaluation.

