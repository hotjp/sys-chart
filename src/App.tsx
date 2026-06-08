import services from './data/services.json';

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
  return (
    <div className="min-h-full px-8 py-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold text-slate-800">
          sys-chart 骨架 v0
        </h1>
        <p className="text-svc-en text-slate-500 mt-1">
          服务列表占位 · 共 {serviceList.length} 个服务
        </p>
      </header>

      <ul className="rounded-node border border-slate-200 bg-white shadow-node divide-y divide-slate-100">
        {serviceList.map((svc) => (
          <li
            key={svc.id}
            className="flex items-center gap-4 px-5 py-3 hover:bg-slate-50 transition-colors"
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
              {svc.chain_stage !== null ? `L${svc.chain_stage} ${svc.chain_stage_label}` : svc.chain_stage_label}
            </span>
            <span className="text-svc-en text-slate-500">
              {svc.domain_label}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default App;
