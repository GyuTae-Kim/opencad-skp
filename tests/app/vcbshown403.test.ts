// @vitest-environment jsdom
/**
 * 403차(DWG 504차 꼴 — 입력 칸을 반올림한 글로 채우고 확인 때 그 글을 다시 읽어, 손대지 않은 값이 바뀌는 자리): 측정값 칸(vcb.ts).
 * 칸은 지금 값을 모형 정밀도로 반올림한 글(「~ 3728 mm」 — 실제 3727.6)로 보이고, 칸만 누르고 Enter하면 「친 것이 없다」(지금 값 글과 같으면 넣지 않음 — vcb.test).
 * 그런데 칸에 초점이 있는 동안 커서가 3D 보기로 돌아가 지금 값이 바뀌면(app.ts onLive → setLive — 입력 중이라 칸 글은 덮지 않고 지금 값만 바뀜)
 * 칸에 남은 옛 글이 지금 값 글과 달라져, 손대지 않은 채 Enter하면 그 반올림 글을 친 값으로 읽어 지금 커서 방향에 3728 mm 안내점을 찍었다.
 * 그 채로 칸을 떠나도 옛 글과 입력 중 상태가 남아 다음 지금 값이 칸에 보이지 않았다.
 * 고침: 칸을 누를 때 보이던 글을 기억해, 그 글 그대로면 친 것이 없음(넣지 않고 알림), 그 채로 떠나면 새 지금 값으로 돌아간다.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Vcb, type VcbKind } from '../../src/app/vcb';

afterEach(() => {
  document.body.replaceChildren();
});

function make() {
  const onSubmit = vi.fn((_value: number, _kind: VcbKind): string | null => null);
  const vcb = new Vcb({ onSubmit, onClearGuides: vi.fn(), returnFocus: vi.fn() });
  document.body.append(vcb.el);
  vcb.show(true);
  const msg = (): string | null => vcb.el.querySelector<HTMLElement>('.vcb-msg')!.textContent;
  return { vcb, onSubmit, msg };
}

describe('403차: 측정값 칸 — 칸을 누를 때 보이던 반올림 지금 값 글은 친 값이 아니다', () => {
  it('줄자: 칸을 누른 뒤 지금 길이가 바뀌어도 손대지 않은 옛 글(~ 3728 mm)을 Enter·넣기 단추로 넣지 않는다', () => {
    const { vcb, onSubmit, msg } = make();
    vcb.setLive('~ 3728 mm');
    vcb.input.dispatchEvent(new Event('focus'));
    expect(vcb.editing).toBe(true);
    vcb.setLive('~ 3901 mm');
    // 입력 중에는 칸 글을 덮지 않는다(그대로)
    expect(vcb.input.value).toBe('~ 3728 mm');
    vcb.submit();
    expect(msg()).toBe('길이를 치세요');
    // 넣기 단추(폼 submit)도 같은 길 — 거듭 넣은 같은 알림은 한 프레임 비웠다 다시 넣으므로(222차) 글은 보지 않고 넣지 않음만
    vcb.el.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('줄자: 칸을 누른 뒤 지금 길이가 없어져도(빈 글) 옛 글을 넣지 않는다', () => {
    const { vcb, onSubmit, msg } = make();
    vcb.setLive('~ 3728 mm');
    vcb.input.dispatchEvent(new Event('focus'));
    vcb.setLive('');
    vcb.submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(msg()).toBe('길이를 치세요');
  });

  it('각도기: 칸을 누른 뒤 지금 각도가 바뀌어도 손대지 않은 옛 글(22.5°)을 넣지 않는다', () => {
    const { vcb, onSubmit, msg } = make();
    vcb.setKind('angle');
    vcb.setLive('22.5°');
    vcb.input.dispatchEvent(new Event('focus'));
    vcb.setLive('30.0°');
    vcb.submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(msg()).toBe('각도를 치세요');
  });

  it('손대지 않은 채 칸을 떠나면 새 지금 값으로 돌아가고 입력을 그만둔다 — 그 뒤 지금 값도 칸에 보인다', () => {
    const { vcb } = make();
    vcb.setLive('~ 3728 mm');
    vcb.input.dispatchEvent(new Event('focus'));
    vcb.setLive('~ 3901 mm');
    vcb.input.dispatchEvent(new Event('blur'));
    expect([vcb.input.value, vcb.editing]).toEqual(['~ 3901 mm', false]);
    vcb.setLive('~ 4000 mm');
    expect(vcb.input.value).toBe('~ 4000 mm');
  });

  it('한 글자라도 고쳐 친 값은 넣는다 — 옛 글을 지우고 같은 수를 쳐도(반올림 없이 친 그대로)', () => {
    const { vcb, onSubmit } = make();
    vcb.setLive('~ 3728 mm');
    vcb.input.dispatchEvent(new Event('focus'));
    vcb.setLive('~ 3901 mm');
    vcb.input.value = '3728';
    vcb.input.dispatchEvent(new Event('input'));
    vcb.submit();
    expect(onSubmit).toHaveBeenLastCalledWith(3728, 'length');
    vcb.input.dispatchEvent(new Event('focus'));
    vcb.input.value = '3727.6';
    vcb.input.dispatchEvent(new Event('input'));
    vcb.submit();
    expect(onSubmit).toHaveBeenLastCalledWith(3727.6, 'length');
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it('친 글이 남은 채 떠나면 그 글은 그대로 남고(245차), 다시 Enter하면 넣는다', () => {
    const { vcb, onSubmit } = make();
    vcb.setLive('~ 3728 mm');
    vcb.input.dispatchEvent(new Event('focus'));
    vcb.input.value = '12';
    vcb.input.dispatchEvent(new Event('input'));
    vcb.setLive('~ 3901 mm');
    vcb.input.dispatchEvent(new Event('blur'));
    expect([vcb.input.value, vcb.editing]).toEqual(['12', true]);
    vcb.submit();
    expect(onSubmit).toHaveBeenCalledWith(12, 'length');
  });
});
