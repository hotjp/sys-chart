#!/usr/bin/env node
/**
 * scripts/parse-docs.mjs
 *
 * 任务 task_002_02：解析器自动生成 services.json 基础字段。
 *
 * 流程：
 *   1. 调 mdParser.parseAll('src/raw-docs/') 拿到 ServiceRaw[]
 *   2. 读 src/data/services.json（手填数据）
 *   3. 按 fileId → services.id 映射，合并
 *      - 自动字段（name_en / positioning / description / capabilities / techStack / dependsOn）：
 *        只有当手填值为空时才填入
 *      - 手填字段（id / name_zh / chain_stage / chain_stage_label / domain / domain_label /
 *        in_chain_concept / role_in_midplatform / access_value）：原样保留
 *   4. 写回 src/data/services.json（保持 2-空格缩进、末尾换行）
 *
 * 用法：
 *   npm run parse
 *   # 或
 *   node scripts/parse-docs.mjs
 *
 * 注意：
 *   - 不修改 src/parser/ 内已有文件
 *   - 不修改 docs/ 源文档
 *   - 依赖 Node ≥ 22.6（默认支持 .ts 导入的 strip-types）
 */

import { parseAll } from '../src/parser/mdParser.ts';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT = path.resolve(__dirname, '..');
const RAW_DOCS_DIR = path.join(ROOT, 'src/raw-docs');
const SERVICES_JSON = path.join(ROOT, 'src/data/services.json');

// ============================================================
// 映射：parser fileId（无后缀）→ services.json id
// ============================================================
const FILE_ID_TO_SERVICE_ID = {
  GATEWAY_BEST_PRACTICES: 'api-gateway',
  'auth-center': 'auth-center',
  'tag-sense': 'tag-sense',
  'data-service': 'data-service',
  'crawler-platform': 'crawler-platform',
  'opinion-service': 'opinion-service',
  'phone-control': 'phone-control',
  public_opinion_scheduler: 'public-opinion-scheduler',
  // architecture.md 是整体架构规范，不对应单个服务，不参与合并
};

// ============================================================
// 手填字段（绝不覆盖）
// ============================================================
const MANUAL_FIELDS = new Set([
  'id',
  'name_zh',
  'chain_stage',
  'chain_stage_label',
  'domain',
  'domain_label',
  'in_chain_concept',
  'role_in_midplatform',
  'access_value',
]);

// ============================================================
// 工具
// ============================================================

/** 判断一个值是否"为空"（未填、待补） */
function isEmpty(v) {
  if (v === undefined || v === null) return true;
  if (typeof v === 'string' && v.trim() === '') return true;
  if (Array.isArray(v) && v.length === 0) return true;
  return false;
}

// ============================================================
// 主流程
// ============================================================

function main() {
  // 1. 解析所有 md
  const raws = parseAll(RAW_DOCS_DIR);
  console.log(`[parse-docs] 解析到 ${raws.length} 篇 md`);

  // 2. fileId → raw 的索引
  const rawByFileId = new Map();
  for (const r of raws) {
    rawByFileId.set(r.fileId, r);
  }

  // 3. 读手填 services.json
  const services = JSON.parse(fs.readFileSync(SERVICES_JSON, 'utf8'));
  console.log(`[parse-docs] 读取 ${services.length} 个手填服务`);

  // 4. 反向映射：services.id → fileId
  const fileIdByServiceId = new Map();
  for (const [fid, sid] of Object.entries(FILE_ID_TO_SERVICE_ID)) {
    fileIdByServiceId.set(sid, fid);
  }

  // 5. 合并
  const merged = services.map((svc) => {
    const out = { ...svc };
    const fid = fileIdByServiceId.get(svc.id);
    if (!fid) {
      console.log(`[parse-docs] - 服务 ${svc.id} 无对应 md，保留手填数据`);
      return out;
    }
    const raw = rawByFileId.get(fid);
    if (!raw) {
      console.warn(`[parse-docs] ! 警告：fileId=${fid} 未在解析结果中找到`);
      return out;
    }

    // 自动字段填空（只填空，不覆盖已有）
    if (isEmpty(out.name_en) && raw.name) {
      out.name_en = raw.name;
    }
    if (isEmpty(out.positioning) && raw.positioning) {
      out.positioning = raw.positioning;
    }
    if (isEmpty(out.description) && raw.positioning) {
      out.description = raw.positioning;
    }
    if (isEmpty(out.capabilities) && raw.capabilities.length > 0) {
      out.capabilities = raw.capabilities;
    }
    if (isEmpty(out.techStack) && raw.techStack.length > 0) {
      out.techStack = raw.techStack;
    }
    if (isEmpty(out.dependsOn) && raw.dependsOn.length > 0) {
      out.dependsOn = raw.dependsOn;
    }
    if (isEmpty(out.keyFlows) && raw.keyFlows && raw.keyFlows.length > 0) {
      out.keyFlows = raw.keyFlows;
    }

    // 防御：手填字段绝不被覆盖
    // （这里只对 out 做读后写，不读取 parser 输出；MANUAL_FIELDS 仅用于未来扩展校验）
    void MANUAL_FIELDS;

    return out;
  });

  // 6. 写回
  fs.writeFileSync(SERVICES_JSON, JSON.stringify(merged, null, 2) + '\n', 'utf8');
  console.log(`[parse-docs] 已写入 ${path.relative(ROOT, SERVICES_JSON)}`);

  // 7. 简单健康检查
  const ids = new Set(merged.map((s) => s.id));
  if (ids.size !== merged.length) {
    throw new Error('[parse-docs] services.json 出现重复 id');
  }
  for (const svc of merged) {
    for (const f of MANUAL_FIELDS) {
      if (!(f in svc)) {
        throw new Error(`[parse-docs] 服务 ${svc.id} 缺失手填字段: ${f}`);
      }
    }
  }
  console.log(`[parse-docs] 健康检查通过（${merged.length} 个服务，手填字段完整）`);
}

main();
