/**
 * WhyBanner — 切面顶部"为什么做这件事"价值话术卡片
 *
 * 设计要点（DESIGN.md §3.3 / §11.2）：
 *   - 浅色背景卡片 + 左侧 4px 色条（按 tone 区分配色）
 *   - 引言样式：text-base（16px）/ leading-relaxed，引出当前切面的核心价值
 *   - tone:
 *       - 'gold'  舆情判断 / 业务链主入口（强调"业务价值"），使用 concept-gold 系
 *       - 'blue'  数据资产 / 通用业务强调，使用 domain data-asset 蓝
 *       - 'gray'  辅助 / 兜底，使用中性灰
 *   - 受控组件：仅消费 text + tone，自身无状态
 *
 * 使用示例：
 *   <WhyBanner
 *     tone="gold"
 *     text="整个中台就干一件事：让数据从中游走到下游时，变得越来越值钱。…"
 *   />
 */

export type WhyBannerTone = 'gold' | 'blue' | 'gray';

interface WhyBannerProps {
  /** 价值话术正文（1:1 来自 DESIGN.md 对应章节，不在此处做改写） */
  text: string;
  /** 色系：gold（默认）= 业务价值强调；blue = 通用业务；gray = 辅助兜底 */
  tone?: WhyBannerTone;
}

/** tone → 视觉样式映射（与 tailwind.config.js 的 design tokens 对齐） */
const TONE_STYLES: Record<
  WhyBannerTone,
  {
    /** 浅色背景 */
    bg: string;
    /** 左侧色条 */
    border: string;
    /** 左侧色条颜色（border-l-* 不直接支持任意色，用 style 注入） */
    accent: string;
  }
> = {
  gold: {
    bg: 'bg-concept-gold-soft',
    border: 'border-l-concept-gold',
    accent: '#D4AF37', // concept.gold
  },
  blue: {
    bg: 'bg-blue-50',
    border: 'border-l-domain-data-asset',
    accent: '#3B82F6', // domain.data-asset
  },
  gray: {
    bg: 'bg-slate-100',
    border: 'border-l-slate-400',
    accent: '#94A3B8', // slate-400
  },
};

export function WhyBanner({ text, tone = 'gold' }: WhyBannerProps) {
  const styles = TONE_STYLES[tone];

  return (
    <aside
      role="note"
      aria-label="切面价值话术"
      data-why-banner={tone}
      className={[
        'rounded-node border border-l-4 shadow-node',
        'px-5 py-4',
        styles.bg,
        styles.border,
      ].join(' ')}
      style={{ borderLeftColor: styles.accent }}
    >
      <p
        className="text-base leading-relaxed text-slate-800"
        data-why-banner-text="true"
      >
        {text}
      </p>
    </aside>
  );
}

export default WhyBanner;
