/**
 * RoleServiceMatrix — 切面 2「多角色多场景」角色×服务矩阵
 *
 * 与 DESIGN.md §5.1 视觉一致：
 *   - 5 行（角色）× 9 列（服务）CSS grid
 *   - 行头：角色中文名（左侧首列）
 *   - 列头：服务中文名（顶部首行，点击触发 L1 Drawer）
 *   - 单元格：●/○/— 三档符号
 *     ● = 直接使用（d, dark green / domain-biz-app 强调）
 *     ○ = 间接接触（o, 中性蓝灰）
 *     — = 无接触  （n, 浅灰）
 *   - 每格附 tooltip 解释符号含义 + 该角色与该服务的接触方式
 *   - 顶部 WhyBanner：5 类角色各取所需，权限一处配置
 *   - 底部图例：●/○/— 含义
 *
 * 与 useServiceState 的衔接：
 *   - 列头（服务）点击 → onServiceSelect(id) → 父级 setService(id) → level=1
 *   - 角色行头不可点击（不触发 Drawer）
 *
 * 数据来源：
 *   - 服务列：src/data/services.json（9 个服务的 name_zh 顺序）
 *   - 角色行 + 矩阵：src/data/roles.json
 */

import services from '../data/services.json';
import rolesData from '../data/roles.json';
import { WhyBanner } from './WhyBanner';
import { useHighlightedService } from '../hooks/useHighlightedService';

interface ServiceLite {
  id: string;
  name_zh: string;
  name_en: string;
}

interface Role {
  id: string;
  name_zh: string;
  name_en: string;
}

interface RolesData {
  roles: Role[];
  matrix: Record<string, Record<string, 'd' | 'o' | 'n'>>;
}

const serviceList = services as ServiceLite[];
const roleData = rolesData as RolesData;

/** 矩阵符号 → 视觉 + 含义 */
const SYMBOL_META: Record<
  'd' | 'o' | 'n',
  { glyph: string; label: string; color: string; bg: string; description: string }
> = {
  d: {
    glyph: '●',
    label: '直接使用',
    color: 'text-emerald-600',
    bg: 'bg-emerald-50',
    description: '该角色日常直接使用此服务',
  },
  o: {
    glyph: '○',
    label: '间接接触',
    color: 'text-sky-600',
    bg: 'bg-sky-50',
    description: '该角色通过上游/下游服务间接接触此服务',
  },
  n: {
    glyph: '—',
    label: '无接触',
    color: 'text-slate-300',
    bg: 'bg-slate-50',
    description: '该角色不接触此服务',
  },
};

// ─────────────────────────────────────────────────────────────────
// 单元格：显示符号 + tooltip
// ─────────────────────────────────────────────────────────────────

function MatrixCell({
  symbol,
  roleName,
  serviceName,
}: {
  symbol: 'd' | 'o' | 'n';
  roleName: string;
  serviceName: string;
}) {
  const meta = SYMBOL_META[symbol];
  return (
    <div
      role="gridcell"
      aria-label={`${roleName} 对 ${serviceName}：${meta.label}`}
      data-role-symbol={symbol}
      title={`${roleName} → ${serviceName}：${meta.label}（${meta.description}）`}
      className={[
        'flex items-center justify-center',
        'h-12 rounded-md',
        'text-xl font-semibold leading-none',
        'select-none',
        meta.color,
        meta.bg,
      ].join(' ')}
    >
      <span aria-hidden="true">{meta.glyph}</span>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// 列头（服务名）：可点击 → 触发 L1 Drawer
// ─────────────────────────────────────────────────────────────────

function ServiceColumnHeader({
  service,
  isHighlighted,
  onSelect,
}: {
  service: ServiceLite;
  isHighlighted: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(service.id)}
      data-service-header={service.id}
      data-highlighted={isHighlighted ? 'true' : undefined}
      aria-label={`查看 ${service.name_zh} 服务详情${isHighlighted ? ' · 当前选中' : ''}`}
      className={[
        'flex flex-col items-center justify-center',
        'h-14 px-2 rounded-md',
        'bg-white border border-slate-200 shadow-node',
        'dark:bg-slate-800 dark:border-slate-700',
        'hover:bg-slate-50 hover:border-slate-300',
        'dark:hover:bg-slate-700 dark:hover:border-slate-600',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-1',
        'dark:focus-visible:ring-offset-slate-900',
        'transition-colors',
        // 跨切面高亮（task_006_02）：金边外环标识当前选中服务列
        isHighlighted
          ? 'ring-2 ring-concept-gold ring-offset-2 ring-offset-canvas border-concept-gold'
          : '',
      ].join(' ')}
    >
      <span className="text-svc-zh font-medium text-slate-800 dark:text-slate-100 leading-tight">
        {service.name_zh}
      </span>
      <span className="text-svc-meta text-slate-400 dark:text-slate-500 leading-tight mt-0.5">
        {service.name_en}
      </span>
    </button>
  );
}

// ─────────────────────────────────────────────────────────────────
// 行头（角色名）：不可点击
// ─────────────────────────────────────────────────────────────────

function RoleRowHeader({ role }: { role: Role }) {
  return (
    <div
      role="rowheader"
      data-role-header={role.id}
      className={[
        'flex flex-col items-start justify-center',
        'h-12 px-3 rounded-md',
        'bg-slate-100 border border-slate-200',
        'dark:bg-slate-800 dark:border-slate-700',
      ].join(' ')}
    >
      <span className="text-svc-zh font-medium text-slate-800 dark:text-slate-100 leading-tight">
        {role.name_zh}
      </span>
      <span className="text-svc-meta text-slate-400 dark:text-slate-500 leading-tight mt-0.5">
        {role.name_en}
      </span>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// 图例
// ─────────────────────────────────────────────────────────────────

function MatrixLegend() {
  return (
    <div
      className="mt-4 flex flex-wrap items-center gap-5 text-sm text-slate-600"
      role="note"
      aria-label="图例"
    >
      {(['d', 'o', 'n'] as const).map((sym) => {
        const meta = SYMBOL_META[sym];
        return (
          <div key={sym} className="flex items-center gap-1.5">
            <span className={`text-lg font-semibold ${meta.color}`} aria-hidden="true">
              {meta.glyph}
            </span>
            <span>{meta.label}</span>
          </div>
        );
      })}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// 主组件
// ─────────────────────────────────────────────────────────────────

export function RoleServiceMatrix({
  onServiceSelect,
}: {
  onServiceSelect: (id: string) => void;
}) {
  // 跨切面高亮：URL ?service=<id> → 当前选中服务列金边高亮（task_006_02）
  const { highlightedId } = useHighlightedService();

  return (
    <section className="w-full" aria-label="角色×服务矩阵">
      {/* 顶部 Banner（DESIGN.md §5.2） */}
      <WhyBanner
        tone="blue"
        text="一套平台，5 类角色各取所需。舆情运营发任务、看舆情；平台管理员管账号；分析师查数据；业务方调 API；开发者接中台。角色天然隔离，权限一处配置。"
      />

      {/* 5 行 × 9 列矩阵 */}
      <div className="mt-6">
        <div
          role="grid"
          aria-rowcount={roleData.roles.length + 1}
          aria-colcount={serviceList.length + 1}
          className="grid gap-2"
          style={{
            // 1 列行头 + 9 列服务 = 10 列
            gridTemplateColumns: `120px repeat(${serviceList.length}, minmax(0, 1fr))`,
          }}
        >
          {/* 角格：左上空白 */}
          <div
            aria-hidden="true"
            className="h-14 flex items-center justify-center"
          >
            <span className="text-svc-meta text-slate-400">角色 \\ 服务</span>
          </div>

          {/* 列头：9 个服务 */}
          {serviceList.map((svc) => (
            <ServiceColumnHeader
              key={svc.id}
              service={svc}
              isHighlighted={highlightedId === svc.id}
              onSelect={onServiceSelect}
            />
          ))}

          {/* 行：5 个角色 × 9 格 */}
          {roleData.roles.map((role) => {
            const row = roleData.matrix[role.id] ?? {};
            return (
              <RoleRowGroup
                key={role.id}
                role={role}
                row={row}
              />
            );
          })}
        </div>

        <MatrixLegend />
      </div>
    </section>
  );
}

// 拆出来：行头 + 9 个单元格，单层 grid row
function RoleRowGroup({
  role,
  row,
}: {
  role: Role;
  row: Record<string, 'd' | 'o' | 'n'>;
}) {
  return (
    <>
      <RoleRowHeader role={role} />
      {serviceList.map((svc) => {
        const sym: 'd' | 'o' | 'n' = row[svc.id] ?? 'n';
        return (
          <MatrixCell
            key={svc.id}
            symbol={sym}
            roleName={role.name_zh}
            serviceName={svc.name_zh}
          />
        );
      })}
    </>
  );
}

export default RoleServiceMatrix;
