// 用 worldState 的 SyndicateMissions[].Seed + 挑战池数据，推算三区域赏金明细
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { computeBountyJobs, HEX_ALLY_AGENTS } from './bounty-seed.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const {
  BOUNTY_MANIFESTS,
  BOUNTY_NODES,
  BOUNTY_CHALLENGES,
  BOUNTY_LEVELS,
  BOUNTY_ALLY_NAMES,
  HEX_LOCATIONS,
} = JSON.parse(readFileSync(join(__dirname, 'json', 'bounty-data.json'), 'utf-8'));

const {
  TAU_FORNAX_MANIFESTS,
  TAU_FORNAX_CHALLENGES,
  TAU_FORNAX_NODES,
  TAU_FORNAX_LEVELS,
} = JSON.parse(readFileSync(join(__dirname, 'json', 'fornax-bounty-data.json'), 'utf-8'));

const REGIONS = [
  { tag: 'ZarimanSyndicate', name: '扎里曼', manifestKey: 'ZarimanSyndicate' },
  { tag: 'EntratiLabSyndicate', name: '解剖圣所', manifestKey: 'EntratiLabSyndicate' },
  { tag: 'HexSyndicate', name: '霍瓦尼亚', manifestKey: 'HexSyndicate', agents: HEX_ALLY_AGENTS },
];

const FORNAX_HUBS = [
  { key: 'TauCasinoJobManifest', name: '终绽休息室' },
  { key: 'TauDocksJobManifest', name: '万生巢 90-BF' },
  { key: 'TauJunkyardJobManifest', name: '长者锈园' },
];

// 与 nexus live.js 的 bountyDescription 一致：清掉颜色占位符、填 |COUNT|、取最后一行
function cleanDescription(value, count) {
  const text = String(value || '')
    .replace(/\|OPEN_COLOR\||\|CLOSE_COLOR\||\|ALLY\|/g, '')
    .replace(/\|COUNT\|/g, String(count ?? ''))
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .pop();
  return text || '';
}

/**
 * 从原始 worldState（未经过 parser）推算三个开放世界区域的赏金任务。
 * @param {object} rawWorldState 官方 worldState.php 的 JSON 对象
 * @returns {Array<{tag:string,name:string,seed:*,faction?:string,bounties:Array}>}
 */
export function computeBountyData(rawWorldState) {
  const missions = Array.isArray(rawWorldState?.SyndicateMissions)
    ? rawWorldState.SyndicateMissions
    : [];
  const result = [];

  for (const region of REGIONS) {
    const mission = missions.find((m) => m?.Tag === region.tag);
    const seed = mission?.Seed;
    if (seed === undefined || seed === null) continue;

    const manifest = BOUNTY_MANIFESTS[region.manifestKey];
    if (!manifest) continue;

    let computed;
    try {
      computed = computeBountyJobs(manifest, seed, region.agents ? { agents: region.agents } : {});
    } catch (err) {
      console.error(`赏金推算失败 [${region.tag}]:`, err.message);
      continue;
    }

    const isHex = region.tag === 'HexSyndicate';
    const bounties = computed.map((bounty, index) => {
      const node = BOUNTY_NODES[bounty.node] || {};
      const challenge = BOUNTY_CHALLENGES[bounty.challenge] || {};
      const hexLoc = HEX_LOCATIONS[bounty.node];
      const levels = BOUNTY_LEVELS[region.manifestKey]?.[index];

      const job = {
        index: index + 1,
        node: {
          id: bounty.node,
          name: (isHex && hexLoc?.zh) || node.zhName || bounty.node,
          enName: (isHex && hexLoc?.en) || node.enName || bounty.node,
          mission: node.zhMission || '',
          enMission: node.enMission || '',
        },
        challenge: {
          id: bounty.challenge,
          name: challenge.zhName || '',
          enName: challenge.enName || '',
          description: cleanDescription(challenge.zhDescription, challenge.count),
          enDescription: cleanDescription(challenge.enDescription, challenge.count),
          count: challenge.count ?? null,
        },
        levels: Array.isArray(levels)
          ? { normal: levels, steel: [levels[0] + 100, levels[1] + 100] }
          : null,
      };
      if (bounty.ally) {
        job.ally = { id: bounty.ally, name: BOUNTY_ALLY_NAMES[bounty.ally] || bounty.ally };
      }
      return job;
    });

    const entry = { tag: region.tag, name: region.name, seed, bounties };
    if (region.tag === 'ZarimanSyndicate') {
      entry.faction = (BigInt(seed) & 1n) ? 'Corpus' : 'Grineer';
    }
    result.push(entry);
  }

  // 熔城（TauFornaxSyndicate）：三个据点共用同一个种子
  const fornaxMission = missions.find((m) => m?.Tag === 'TauFornaxSyndicate');
  const fornaxSeed = fornaxMission?.Seed;
  if (fornaxSeed !== undefined && fornaxSeed !== null) {
    const bounties = [];
    let seq = 0;
    for (const hub of FORNAX_HUBS) {
      const manifest = TAU_FORNAX_MANIFESTS[hub.key];
      if (!manifest) continue;
      let computed;
      try {
        computed = computeBountyJobs(manifest, fornaxSeed);
      } catch (err) {
        console.error(`赏金推算失败 [${hub.key}]:`, err.message);
        continue;
      }
      computed.forEach((bounty, index) => {
        const node = TAU_FORNAX_NODES[bounty.node] || {};
        const challenge = TAU_FORNAX_CHALLENGES[bounty.challenge] || {};
        const levels = TAU_FORNAX_LEVELS[hub.key]?.[index];
        seq += 1;
        bounties.push({
          index: seq,
          hub: hub.name,
          node: {
            id: bounty.node,
            name: node.zhName || bounty.node,
            enName: node.enName || bounty.node,
            mission: node.zhMission || '',
            enMission: node.enMission || '',
          },
          challenge: {
            id: bounty.challenge,
            name: challenge.zhName || '',
            enName: challenge.enName || '',
            description: cleanDescription(challenge.zhDescription, challenge.count),
            enDescription: cleanDescription(challenge.enDescription, challenge.count),
            count: challenge.count ?? null,
          },
          levels: Array.isArray(levels)
            ? { normal: levels, steel: [levels[0] + 100, levels[1] + 100] }
            : null,
        });
      });
    }
    if (bounties.length) {
      result.push({ tag: 'TauFornaxSyndicate', name: '熔城', seed: fornaxSeed, bounties });
    }
  }

  return result;
}
