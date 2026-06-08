import services from './data/services.json';
import { useServiceState } from './hooks/useServiceState';
import { DataFlowChain } from './components/DataFlowChain';
import { FacetTabBar } from './components/FacetTabBar';

const serviceCount = (services as unknown[]).length;

function App() {
  // URL 状态：?service=<id>&level=0~4&facet=chain|roles|value|domain|arch
  const { service, level, facet, setService, setLevel, setFacet } =
    useServiceState();

  // 点击服务节点：写入 service + level=1（Drawer 默认 L1 业务）
  // 同时透传给 DataFlowChain 作为节点点击回调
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
          服务列表占位 · 共 {serviceCount} 个服务
        </p>
        <p className="text-svc-en text-slate-400 mt-1">
          URL state · service=<span data-testid="url-service">{service ?? '∅'}</span>{' '}
          · level=<span data-testid="url-level">{level}</span> · facet=
          <span data-testid="url-facet">{facet}</span>
        </p>
      </header>

      {/* 切面切换：保留 service + level（FacetTabBar 内部已接 setFacet） */}
      <FacetTabBar facet={facet} setFacet={setFacet} />

      {/* 主画布：切面 1 默认渲染 DataFlowChain（7 段链路）；其他切面暂留占位卡片 */}
      {facet === 'chain' ? (
        <DataFlowChain onSelectService={handleSelectService} />
      ) : (
        <div
          className="rounded-node border border-dashed border-slate-300 bg-white shadow-node px-6 py-10 text-center"
          role="status"
          aria-label={`切面 ${facet} 建设中`}
          data-facet={facet}
        >
          <p className="text-svc-zh font-medium text-slate-700">
            切面 {facet} · 建设中
          </p>
          <p className="text-svc-en text-slate-500 mt-2">
            该切面的可视化将由后续任务（task_003_12 ~ task_003_15）按 Phase 3/4 节奏补齐。
          </p>
          <p className="text-svc-meta text-slate-400 mt-3">
            当前仍可使用顶部 Tab 切回「数据流转」或点选服务触发 Drawer。
          </p>
        </div>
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
