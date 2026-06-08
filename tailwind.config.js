/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class', // 配合 useTheme hook 切换 <html class="dark">
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // 5 业务域主色（与 DESIGN.md 11.3.1 一一对应）
        domain: {
          infra: '#475569',       // 基础设施（深灰）
          'data-asset': '#3B82F6',// 数据资产（蓝）
          'data-collect': '#F59E0B', // 数据采集（橙）
          'biz-app': '#10B981',   // 业务应用（绿）
          'platform': '#8B5CF6',  // 平台管理（紫）
        },
        // 业务概念色（舆情判断高亮）
        concept: {
          gold: '#D4AF37',        // 金色边框
          'gold-soft': '#FEF3C7', // 浅金背景
        },
        // 全局画布底色
        canvas: {
          DEFAULT: '#F8FAFC',
        },
      },
      borderRadius: {
        node: '8px',
      },
      fontSize: {
        'svc-zh': '16px',
        'svc-en': '12px',
        'svc-meta': '10px',
      },
      boxShadow: {
        node: '0 1px 2px rgba(15, 23, 42, 0.06), 0 1px 3px rgba(15, 23, 42, 0.08)',
      },
    },
  },
  plugins: [],
};
