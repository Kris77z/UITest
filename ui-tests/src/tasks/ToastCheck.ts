import { Actor, Task } from '@testla/screenplay';
import { Click, Wait, Element } from '@testla/screenplay-playwright/web';

type ToastData = {
  triggerSelector?: string;
  expectedText: string | RegExp;
};

export class ToastCheck extends Task {
  private static DEFAULT_TRIGGER = '[data-testid="toast-trigger"]'; // TODO: 替换为真实选择器
  private static TOAST = '[data-testid="toast"]'; // TODO: 替换为真实选择器

  private constructor(private readonly data: ToastData) {
    super();
  }

  static shows(data: ToastData) {
    return new ToastCheck(data);
  }

  public async performAs(actor: Actor): Promise<void> {
    const trigger = this.data.triggerSelector || ToastCheck.DEFAULT_TRIGGER;

    await actor.attemptsTo(
      Click.on(trigger),
      Wait.forSelector(ToastCheck.TOAST),
    );

    await actor.asks(Element.toHave.text(ToastCheck.TOAST, this.data.expectedText));

    // 等待 Toast 消失，防止视觉基线受影响
    await actor.attemptsTo(Wait.forSelector(ToastCheck.TOAST, { state: 'hidden' } as any));
    await actor.asks(Element.notToBe.visible(ToastCheck.TOAST));
  }
}


