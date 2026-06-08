import { type Theme, useTheme } from '../hooks/useTheme';

/**
 * Header 上的暗色模式开关（task_006_03）。
 *
 * 交互：
 * - 点击按钮调用 toggleTheme
 * - 当前是 dark → 显示 ☀️（点击切回 light）
 * - 当前是 light → 显示 🌙（点击切到 dark）
 *
 * 可访问性：
 * - aria-label 反映"将会切到什么"（按钮是动作描述，而不是状态描述）
 * - aria-pressed 表达"当前是否处于 dark 状态"
 * - data-testid 暴露给 e2e 用
 */

interface ThemeToggleProps {
  /** 可选：从外部注入 useTheme 的结果（便于测试 / Provider 包装）；不传则内部自管 */
  theme?: Theme;
  onToggle?: () => void;
  className?: string;
}

export function ThemeToggle({ theme, onToggle, className }: ThemeToggleProps) {
  // 优先用 props 注入，否则自管（保持 Header 直接 <ThemeToggle /> 的零配置用法）
  const self = useTheme();
  const current = theme ?? self.theme;
  const handleClick = onToggle ?? self.toggleTheme;

  const isDark = current === 'dark';
  const nextLabel = isDark ? '切换到浅色模式' : '切换到深色模式';

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={nextLabel}
      aria-pressed={isDark}
      title={nextLabel}
      data-testid="theme-toggle"
      data-theme={current}
      className={[
        'inline-flex items-center justify-center',
        'h-9 w-9 rounded-md border border-slate-200 bg-white text-slate-600 shadow-node',
        'hover:bg-slate-50 hover:text-slate-800',
        'dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
        'dark:hover:bg-slate-700 dark:hover:text-white',
        'transition-colors',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-1',
        'dark:focus-visible:ring-offset-slate-900',
        className ?? '',
      ].join(' ')}
    >
      {/* 用文字 emoji 兜底：避免引入额外 icon 依赖。a11y 文字由 aria-label 提供。 */}
      <span aria-hidden="true" className="text-base leading-none">
        {isDark ? '☀️' : '🌙'}
      </span>
    </button>
  );
}

export default ThemeToggle;
