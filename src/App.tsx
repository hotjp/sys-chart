import services from './data/services.json';
import { useServiceState } from './hooks/useServiceState';
import { useTheme } from './hooks/useTheme';
import { ThemeToggle } from './components/ThemeToggle';
import { DataFlowChain } from './components/DataFlowChain';
import { FacetTabBar } from './components/FacetTabBar';
import { RoleServiceMatrix } from './components/RoleServiceMatrix';
import { WhyBanner } from './components/WhyBanner';
import {
  ServiceDrillDrawer,
  type DrillService,
} from './components/ServiceDrillDrawer';
import {
  FutureEfficiencyCard,
  type Scenario,
} from './components/FutureEfficiencyCard';
import { DomainMap } from './components/DomainMap';
import { MermaidLayeredGraph } from './components/MermaidLayeredGraph';
import { GlobalSearch } from './components/GlobalSearch';

// 切面 3「未来提效」数据：task_004_05 落地；不存在时降级为 []
// （防御写法：正常情况下 Vite 静态 JSON 导入会在文件缺失时编译失败，
//  此处假定 scenarios.json 已被落地或后续补齐——若暂时为空数组，
//  App.tsx 会渲染"暂无场景"提示占位）
import scenariosData from './data/scenarios.json';

const scenarios: Scenario[] = Array.isArray(scenariosData)
  ? (scenariosData as Scenario[])
  : [];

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
  owner?: string;
}

const serviceList = services as Service[];
const serviceCount = serviceList.length;

function App() {
  // URL 状态：?service=<id>&level=0~4&facet=chain|roles|value|domain|arch
  const { service, level, facet, setService, setLevel, setFacet } =
    useServiceState();

  // 暗色模式（task_006_03）：
  // - mount 时 useTheme 内部从 localStorage 读 → 立即把 <html> class 同步好
  // - 这里只解构出 toggle，让 Header 的 ThemeToggle 拿到同一份 state
  const { theme, toggleTheme } = useTheme();

  // 点击服务节点：写入 service + level=1（Drawer 默认 L1 业务）
  // 同时透传给 DataFlowChain 作为节点点击回调
  const handleSelectService = (id: string) => {
    setService(id);
  };

  // 切面 3 卡片步骤 chip 点击：回到切面 1（数据流转）。
  // 阶段 N 的"滚动到阶段"行为由 DataFlowChain 后续任务接入（DESIGN.md §6.3）。
  // 当前简化版本：只切 facet，service + level 保持不变（核心不变式）。
  // stage 参数已透传到位，DataFlowChain 可在后续消费。
  const handleStageChipClick = (_stage: number) => {
    setFacet('chain');
  };

  // 当前选中的服务（完整对象，传给 Drawer；为 null 时 Drawer 隐藏）
  const activeService: DrillService | null = service
    ? serviceList.find((s) => s.id === service) ?? null
    : null;

  return (
    <div className="min-h-full px-8 py-10">
      {/* 全局搜索：Cmd+K / Ctrl+K 唤起（task_006_04） */}
      <GlobalSearch />
      <header className="mb-8 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800 dark:text-slate-100">
            通明星球 · 中台业务全景
          </h1>
          {/* H2 修复：副标题加 font-medium + 略提色，避免被当成脚注 */}
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mt-1.5">
            共 <span className="text-slate-700 dark:text-slate-200 font-semibold">{serviceCount}</span> 个服务 · 5 切面 · 5 级下钻
          </p>
        </div>
        {/* 暗色模式开关：Header 右上角（task_006_03） */}
        <ThemeToggle theme={theme} onToggle={toggleTheme} />
      </header>

      {/* H1 修复：URL state 调试行从 Header 抽出到独立小条，靠右、缩小、淡色 monospace */}
      <div
        className="mb-4 -mt-4 flex justify-end"
        data-testid="url-state-bar"
      >
        <p className="text-[10px] font-mono text-slate-300 dark:text-slate-600 tracking-tight">
          URL · service=<span data-testid="url-service" className="text-slate-500 dark:text-slate-400">{service ?? '∅'}</span>
          {' · '}level=<span data-testid="url-level" className="text-slate-500 dark:text-slate-400">{level}</span>
          {' · '}facet=<span data-testid="url-facet" className="text-slate-500 dark:text-slate-400">{facet}</span>
          {' · '}theme=<span data-theme={theme} className="text-slate-500 dark:text-slate-400">{theme}</span>
        </p>
      </div>

      {/* 切面切换：保留 service + level（FacetTabBar 内部已接 setFacet） */}
      <FacetTabBar facet={facet} setFacet={setFacet} />

      {/* 主画布：切面 1 默认渲染 DataFlowChain（7 段链路）；切面 2 渲染 RoleServiceMatrix；其他切面暂留占位卡片 */}
      {facet === 'chain' ? (
        <>
          <WhyBanner
            tone="gold"
            text="整个中台就干一件事：让数据从中游走到下游时，变得越来越值钱。原始 → 采集 → 调度 → 标准化 → 标签化 → 业务应用 → 出口，每走一步就多一份价值。搭好之后，新业务接入只需要接 API，不用自己爬、自己清洗、自己打标。"
            summary="「舆情判断」= 阶段 5 标签化 + 阶段 6 业务应用，看金框即可。"
          />
          <DataFlowChain onSelectService={handleSelectService} />
        </>
      ) : facet === 'roles' ? (
        <RoleServiceMatrix onServiceSelect={handleSelectService} />
      ) : facet === 'domain' ? (
        <>
          <WhyBanner
            tone="gray"
            text="9 个服务按业务域归位，对应 5 域、5 团队、5 业务线——各管一摊、独立演进。改动落在哪、影响范围多大，图上一目了然。"
          />
          <DomainMap onServiceSelect={handleSelectService} />
        </>
      ) : facet === 'arch' ? (
        <>
          <WhyBanner
            tone="gray"
            text="为什么分层？分层的本质是'改一处不影响其他'——"
            bullets={[
              '入口要换协议？只动 L5',
              '权限策略要调整？只动 L3',
              '新业务上线？只在 L4 加一个服务',
              '存储要升级？只动 L1',
            ]}
            summary="每一层都能独立演进、独立扩容、独立替换。"
          />
          <MermaidLayeredGraph onServiceSelect={handleSelectService} />
        </>
      ) : facet === 'value' ? (
        <section
          id="facet-panel-value"
          role="tabpanel"
          aria-label="切面 3 · 未来提效场景"
          data-facet-panel="value"
        >
          <WhyBanner
            tone="gold"
            text="这就是中台的价值——搭的时候慢一点，用的时候所有人都快。过去是每个新需求从零搭，未来是每个新需求接一组 API。"
          />
          {scenarios.length > 0 ? (
            <div
              className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2"
              data-facet-value-grid
            >
              {scenarios.map((s) => (
                <FutureEfficiencyCard
                  key={s.id}
                  scenario={s}
                  onStageClick={handleStageChipClick}
                />
              ))}
            </div>
          ) : (
            <div
              className="mt-6 rounded-node border border-dashed border-slate-300 bg-white dark:bg-slate-800 dark:border-slate-600 shadow-node px-6 py-10 text-center"
              role="status"
              aria-label="未来提效场景加载中"
              data-facet-value-empty
            >
              <p className="text-svc-zh font-medium text-slate-700 dark:text-slate-200">
                4 张提效卡加载中…
              </p>
              <p className="text-svc-en text-slate-500 dark:text-slate-400 mt-2">
                暂无场景 · scenarios.json 待 task_004_05 落地
              </p>
              <p className="text-svc-meta text-slate-400 dark:text-slate-500 mt-3">
                卡片组件已就绪：白底 + 左右两栏对比 + 关键节省 + 展开流程
              </p>
            </div>
          )}
        </section>
      ) : (
        <div
          className="rounded-node border border-dashed border-slate-300 bg-white dark:bg-slate-800 dark:border-slate-600 shadow-node px-6 py-10 text-center"
          role="status"
          aria-label={`切面 ${facet} 建设中`}
          data-facet={facet}
        >
          <p className="text-svc-zh font-medium text-slate-700 dark:text-slate-200">
            切面 {facet} · 建设中
          </p>
          <p className="text-svc-en text-slate-500 dark:text-slate-400 mt-2">
            该切面的可视化将由后续任务（task_003_12 ~ task_003_15）按 Phase 3/4 节奏补齐。
          </p>
          <p className="text-svc-meta text-slate-400 dark:text-slate-500 mt-3">
            当前仍可使用顶部 Tab 切回「数据流转」或点选服务触发 Drawer。
          </p>
        </div>
      )}
      {service && (
        <ServiceDrillDrawer
          service={activeService}
          level={level}
          facet={facet}
          onChangeLevel={setLevel}
          onChangeFacet={setFacet}
          onClose={() => setService(null)}
        />
      )}
    </div>
  );
}

export default App;
