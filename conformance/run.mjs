#!/usr/bin/env node
/**
 * VSG v1 conformance runner.
 *
 * Проверяет, что реализация соответствует спецификации Visual Strategy Graph v1.
 * Запуск:
 *   node conformance/run.mjs                    # проверить сам набор (self-test)
 *   node conformance/run.mjs --impl ./my-impl.mjs   # прогнать чужую реализацию
 *
 * Реализация должна экспортировать:
 *   validate(graph) -> { ok: boolean, errors: string[] }
 *   evaluate(graph, snapshot) -> {
 *     finalAction, finalScore, confidence,
 *     nodeStates: Record<string, { numericValue, signal, triggered }>,
 *     repairedEdges: number, rescuedNodes: string[], droppedEdgeIds: string[]
 *   }
 *
 * Без --impl runner только проверяет, что векторы хорошо сформированы и
 * внутренне непротиворечивы. Это полезно как smoke-тест самого набора.
 */

import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');

const argv = process.argv.slice(2);
const implPath = argv.includes('--impl') ? argv[argv.indexOf('--impl') + 1] : null;

let impl = null;
if (implPath) {
  try {
    impl = await import(implPath.startsWith('/') ? implPath : join(process.cwd(), implPath));
  } catch (err) {
    console.error(`не удалось загрузить реализацию ${implPath}: ${err.message}`);
    process.exit(2);
  }
  for (const fn of ['validate', 'evaluate']) {
    if (typeof impl[fn] !== 'function') {
      console.error(`реализация не экспортирует ${fn}()`);
      process.exit(2);
    }
  }
}

const schema = JSON.parse(readFileSync(join(ROOT, 'schema/strategy-graph.v1.json'), 'utf8'));
const contract = JSON.parse(readFileSync(join(ROOT, 'schema/evaluation-contract.v1.json'), 'utf8'));

let pass = 0;
let fail = 0;
const failures = [];

function check(name, fn) {
  try {
    fn();
    pass++;
    console.log(`  ok   ${name}`);
  } catch (err) {
    fail++;
    failures.push({ name, message: err.message });
    console.log(`  FAIL ${name}: ${err.message}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

/** Минимальная проверка структуры графа по схеме — без внешних зависимостей. */
function validateAgainstSchema(graph) {
  const errs = [];
  if (typeof graph !== 'object' || graph === null) return ['graph is not an object'];
  if (graph.vsg !== '1.0') errs.push(`vsg must be "1.0", got ${JSON.stringify(graph.vsg)}`);
  for (const f of ['id', 'name']) {
    if (typeof graph[f] !== 'string' || !graph[f]) errs.push(`${f} must be a non-empty string`);
  }
  if (!Array.isArray(graph.nodes) || graph.nodes.length < 1) errs.push('nodes must be a non-empty array');
  if (!Array.isArray(graph.edges)) errs.push('edges must be an array');

  const allowedTf = ['1m', '5m', '15m', '1h', '4h'];
  if (!allowedTf.includes(graph.timeframe)) errs.push(`bad timeframe ${JSON.stringify(graph.timeframe)}`);

  if (Array.isArray(graph.nodes)) {
    const ids = new Set();
    const kinds = new Set(schema.$defs.node.properties.kind.enum);
    for (const n of graph.nodes) {
      if (!n || typeof n !== 'object') { errs.push('node is not an object'); continue; }
      if (typeof n.id !== 'string' || !/^[A-Za-z0-9_-]{1,48}$/.test(n.id)) errs.push(`bad node id ${JSON.stringify(n.id)}`);
      if (ids.has(n.id)) errs.push(`duplicate node id ${n.id}`);
      ids.add(n.id);
      if (!kinds.has(n.kind)) errs.push(`unknown node kind ${n.kind}`);
      if (typeof n.params !== 'object' || n.params === null) errs.push(`node ${n.id}: params must be an object`);
    }
    if (Array.isArray(graph.edges)) {
      for (const e of graph.edges) {
        for (const f of ['fromNode', 'toNode']) {
          if (!ids.has(e[f])) errs.push(`edge ${e.id}: ${f}=${e[f]} references missing node`);
        }
      }
    }
  }
  return errs;
}

console.log(`\nVSG v1 conformance — ${implPath ? `impl: ${implPath}` : 'self-test (vectors only)'}\n`);

const files = readdirSync(HERE).filter((f) => f.endsWith('.json')).sort();

for (const file of files) {
  const vector = JSON.parse(readFileSync(join(HERE, file), 'utf8'));
  const name = file.replace(/\.json$/, '');
  console.log(`${name}`);

  if (vector.cases) {
    // вектор с набором невалидных графов
    for (const c of vector.cases) {
      check(`reject: ${c.why}`, () => {
        const errs = impl ? impl.validate(c.graph) : { ok: false, errors: validateAgainstSchema(c.graph) };
        const rejected = impl
          ? (typeof errs === 'object' && 'ok' in errs ? !errs.ok : Array.isArray(errs) && errs.length > 0)
          : validateAgainstSchema(c.graph).length > 0;
        assert(rejected, `graph was accepted but must be rejected: ${c.why}`);
      });
    }
    continue;
  }

  const graph = vector.graph;

  if (name.startsWith('schema')) {
    check('graph is well formed', () => {
      const errs = validateAgainstSchema(graph);
      assert(errs.length === 0, errs.join('; '));
    });
    continue;
  }

  if (impl) {
    const v = impl.validate(graph);
    check('implementation accepts graph', () => {
      const ok = typeof v === 'object' && 'ok' in v ? v.ok : Array.isArray(v) && v.length === 0;
      assert(ok, `validate() rejected: ${JSON.stringify(v)}`);
    });

    let result;
    try {
      result = impl.evaluate(graph, vector.snapshot ?? {});
    } catch (err) {
      check('evaluate does not throw', () => { throw new Error(err.message); });
      continue;
    }

    const exp = vector.expected ?? {};

    if (exp.finalAction) {
      check(`finalAction == ${exp.finalAction}`, () => {
        assert(result.finalAction === exp.finalAction, `got ${result.finalAction}`);
      });
    }
    if (exp.scoreSign) {
      check(`score is ${exp.scoreSign}`, () => {
        const s = Number(result.finalScore);
        const ok = exp.scoreSign === 'positive' ? s > 0 : exp.scoreSign === 'negative' ? s < 0 : s === 0;
        assert(ok, `score=${s}`);
      });
    }
    if (typeof exp.confidenceMin === 'number') {
      check(`confidence >= ${exp.confidenceMin}`, () => {
        assert(Number(result.confidence) >= exp.confidenceMin, `confidence=${result.confidence}`);
      });
    }
    if (typeof exp.repairedEdgesMin === 'number') {
      check(`repairedEdges >= ${exp.repairedEdgesMin}`, () => {
        assert(Number(result.repairedEdges) >= exp.repairedEdgesMin, `repairedEdges=${result.repairedEdges}`);
      });
    }
    if (Array.isArray(exp.rescuedNodesIncludes)) {
      check('rescuedNodes contains expected ids', () => {
        const got = new Set(result.rescuedNodes ?? []);
        for (const id of exp.rescuedNodesIncludes) assert(got.has(id), `missing ${id}`);
      });
    }
    if (Array.isArray(exp.droppedEdgeIds)) {
      check('droppedEdgeIds matches', () => {
        const got = new Set(result.droppedEdgeIds ?? []);
        for (const id of exp.droppedEdgeIds) assert(got.has(id), `edge ${id} not dropped`);
      });
    }
    if (exp.invariantUnderCoordinateChange) {
      check('coordinates do not affect evaluation', () => {
        const moved = structuredClone(graph);
        const coords = exp.secondGraphCoordinates ?? [];
        moved.nodes.forEach((n, i) => {
          const [x, y] = coords[i] ?? [Math.random() * 1000, Math.random() * 1000];
          n.x = x; n.y = y;
        });
        const again = impl.evaluate(moved, vector.snapshot ?? {});
        assert(again.finalScore === result.finalScore, `score changed: ${result.finalScore} → ${again.finalScore}`);
        assert(again.finalAction === result.finalAction, `action changed`);
        assert(again.confidence === result.confidence, `confidence changed`);
      });
    }
  } else {
    // self-test: вектор внутренне непротиворечив
    check('graph well formed', () => {
      const errs = validateAgainstSchema(graph);
      assert(errs.length === 0, errs.join('; '));
    });
    check('graph contains exec_order', () => {
      assert(graph.nodes.some((n) => n.kind === 'exec_order'), 'no exec_order node');
    });
  }
}

// инварианты контракта
console.log('\ncontract');
check('evaluation order is data→indicator→logic→risk→execution', () => {
  assert(JSON.stringify(contract.evaluationOrder) === JSON.stringify(['data','indicator','logic','risk','execution']),
    `got ${JSON.stringify(contract.evaluationOrder)}`);
});
check('score range is -100..100', () => {
  assert(contract.scoreRange.min === -100 && contract.scoreRange.max === 100, 'bad range');
});
check('confidence has no floor', () => {
  assert(String(contract.confidence.floor) === 'none', 'floor must be "none"');
});
check('taxonomy totals 44 nodes', () => {
  assert(contract.nodeCount.total === 44, `total=${contract.nodeCount.total}`);
  const sum = contract.nodeCount.data + contract.nodeCount.indicator + contract.nodeCount.logic
            + contract.nodeCount.risk + contract.nodeCount.execution;
  assert(sum === 44, `sum=${sum}`);
});
check('schema enum matches taxonomy size', () => {
  assert(schema.$defs.node.properties.kind.enum.length === 44,
    `enum has ${schema.$defs.node.properties.kind.enum.length}`);
});

console.log(`\n${pass} passed, ${fail} failed\n`);
if (fail > 0) {
  for (const f of failures) console.error(`  ${f.name}: ${f.message}`);
  process.exit(1);
}
