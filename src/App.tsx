import services from './data/services.json';
import { useServiceState } from './hooks/useServiceState';
import { DataFlowChain } from './components/DataFlowChain';
import { FacetTabBar } from './components/FacetTabBar';
import { WhyBanner } from './components/WhyBanner';
import {
  ServiceDrillDrawer,
  type DrillService,
} from './components/ServiceDrillDrawer';

interface Service {
  id: string;
  name_zh: string;
  name_en: string;
  chain_stage: number | null;
  chain_stage_label: string;
  domain: string;
  domain_label: string;
  in_chain_concept: string | null;
  role_in_midplatform: string;
  access_value: string[];
}

const serviceList = services as Service[];
const serviceCount = serviceList.length;

function App() {
  // URL 状态：?service=<id>&level=0~4&facet=chain|roles|value|domain|arch
  const { service, level, facet, setService, setLevel, setFacet } =
    useServiceState();

  // 点击服务节点：写入 service + level=1（Drawer 默认 L1 业务）
  // 同时透传给 DataFlowChain 作为节点点击回调
  const handleSelectService = (id: string) => {
    setService(id);
  };

  // 当前选中的服务（完整对象，传给 Drawer；为 null 时 Drawer 隐藏）
  const activeService: DrillService | null = service
    ? serviceList.find((s) => s.id === service) ?? null
    : null;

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
        <>
          <WhyBanner
            tone="gold"
            text="整个中台就干一件事：让数据从中游走到下游时，变得越来越值钱。原始 → 采集 → 调度 → 标准化 → 标签化 → 业务应用 → 客户，每走一步就多一份价值。搭好之后，新业务接入只需要接 API，不用自己爬、自己清洗、自己打标。"
          />
          <DataFlowChain onSelectService={handleSelectService} />
        </>
      ) : (
        <>
          {facet === 'roles' && (
            <WhyBanner
              tone="blue"
              text="一套平台，5 类角色各取所需。舆情运营发任务、看舆情；平台管理员管账号；分析师查数据；业务方调 API；开发者接中台。角色天然隔离，权限一处配置。"
            />
          )}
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
        </>
      )}
      {service && (
        <ServiceDrillDrawer
          service={activeService}
          level={level}
          facet={facet}
          onChangeLevel={setLevel}
          onClose={() => setService(null)}
        />
      )}
    </div>
  );
}

export default App;
