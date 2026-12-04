# Vault 出典・根拠・著作権基準 v1.0-rc2

> **量産時の最新運用（2026-12-02）：** [1単語の生成フロー・簡易検証方針](GENERATION-WORKFLOW.md) を優先する。旧来の全件独立検証、複数資料による機械的な多重照合、個別の詳細検査記録は通常制作の必須条件としない。制作時の自己点検と疑義箇所の追加調査、バッチ単位の構造検査を基本とする。全語義・用法の網羅と出典・権利の原則は維持する。

> **2026-12-02 最新方針：** [教材設計思想・掲載形式](DESIGN-PHILOSOPHY.md) を優先する。採用した辞書の見出し全体を確認し、低頻度を含む全語義・下位語義・用法の対応表を作る。独自の概念構造と例文を作成するため、辞書の定義・順序・例文の転載を求めるものではない。既存の出典・権利基準は維持する。

## 資料の役割と優先度
- D: Cambridge Dictionary（https://dictionary.cambridge.org/dictionary/english/）、Oxford Advanced Learner's Dictionary（https://www.oxfordlearnersdictionaries.com/）、Longman（https://www.ldoceonline.com/）、Merriam-Webster（https://www.merriam-webster.com/）。語義・品詞・活用・IPA・構文・使用域は学習辞書を優先。米英差は対象地域の辞書で照合。
- G: Cambridge English Grammar Today（https://dictionary.cambridge.org/grammar/british-grammar/）。文型・機能語・誤用の確認。記述文法も必要に応じ利用。
- E: OED（https://www.oed.com/）、Merriam-Websterの語史、Etymonline（https://www.etymonline.com/）。歴史的主張は該当項目の確認が必要。後者は補助資料、論争・不一致は歴史辞書や研究へ。アクセス不能なら未確認。
- C: COCA/BNC等（https://www.english-corpora.org/）。連語・構文・文体を実例で確認。検索式、コーパス名、版・条件・件数を記録。未検索で頻度数値を出さない。コーパスの出現＝標準性とは限らない。
- 同義語は辞書の用法・比較記述と実例で比較。辞書間の語義分割の差は、文脈の意味差・構文制約を確認して学習上の区分を決める。発音・語史・標準性の異説は併記または保留。多数決で決めない。
## 今回確認した研究・制作への反映
- I. S. P. Nation, Knowing a word, https://doi.org/10.1017/9781009093873.003 ：形・意味・使用と受容/産出の観点を、見出し・意味・構文・連語・使用域の目標表へ変換。
- A. Tyler & V. Evans, The Semantics of English Prepositions (2003), https://www.cambridge.org/core/books/semantics-of-english-prepositions/039E17D16E88E1FA3B582EED8019A38C ：中心的意味、文脈解釈、独立語義を区別する分析を採用。全単語の単一コアを保証する理論としては使わない。
- A principled Cognitive Linguistics account of English phrasal verbs with up and out, https://www.cambridge.org/core/journals/language-and-cognition/article/principled-cognitive-linguistics-account-of-english-phrasal-verbs-with-up-and-out/BFC34113FA07418EFBAF90A997BE52A0 ：粒子と文脈の作用を区別し、語義判定の再現性を意識。
- Sweller, van Merriënboer & Paas, Cognitive Architecture and Instructional Design: 20 Years Later (2019), https://doi.org/10.1007/s10648-019-09465-5 ：冗長性を減らし英文・訳・解説を近接。教材の最適密度は試作で検証する（研究から最適文字数を断定しない）。
- 実用資料確認： https://dictionary.cambridge.org/grammar/british-grammar/agree ; https://dictionary.cambridge.org/dictionary/english/agree ; https://dictionary.cambridge.org/grammar/british-grammar/get ; https://dictionary.cambridge.org/grammar/british-grammar/take ; https://dictionary.cambridge.org/grammar/british-grammar/make ; https://dictionary.cambridge.org/grammar/british-grammar/a-an-the ; https://doi.org/10.1093/OED/3362671487 (awful)。上記は2026-12-01検索結果確認、個別の主張の全文照合とは区別する。
## 記録
語ごとに参照先URL、資料名、対象S/E/IPA/語源、確認日、確認範囲（本文/要約/未取得）、結論・異説を制作メモへ記録。共通資料は短いD/G/E/Cコードで再利用し、個別ページ/見出し語を付す。未取得URLは参照候補と明示。主要語義・文型・発音は最低一つの信頼できる辞書で直接確認、難例・異説・不確実な語源は第二資料で確認。全例文の独自作成を原則とし、疑わしい構文だけ追加コーパス検索。各語義の網羅確認は独立担当が別の辞書も参照。確認日を偽らない。
## 権利
辞書・教材・コーパスは事実確認に使い、定義・語義順・独自解説・例文・大量データのコピーや翻訳転載を行わない。独自の意味分類・日本語説明・英文を作成する。コーパスの文の保存・配布は規約に従い、教材へ貼らない。権利不明なソースは公開教材の素材として使わない。出典の表示は転載許諾の代替ではない。
既存 data/SOURCES.md のNGSL/NGSL-S帰属、CC BY-SA 4.0、抽出変更情報を保持する。https://creativecommons.org/licenses/by-sa/4.0/ を参照。公式原本との照合未実施、元2300語の出典・権利未確定は公開前の課題。基礎リストの改変版に適用される条件と独自教材・アプリの権利は切り分け、派生データの範囲や配布形態に疑義があれば公開前に確認。今回リストやライセンスファイルは変更しない。

## v1.0-rc1 実際の取得障害への対処
2026-12-02、Cambridgeの一部直接取得でHTTP 403を確認。代わりにMerriam-Websterの本文を取得し、Word History欄を参照した。検索抜粋のみは本文確認に昇格させない。情報不足のある語は未確認のまま記録する。information、I の語史は Etymonline の検索抜粋で確認した段階。I のMerriam-Webster本文は未取得。Cambridgeの文法・IPAの検索抜粋は限定的な補助に使用。個別語義・IPA・自然さの網羅的な照合は独立レビューで別途行う。
ソース記録には (1) URL (2) 取得日 (3) 本文/特定欄/抜粋/未取得 (4) 対象の主張 (5) 残る不確実性を残す。同じURLを複数語で利用する場合も確認範囲を個別に示す。未確認を自動合格にしない。

## 全面再制作の出典管理
旧試作の出典記録は履歴に保持。新たな主張まで確認済みとは扱わない。検索結果の抜粋は対象主張だけの限定証拠とし、リンクだけでは確認済みとしない。歴史的説明を現代の理解に接続する際は、説明モデルと史実を区別する。語史が不確かな場合は明示する。今回の再取得検査と限定出典照合の範囲はPILOT30-REVIEW.mdを参照。
