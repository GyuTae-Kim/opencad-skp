/**
 * 341차 (B) CI: 로그 잡음·`npm ci` 곁일 감사(NC 327차와 같은 주제).
 * 워크플로의 `npm ci`가 모두 깃발 없이 돌아 실행마다 레지스트리에 감사 요청 한 번(망 왕복)을 보내고 감사·후원 글을 로그에 남겼다 — npm ci 한 번마다 19줄 가운데
 * 감사 4·후원 2·빈 줄 4(실측 — .runtime/r341/lognoise-table.md: CI #386 조각 다섯·validate-mobile·배포 build·baseline-reports, npm ci 단계 1~3초).
 * 취약점은 ci.yml 조각 5 「Audit app bundle packages」(318차 — `npm audit --omit=dev --audit-level=high`, 앱 번들 꾸러미)가 따로 보므로 npm ci의 감사는 겹친다
 * (끄면 잃는 것은 개발 도구까지 센 「1 high severity vulnerability」 로그 한 줄 — 318차가 셈 밖으로 정한 몫, PR 검사에는 보이지 않던 글).
 * 고정: 워크플로 글의 npm ci 자리 7(ci 1·deploy 3·mobile-validation 3 — 조건부 둘 포함)이 모두 `npm ci --no-audit --no-fund`이고 깃발 없는 npm ci 0,
 * 감사·후원을 env(NPM_CONFIG_AUDIT·NPM_CONFIG_FUND)로 끄지 않음(318차 npm audit 명령과 맞물림이 불분명), 감사 단계는 하나 그대로, 경고를 덮는 꼴(--no-deprecation) 없음,
 * 백그라운드 lighthouse 설치(npm install 둘)도 같은 깃발. 가르기 작업의 준비 단계 판정(앞부분 맞춤)은 여기서 글로, 셸로는 tests/triage340이 본다.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');
const FILES = ['ci.yml', 'deploy.yml', 'mobile-validation.yml'] as const;
const read = (f: string): string => readFileSync(join(ROOT, '.github/workflows', f), 'utf8');
/** 주석 줄 뺀 줄 */
const code = (t: string): string[] => t.split('\n').filter((l) => !/^\s*#/.test(l));
const FLAGS = '--no-audit --no-fund';

describe('341차 (B) 워크플로 npm ci — 감사·후원 글 없이', () => {
  it('npm ci 자리 7(ci 1·deploy 3·mobile-validation 3, 조건부 둘)이 모두 --no-audit --no-fund, 깃발 없는 npm ci 0', () => {
    const bad: string[] = [];
    const per: Record<string, number> = {};
    let conditional = 0;
    for (const f of FILES) {
      // 명령 자리만(가르기 작업 jq의 단계 이름 글 「"Run npm ci"」는 셈 밖 — 셋째 시험)
      const lines = code(read(f)).filter((l) => /\bnpm ci\b/.test(l) && !/"Run npm ci/.test(l));
      per[f] = lines.length;
      for (const l of lines) {
        for (const c of l.match(/\bnpm ci\b[^;&|\n]*/g) ?? []) if (c.trim() !== `npm ci ${FLAGS}`) bad.push(`${f}: 「${c.trim()}」 — 「npm ci ${FLAGS}」여야`);
        if (/^\s*if \[ .* \]; then npm ci /.test(l)) conditional++;
      }
    }
    if (JSON.stringify(per) !== JSON.stringify({ 'ci.yml': 1, 'deploy.yml': 3, 'mobile-validation.yml': 3 })) bad.push(`자리 ${JSON.stringify(per)} — ci 1·deploy 3·mobile-validation 3`);
    if (conditional !== 2) bad.push(`조건부 npm ci ${conditional} — 2(mobile-validation 기준 빌드)`);
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('감사를 따로 보는 단계는 하나 그대로(318차), 감사·후원을 env로 끄지 않고 경고를 덮지 않으며, 백그라운드 npm install 둘도 같은 깃발', () => {
    const bad: string[] = [];
    const lines = FILES.flatMap((f) => code(read(f)));
    const audits = lines.filter((l) => /\bnpm audit\b/.test(l));
    if (audits.length !== 1 || !/run: npm audit --omit=dev --audit-level=high$/.test(audits[0]!.trim())) bad.push(`npm audit 단계 ${JSON.stringify(audits)} — 하나(ci.yml 조각 5)`);
    if (!code(read('ci.yml')).some((l) => l.trim() === 'run: npm audit --omit=dev --audit-level=high')) bad.push('ci.yml에 감사 단계 없음');
    const text = lines.join('\n');
    if (/NPM_CONFIG_(?:AUDIT|FUND)|npm_config_(?:audit|fund)/i.test(text)) bad.push('감사·후원을 env로 끔(깃발로만)');
    if (/--no-deprecation|NODE_NO_WARNINGS/.test(text)) bad.push('경고를 덮음(남의 DEP0 경고는 셈 밖 — 덮지 않는다)');
    const installs = lines.filter((l) => /\bnpm install\b/.test(l));
    if (installs.length !== 2) bad.push(`npm install 자리 ${installs.length} — 2(lighthouse 백그라운드 설치)`);
    for (const l of installs) if (!l.includes(FLAGS)) bad.push(`npm install에 깃발 없음: ${l.trim().slice(0, 100)}`);
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('가르기 작업(ci.yml triage)의 준비 단계 판정은 npm ci를 앞부분 맞춤으로 — 깃발 단 단계 이름 「Run npm ci --no-audit --no-fund」도 setup', () => {
    const line = read('ci.yml')
      .split('\n')
      .find((l) => l.includes('then "setup"'));
    expect(line, '준비 단계 판정 줄').toBeTruthy();
    expect(line).toMatch(/\$s \| IN\("Set up job", "Runner info", "Run actions\/checkout@v5", "Run actions\/setup-node@v5"\) or startswith\("Run npm ci"\)\) then "setup"/);
    expect(line).not.toMatch(/IN\([^)]*"Run npm ci/);
  });
});
