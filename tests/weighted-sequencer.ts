import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { BaseSequencer, type TestSpecification } from 'vitest/node';

/**
 * CI 8차(시험 조각 고르게 — DWG·DXF CI 2차와 같은 꼴): CI 시험 작업이 `vitest run --shard=i/n`으로 시험 파일을 러너 여럿에 나눠 돈다.
 * 기본 나눔은 파일 경로 해시로 같은 수씩이라 무거운 파일이 한 조각에 몰릴 수 있어,
 * 앞 CI 실행에서 잰 파일 시간(`tests/shard-weights.json`, ms)에 파일마다 여는 비용(PER_FILE_MS — transform·import 어림)을 더해
 * 무거운 파일부터 지금 가장 가벼운 조각에 넣는다. 모든 조각이 같은 표·같은 파일 목록으로 같은 나눔을 셈하므로 겹치거나 빠지는 파일이 없다.
 * 표에 없는 새 파일은 표의 가운데 값으로 본다. 조각을 쓰지 않는 실행(`npm test`·`npx vitest run`)에는 닿지 않는다.
 * 표를 새로 만들 때: CI 시험 조각 기록의 「✓ tests/… (N tests) Xms」 줄에서 파일·ms를 모은다(기록의 색 글자는 「^[[…m」 글자로 적혀 있어 먼저 걷는다).
 * CI 18차부터 값은 최근 실행 여럿(일곱)의 파일별 최댓값이다(건너뛴 파일은 1 — DWG·DXF CI 16차 꼴: 무거운 파일일수록 실행마다 출렁여 한 번 잰 값·평균은
 * 무거운 파일을 가볍게 보아 한 조각에 몰았다). 한 파일 안 시험을 두 파일로 나누면(uilang214·uilang214b) 기록의 시험별 줄로 나눠 셈한다.
 */
const PER_FILE_MS = 600;

export class WeightedSequencer extends BaseSequencer {
  override async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    const shard = this.ctx.config.shard;
    if (!shard) return files;
    const load = new Array<number>(shard.count).fill(0);
    const out: TestSpecification[] = [];
    for (const item of this.heavyFirst(files)) {
      let k = 0;
      for (let i = 1; i < load.length; i++) if (load[i]! < load[k]!) k = i;
      load[k] = load[k]! + item.w;
      if (k === shard.index - 1) out.push(item.spec);
    }
    return out;
  }

  /**
   * 372차(CI 여섯째 — 임계 경로 다시 재기): 조각 안 차례도 같은 무게 큰 것부터. 결과 캐시가 없는 CI에서 vitest 기본 차례(BaseSequencer.sort)는 파일 바이트 큰 것부터라,
   * 본문을 uilang214.cases.ts로 옮긴 얇은 uilang214·214b(CI 4.6~9.3초)가 늘 그 조각 맨 끝에 혼자 돌아 꼬리 4.5~9.0초를 만들었다 — #412~#417 PR 실행 일곱 가운데
   * 넷에서 가장 늦은 시험 조각(가장 큰 단일 단계 — vitest 38~47초)이 그 꼬리에 묶였다. 무거운 것부터 일꾼에 주면 그 일곱 실행의 파일 시간으로 흉내 낸
   * 가장 늦은 조각 vitest 창이 평균 −2.3초(꼬리에 묶인 넷 −2.4~−5.1, 일 양에 묶인 셋 −0.0~+0.5). 나눔(어느 파일이 어느 조각)은 그대로.
   * 조각을 쓰지 않는 실행(npm test·로컬 vitest — 결과 캐시로 실패한 것·느린 것부터)은 vitest 기본 차례 그대로. tests/order372가 본다
   */
  override async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    if (!this.ctx.config.shard) return super.sort(files);
    return this.heavyFirst(files).map((item) => item.spec);
  }

  /** 파일마다 무게(표 값 — 표에 없으면 표의 가운데 값) + PER_FILE_MS, 무거운 것부터(같으면 경로 사전 차례) */
  private heavyFirst(files: TestSpecification[]): { spec: TestSpecification; key: string; w: number }[] {
    const root = this.ctx.config.root;
    const weights = JSON.parse(readFileSync(join(root, 'tests', 'shard-weights.json'), 'utf8')) as Record<string, number>;
    const known = Object.values(weights).sort((a, b) => a - b);
    const fallback = known.length ? known[Math.floor(known.length / 2)]! : 0;
    return files
      .map((spec) => {
        const key = relative(root, spec.moduleId).split('\\').join('/');
        return { spec, key, w: (weights[key] ?? fallback) + PER_FILE_MS };
      })
      .sort((a, b) => b.w - a.w || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  }
}
