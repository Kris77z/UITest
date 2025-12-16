import { Actor, Task } from '@testla/screenplay';
import { Click, Fill, Wait, Element } from '@testla/screenplay-playwright/web';

type FormData = {
  email: string;
  password: string;
  expectError?: string;
};

export class FormValidation extends Task {
  private static EMAIL_INPUT = '[data-testid="email"]'; // TODO: 替换为真实选择器
  private static PASSWORD_INPUT = '[data-testid="password"]'; // TODO: 替换为真实选择器
  private static SUBMIT_BUTTON = '[data-testid="submit"]'; // TODO: 替换为真实选择器
  private static ERROR_BANNER = '[data-testid="form-error"]'; // TODO: 替换为真实选择器
  private static SUCCESS_STATE = '[data-testid="form-success"]'; // TODO: 替换为真实选择器

  private constructor(private readonly data: FormData) {
    super();
  }

  static withData(data: FormData) {
    return new FormValidation(data);
  }

  public async performAs(actor: Actor): Promise<void> {
    const { email, password, expectError } = this.data;

    await actor.attemptsTo(
      Wait.forSelector(FormValidation.EMAIL_INPUT),
      Fill.in(FormValidation.EMAIL_INPUT, email),
      Fill.in(FormValidation.PASSWORD_INPUT, password),
      Click.on(FormValidation.SUBMIT_BUTTON),
    );

    if (expectError) {
      await actor.attemptsTo(Wait.forSelector(FormValidation.ERROR_BANNER));
      await actor.asks(Element.toHave.text(FormValidation.ERROR_BANNER, expectError));
      return;
    }

    await actor.attemptsTo(Wait.forSelector(FormValidation.SUCCESS_STATE));
  }
}


