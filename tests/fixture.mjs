const strong = (text) => ({ text, highlight:true });
const part = (text) => ({ text });
const withExamples = (count) => Array.from({ length:count },(_, index) => ({
  en: [part('Test ' + (index+1) + ': A '),strong('highlighted phrase'),part(' appears here.')],
  ja: [part('表示検証用の'),strong('和訳'),part('です。')],
  explanation: [strong('構造化された強調'),part('を検証するための説明です。')],
  ...(index === 0 ? { pattern:'test pattern', note:'表示と長文の折り返しを確認します。' + 'longword'.repeat(60) } : {}),
}));
export function fixturePack(catalog) {
  const get = (id) => catalog.find((entry) => entry.id === id);
  return {
    schemaVersion:1, contentVersion:'fixture-v1',
    words: [
      { ...get('main:1'), core:[strong('一致'),part('を表すテスト項目。')], origin:'語源欄の表示検証。',
        meaning:'意味の広がり欄の表示検証。',
        pronunciations:['/əˈɡriː/','/əɡˈriː/'], forms:['動詞','名詞（表示テスト）','agree · agreed · agreeing'],
        senses:[
          { meaning:'テスト語義A', pos:'動詞',pattern:'agree with', examples:withExamples(2),
            children:[{ meaning:'下位語義',pos:'動詞',children:[{ meaning:'第3階層',examples:[] }] }] },
          { meaning:'テスト語義B', pos:'名詞',pattern:'test',note:'個別注記。' },
        ],
        synonyms:[{ term:'concur',note:'類義語欄の表示検証。' }], antonyms:[{ term:'disagree' }],
        derivatives:[{ term:'agreement' }], relatives:[{ term:'test relative',note:'語源関連語欄の表示検証。' }],
        translations:['同意する','一致する'] },
      { ...get('main:2'), core:'20件の例文を持つ表示テスト。', senses:[{ meaning:'反対する',examples:withExamples(20) }] },
      { ...get('main:3'), core:'55件の例文を持つ表示テスト。', senses:[{ meaning:'助言する',examples:withExamples(55) }] },
      { ...get('basic:2'), core:'基礎編番号の独立性を確認。', senses:[{ meaning:'存在する',examples:withExamples(2) }] },
    ],
  };
}
