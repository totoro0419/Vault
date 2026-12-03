# コアイメージ基準の再分類（暫定初版）
全3016語。合意済みの3階層分類体系を維持（空分類も保持）。コアイメージ表現の規則照合、語別の明示判断、旧分類の補助を使用。品詞は旧分類を使用し、意味上の個別精査は未実施。review_recommended は優先再検討対象であり、それ以外も確定判定ではない。配列は新分類内で旧学習順を維持した暫定順。副分類は旧副分類と別コアの候補。合併・分割・再配列は後続工程。
- taxonomy.json：分類体系
- vocabulary.json / vocabulary.csv：全語の主分類・副分類・コア・元ID・判定方式
- VOCABULARY.md：分類別一覧
- validation.json：構造照合・集計
基本語はNGSL/NGSL-Sに由来。CC BY-SA 4.0の帰属・変更情報は data/SOURCES.md 参照。元リスト・コアは無変更。LEAP順は source=main、source_id 昇順。
