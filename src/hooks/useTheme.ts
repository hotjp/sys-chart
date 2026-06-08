import { useCallback, useEffect, useState } from 'react';

/**
 * 主题模式：明亮 / 暗黑。
 * - 与 tailwind.config.js 的 `darkMode: 'class'` 配套使用
 * - 切换时写入 <html class="dark">，Tailwind dark: 变体自动生效
 */
export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'sys_chart_theme';
/** 写入到 <html> 上的类名（与 tailwind 默认 dark 选择器一致） */
const DARK_CLASS = 'dark';

/**
 * 安全读取 localStorage。
 * - SSR / window 不可用时返回 fallback
 * - JSON 解析失败 / 值非法时回退 fallback
 */
function readStoredTheme(fallback: Theme): Theme {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'light' || raw === 'dark') return raw;
    return fallback;
  } catch {
    return fallback;
  }
}

/**
 * 同步当前 theme 到 <html> 的 class 列表。
 * - 用 classList.toggle(class, boolean) 保证幂等（先 add 再 remove）
 * - 不直接覆盖整个 className，避免误删其它类
 */
function applyTheme(theme: Theme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle(DARK_CLASS, theme === 'dark');
}

/**
 * 暗色模式管理 hook（task_006_03）。
 *
 * 行为契约：
 * - mount 时从 localStorage 读取 'sys_chart_theme'，未设置时 fallback 为 'light'
 * - 立即把当前 theme 同步到 <html class="dark">
 * - setTheme(t) / toggleTheme() 都会更新 state + localStorage + <html>
 * - theme 变化跨组件共享：App 顶层调用一次即可，子组件通过 useTheme 拿到同一值
 *
 * 持久化：
 * - localStorage key: `sys_chart_theme`
 * - 取值范围：'light' | 'dark'，非法值忽略并回退 fallback
 */
export interface UseThemeResult {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (t: Theme) => void;
}

export function useTheme(): UseThemeResult {
  // 初始值用函数形式：避免每次 render 都读 localStorage
  const [theme, setThemeState] = useState<Theme>(() => readStoredTheme('light'));

  // 每次 theme 变化 → 写 <html> + 写 localStorage
  useEffect(() => {
    applyTheme(theme);
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // 隐私模式 / 配额满时静默失败，不影响 UI 切换
    }
  }, [theme]);

  const setTheme = useCallback((t: Theme) => {
    setThemeState(t);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  return { theme, toggleTheme, setTheme };
}
