import services from './data/services.json';
import { useServiceState } from './hooks/useServiceState';
import { DataFlowChain } from './components/DataFlowChain';

interface Service {
  id: string;
  name_zh: string;
  name_en: string;
  chain_stage: number | null;
  chain_stage_label: string;
  domain: string;
  domain_label: string;
  in_chain_concept: string | null;
}

const serviceList = services as Service[];

const domainDotClass: Record<string, string> = {
  'infrastructure': 'bg-domain-infra',
  'data-asset': 'bg-domain-data-asset',
  'data-collection': 'bg-domain-data-collect',
  'business-app': 'bg-domain-biz-app',
  'platform': 'bg-domain-platform',
};

function App() {
  // URL 状态：?service=<id>&level=0~4&facet=chain|roles|value|domain|arch
  const { service, level, facet, setService, setLevel, setFacet } =
    useServiceState();

  // 点击服务节点：写入 service + level=1（Drawer 默认 L1 业务）
  const handleSelectService = (id: string) => {
    setService(id);
  };

  return (
    <div className="min-h-full px-8 py-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold text-slate-800">
          sys-chart 骨架 v0
        </h1>
        <p className="text-svc-en text-slate-500 mt-1">
          服务列表占位 · 共 {serviceList.length} 个服务
        </p>
        <p className="text-svc-en text-slate-400 mt-1">
          URL state · service=<span data-testid="url-service">{service ?? '∅'}</span>{' '}
          · level=<span data-testid="url-level">{level}</span> · facet=
          <span data-testid="url-facet">{facet}</span>
        </p>
      </header>

      {/* 切面切换（占位）：保留 service + level */}
      <nav className="mb-6 flex gap-2">
        {(
          [
            { key: 'chain', label: '数据流转' },
            { key: 'roles', label: '多角色' },
            { key: 'value', label: '未来提效' },
            { key: 'domain', label: '业务域' },
            { key: 'arch', label: '架构总览' },
          ] as const
        ).map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFacet(f.key)}
            className={`px-3 py-1.5 rounded text-sm border transition-colors ${
              facet === f.key
                ? 'bg-slate-800 text-white border-slate-800'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
            aria-pressed={facet === f.key}
          >
            {f.label}
          </button>
        ))}
      </nav>

      {/* 主画布：切面 1 默认渲染 DataFlowChain（7 段链路）；其他切面暂留占位列表 */}
      {facet === 'chain' ? (
        <DataFlowChain />
      ) : (
        <ul className="rounded-node border border-slate-200 bg-white shadow-node divide-y divide-slate-100">
          {serviceList.map((svc) => {
            const isActive = svc.id === service;
            return (
              <li
                key={svc.id}
                className={`flex items-center gap-4 px-5 py-3 cursor-pointer transition-colors ${
                  isActive ? 'bg-amber-50' : 'hover:bg-slate-50'
                }`}
                onClick={() => handleSelectService(svc.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelectService(svc.id);
                  }
                }}
                aria-current={isActive ? 'true' : undefined}
              >
                <span
                  className={`inline-block h-2.5 w-2.5 rounded-full shrink-0 ${
                    domainDotClass[svc.domain] ?? 'bg-slate-300'
                  }`}
                  aria-hidden="true"
                />
                <span className="text-svc-zh font-medium text-slate-800 w-40 shrink-0">
                  {svc.name_zh}
                </span>
                <span className="text-svc-en text-slate-500 w-56 shrink-0">
                  {svc.name_en}
                </span>
                <span className="text-svc-en text-slate-600 w-32 shrink-0">
                  链阶段：
                  {svc.chain_stage !== null
                    ? `L${svc.chain_stage} ${svc.chain_stage_label}`
                    : svc.chain_stage_label}
                </span>
                <span className="text-svc-en text-slate-500">
                  {svc.domain_label}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {service && (
        <aside
          className="fixed top-0 right-0 h-full w-96 bg-white shadow-2xl border-l border-slate-200 p-6 z-50"
          role="complementary"
          aria-label={`${service} 下钻 Drawer`}
        >
          <div className="flex items-start justify-between mb-4">
            <div>
              <p className="text-svc-en text-slate-400">当前服务</p>
              <h2 className="text-lg font-semibold text-slate-800">{service}</h2>
              <p className="text-svc-en text-slate-500 mt-1">
                切面 {facet} · L{level}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setService(null)}
              className="text-slate-400 hover:text-slate-700"
              aria-label="关闭 Drawer"
            >
              ✕
            </button>
          </div>

          <div className="space-y-2">
            <p className="text-sm text-slate-600">下钻层级（写入 URL level=）</p>
            <div className="flex gap-2">
              {[0, 1, 2, 3, 4].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLevel(lvl as 0 | 1 | 2 | 3 | 4)}
                  className={`px-3 py-1 rounded text-sm border ${
                    level === lvl
                      ? 'bg-slate-800 text-white border-slate-800'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                  aria-pressed={level === lvl}
                >
                  L{lvl}
                </button>
              ))}
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}

export default App;
