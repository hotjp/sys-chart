/**
 * WhyBanner — 切面顶部"为什么做这件事"价值话术卡片
 *
 * 设计要点（DESIGN.md §3.3 / §8.2 / §11.2）：
 *   - 浅色背景卡片 + 左侧 4px 色条（按 tone 区分配色）
 *   - 引言样式：text-base（16px）/ leading-relaxed，引出当前切面的核心价值
 *   - tone:
 *       - 'gold'  舆情判断 / 业务链主入口（强调"业务价值"），使用 concept-gold 系
 *       - 'blue'  数据资产 / 通用业务强调，使用 domain data-asset 蓝
 *       - 'gray'  辅助 / 兜底，使用中性灰
 *   - 支持两种内容形态（向后兼容）：
 *       - 仅 text：单段价值话术（默认形态，沿用 §3.3 / §7.2 等切面）
 *       - text + bullets + summary：分点列表形态（§8.2 切面 5 架构总览）
 *         · text 为引言句
 *         · bullets 为 N 条"问题 → 答案"短句
 *         · summary 为结尾总结句
 *   - 受控组件：仅消费 props，自身无状态
 *
 * 使用示例（单段）：
 *   <WhyBanner
 *     tone="gold"
 *     text="整个中台就干一件事：让数据从中游走到下游时，变得越来越值钱。…"
 *   />
 *
 * 使用示例（分点列表，§8.2）：
 *   <WhyBanner
 *     tone="gray"
 *     text="为什么分层？分层的本质是'改一处不影响其他'——"
 *     bullets={[
 *       "入口要换协议？只动 L5",
 *       "权限策略要调整？只动 L3",
 *       "新业务上线？只在 L4 加一个服务",
 *       "存储要升级？只动 L1"
 *     ]}
 *     summary="每一层都能独立演进、独立扩容、独立替换。"
 *   />
 */

export type WhyBannerTone = 'gold' | 'blue' | 'gray';

interface WhyBannerProps {
  /** 价值话术正文 / 引言句（1:1 来自 DESIGN.md 对应章节，不在此处做改写） */
  text: string;
  /** 色系：gold（默认）= 业务价值强调；blue = 通用业务；gray = 辅助兜底 */
  tone?: WhyBannerTone;
  /**
   * 可选：分点列表（§8.2 切面 5 架构总览的"为什么分层"四条要点）。
   * 提供时在 text 下方渲染为 <ul>，与 summary 联动呈现"引言→要点→总结"三段结构。
   */
  bullets?: string[];
  /**
   * 可选：结尾总结句（§8.2 末句"每一层都能独立演进、独立扩容、独立替换。"）。
   * 仅在 bullets 同时存在时才有意义；单独提供 summary 不会破坏渲染，但语义上应配合 bullets。
   */
  summary?: string;
}

/** tone → 视觉样式映射（与 tailwind.config.js 的 design tokens 对齐） */
const TONE_STYLES: Record<
  WhyBannerTone,
  {
    /** 浅色背景（light + dark 两套并列） */
    bg: string;
    /** 左侧色条 */
    border: string;
    /** 左侧色条颜色（border-l-* 不直接支持任意色，用 style 注入） */
    accent: string;
  }
> = {
  gold: {
    bg: 'bg-amber-50 dark:bg-amber-900/30',
    border: 'border-l-concept-gold',
    accent: '#D4AF37', // concept.gold
  },
  blue: {
    bg: 'bg-blue-50 dark:bg-blue-900/30',
    border: 'border-l-domain-data-asset',
    accent: '#3B82F6', // domain.data-asset
  },
  gray: {
    bg: 'bg-slate-100 dark:bg-slate-800',
    border: 'border-l-slate-400',
    accent: '#94A3B8', // slate-400
  },
};

export function WhyBanner({ text, tone = 'gold', bullets, summary }: WhyBannerProps) {
  const styles = TONE_STYLES[tone];
  const hasBullets = Array.isArray(bullets) && bullets.length > 0;

  return (
    <aside
      role="note"
      aria-label="切面价值话术"
      data-why-banner={tone}
      className={[
        'rounded-node border border-slate-200 dark:border-slate-700 border-l-4 shadow-node',
        'px-5 py-4',
        styles.bg,
        styles.border,
      ].join(' ')}
      style={{ borderLeftColor: styles.accent }}
    >
      <p
        className="text-[15px] leading-[1.75] text-slate-800 dark:text-slate-100"
        data-why-banner-text="true"
      >
        {text}
      </p>
      {hasBullets && (
        <ul
          className="mt-2.5 space-y-1.5 pl-5 text-[15px] leading-[1.75] text-slate-800 dark:text-slate-100 list-disc marker:text-slate-400 dark:marker:text-slate-500"
          data-why-banner-bullets="true"
        >
          {bullets!.map((item, idx) => (
            <li key={idx} data-why-banner-bullet={idx}>
              {item}
            </li>
          ))}
        </ul>
      )}
      {summary && (
        // F1 修复：text 与 summary 间距 mt-3 → mt-2.5；summary 用金色字强调业务概念
        <p
          className="mt-2.5 text-[14px] leading-[1.7] font-medium text-slate-700 dark:text-slate-200"
          data-why-banner-summary="true"
        >
          {summary}
        </p>
      )}
    </aside>
  );
}

export default WhyBanner;
