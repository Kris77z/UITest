import { Actor, Task } from '@testla/screenplay';
import { Click, Wait, Element } from '@testla/screenplay-playwright/web';

export class ModalToggle extends Task {
  private static OPEN_TRIGGER = '[data-testid="open-modal"]'; // TODO: 替换为真实选择器
  private static CLOSE_TRIGGER = '[data-testid="close-modal"]'; // TODO: 替换为真实选择器（或使用遮罩）
  private static OVERLAY = '[data-testid="modal-overlay"]'; // TODO: 替换为真实选择器
  private static PANEL = '[data-testid="modal-panel"]'; // TODO: 替换为真实选择器

  private constructor(private readonly useOverlayToClose: boolean = true) {
    super();
  }

  static openAndClose(useOverlayToClose = true) {
    return new ModalToggle(useOverlayToClose);
  }

  public async performAs(actor: Actor): Promise<void> {
    await actor.attemptsTo(
      Click.on(ModalToggle.OPEN_TRIGGER),
      Wait.forSelector(ModalToggle.PANEL),
    );
    await actor.asks(Element.toBe.visible(ModalToggle.PANEL));

    const closeSelector = this.useOverlayToClose ? ModalToggle.OVERLAY : ModalToggle.CLOSE_TRIGGER;

    await actor.attemptsTo(
      Click.on(closeSelector),
      Wait.forSelector(ModalToggle.PANEL, { state: 'hidden' } as any), // TODO: 替换为更稳健的等待策略
    );
    await actor.asks(Element.notToBe.visible(ModalToggle.PANEL));
  }
}


