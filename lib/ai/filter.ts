/**
 * Shared post-processing filter for AI-generated text.
 * Removes thinking traces, LaTeX, pinyin abbreviations, AI filler words, etc.
 */
export function stripThinkingTraces(text: string): string {
  if (!text) return text;
  const cleaned = text
    .replace(/\$\$([^$]+)\$\$/g, "$1")    // 去掉 $$...$$ 的 $，保留内容
    .replace(/\$([^$]+)\$/g, "$1")        // 去掉 $...$ 的 $，保留内容
    .replace(/\*\*/g, "")                 // 去掉所有 **
    .replace(/\*(.*?)\*/g, "$1")          // 去掉 *文字* 的强调标记
    .replace(/^\s*\*\s+/gm, "")           // 去掉行首 * （列表标记）
    .replace(/^#{1,6}\s+/gm, "")          // 去掉行首 # （标题标记）
    .replace(/\\text\{[^}]*\}/g, "")      // 移除 \text{...}
    .replace(/\\mathbf\{[^}]*\}/g, "")    // 移除 \mathbf{...}
    .replace(/\\rightarrow/g, "→")        // 翻译 \rightarrow
    .replace(/\\neq/g, "≠")              // 翻译 \neq
    .replace(/\\leq/g, "≤")              // 翻译 \leq
    .replace(/\\geq/g, "≥")              // 翻译 \geq
    .replace(/\\approx/g, "≈")           // 翻译 \approx
    .replace(/\\equiv/g, "≡")            // 翻译 \equiv
    .replace(/\\propto/g, "∝")           // 翻译 \propto
    .replace(/_{([^}]*)}/g, "_$1")       // 翻译 X_{noise} → X_noise
    .replace(/[（(][^）)]{0,40}[a-zA-Z]{2,}[^）)]{0,40}[）)]/g, "")  // 去掉所有含英文的括号内容
    .replace(/\\[a-zA-Z]+\b/g, "")       // 移除其他残余 LaTeX 命令
    .replace(/(?:顿时|突然间|就在这时|微微一愣|不由一愣|微微一怔|皱了皱眉|深吸一口气|叹了口气|暗自想到|若有所思|喃喃自语|只听得|只听到|但见|便见|只见)(?=[，。；：])/g, "")  // 去AI高频词
    .replace(/(?:，|；)然而/g, "。然而")   // 然而前加句号
    .replace(/\s*（?\s*注：?.*?）?\s*/g, "")  // 去掉"（注：...）"类注释
    .replace(/\s*（?\s*作者注：?.*?）?\s*/g, "")  // 去掉"作者注"
    .replace(/\s*（?\s*PS：?.*?）?\s*/g, "")  // 去掉"PS："
    .replace(/——?[一-龥，。；：！？、…"]{2,30}——?/g, "")  // 去掉破折号之间的解释
    .replace(/(?<=[一-龥])[a-z]{2,4}(?=[一-龥，。；：！？])/g, "")  // 去掉中文之间的拼音缩写（小写）
    .replace(/(?<=[一-龥])[A-Z]{2,4}(?=[一-龥，。；：！？])/g, "")  // 去掉中文之间的拼音缩写（大写）
    .replace(/[一-龥][A-Z]{2,4}/g, (m) => m[0])  // 中文后跟大写缩写，只保留中文
    .trim();

  const lines = cleaned.split(/\r?\n/);
  const thinkingPatterns = [
    /^\$\S+\$/,                          // $内容$ 整行
    /^\s*\$.+\$\s*$/,                    // 单独的 $...$ 行
  ];
  const filtered = lines.filter((line) => {
    const trimmed = line.trim();
    if (!trimmed) return true;
    return !thinkingPatterns.some((pattern) => pattern.test(trimmed));
  });
  return filtered.join("\n").trim();
}
