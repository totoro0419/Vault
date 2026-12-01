# 基礎単語リストの出典・抽出条件

対象: `basic_wordlist.txt`（既存の `wordlist.txt` は変更しない）

## 出典
- New General Service List (NGSL) 1.2 — Charles Browne, Brent Culligan, Joseph Phillips. https://www.newgeneralservicelist.com/new-general-service-list
  - 公式統計 CSV: https://www.newgeneralservicelist.com/s/NGSL_12_stats.csv
  - 実際に取得した公開ミラー: https://github.com/ryuhosoy/english-words-app/blob/main/NGSL_1.2_stats.csv
  - Git blob SHA: ecf29fb3cc46d7572062bf7b8f3671b5703f2585
- New General Service List – Spoken (NGSL-S) 1.2 — Charles Browne, Brent Culligan. https://www.newgeneralservicelist.com/ngsl-spoken
  - 公式統計 CSV: https://www.newgeneralservicelist.com/s/NGSL-Spoken_12_stats.csv
  - 実際に取得した公開ミラー（Word列のみ）: https://github.com/koba-ninkigumi/ngsl/blob/master/NGSL-Spoken_1.2_en.csv
  - Git blob SHA: d5bf2218cfc20a67b63f728cee50cc46c09ace1e

両リストのライセンス: Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0).
https://creativecommons.org/licenses/by-sa/4.0/
本基礎単語リストも CC BY-SA 4.0 で提供する。変更内容: 頻度上位の選択、リスト統合、既存語との重複除外、番号付与、訳・定義の除去。このライセンス表記は基礎単語リストに適用し、既存の wordlist.txt のライセンスを変更しない。

## 抽出・検証
- NGSL 1.2: SFI Rank 1–1000（順位の連続性を確認）
- NGSL-S 1.2: 全721見出し語（取得したファイルの順序）
- NGSL の順位順を優先し、NGSL-S 独自の語は末尾に元順序で追加。
- 比較時のみ前後空白を除き大文字小文字を同一視。出力は取得元の表記を維持。例: I、TRUE。活用形や英米綴りの独自統合は実施しない。
- 既存リスト blob SHA: f42bb3a469c3a4c032d29278f7278f494b089d78
- 既存リスト: 2300行。
- 2ソースの統合: 1078種類（重複643件除外）。
- 既存との重複: 362種類。
- 追加: 716件。連番1–716。UTF-8、LF、番号と見出し語をタブで区切る。
- 公式CSVへの直接アクセスができなかったため公開ミラーを使用。公式原本とのバイト単位比較は未実施。
- 抽出日: 2026-12-01。
