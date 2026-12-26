// @vitest-environment jsdom
/** 619차: 누르는 동안 다시 그리지 않기(src/app/press.ts). 칸을 떠나며 부른 그리기가 누르던 단추를 바꾸면 누름이 사라진다. 진짜 마우스로 창마다 눌러 본 것은 README가 말한다 */
import { afterEach, expect, it, vi } from 'vitest';
import { held } from '../../src/app/press';

afterEach(() => document.body.replaceChildren());

it('누르는 중에 부른 그리기는 누른 단추의 일이 끝난 다음이다. 그 일이 다시 그렸으면 버리고, 누른 것이 다른 칸이면 새로 그린 그 칸에 초점을 둔다', async () => {
  const seen: string[] = [];
  let again = false;
  const view = {
    draw(): void {
      if (held(view, () => view.draw())) return;
      seen.push('그림');
      document.body.innerHTML = '<input data-k="a"><input data-k="b"><button>더하기</button><select data-k="c"></select>';
      document.querySelector('input')!.addEventListener('change', () => view.draw());
      document.querySelector('button')!.addEventListener('click', () => { seen.push('누름'); if (again) view.draw(); });
    },
  };
  view.draw();
  const on = (q: string, ...types: string[]): void => types.forEach((type) => document.querySelector(q)!.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true }), { pointerType: kind })));
  let kind = 'mouse';
  const done = (n: number): Promise<void> => vi.waitFor(() => expect(seen).toHaveLength(n), { interval: 1 });
  on('button', 'pointerdown');
  const button = document.querySelector('button')!;
  on('input', 'change');
  on('button', 'pointerup', 'click');
  expect([seen.join(), button.isConnected]).toEqual(['그림,누름', true]);
  await done(3);
  // 손가락: 손을 뗀 뒤에 칸이 초점을 잃고 click이 온다. 단추의 일이 다시 그렸으면 한 번만 그린다
  [again, kind] = [true, 'touch'];
  on('button', 'pointerdown', 'pointerup');
  on('input', 'change');
  on('button', 'click');
  expect(seen.slice(3)).toEqual(['누름', '그림']);
  await new Promise((ok) => { setTimeout(ok, 0); });
  expect(seen).toHaveLength(5);
  // 다른 칸을 누름
  kind = 'mouse';
  on('[data-k="b"]', 'pointerdown');
  on('input', 'change');
  document.querySelector<HTMLElement>('[data-k="b"]')!.focus();
  on('[data-k="b"]', 'pointerup');
  await done(6);
  expect((document.activeElement as HTMLElement).dataset.k).toBe('b');
  // 고르는 칸의 목록이 손을 뗀 것을 가져가도 고르면 바로 그린다
  on('select', 'pointerdown');
  on('select', 'change');
  view.draw();
  expect(seen).toHaveLength(7);
});
