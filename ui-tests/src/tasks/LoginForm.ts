import { Actor, Task } from '@testla/screenplay';
import { Click, Fill, Wait, Element } from '@testla/screenplay-playwright/web';

type LoginData = {
  email: string;
  password: string;
  expectError?: string;
};

export class LoginForm extends Task {
  private static EMAIL_INPUT = '[data-testid="email-input"]';
  private static PASSWORD_INPUT = '[data-testid="password-input"]';
  private static SUBMIT_BUTTON = '[data-testid="submit-button"]';
  private static ERROR_BANNER = '[data-testid="error-message"]';
  private static DASHBOARD_TITLE = '[data-testid="dashboard-title"]';

  private constructor(private readonly data: LoginData) {
    super();
  }

  static withCredentials(data: LoginData) {
    return new LoginForm(data);
  }

  public async performAs(actor: Actor): Promise<void> {
    const { email, password, expectError } = this.data;

    await actor.attemptsTo(
      Wait.forSelector(LoginForm.EMAIL_INPUT),
      Fill.in(LoginForm.EMAIL_INPUT, email),
      Fill.in(LoginForm.PASSWORD_INPUT, password),
      Click.on(LoginForm.SUBMIT_BUTTON),
    );

    if (expectError) {
      await actor.attemptsTo(Wait.forSelector(LoginForm.ERROR_BANNER));
      await actor.asks(Element.toHave.text(LoginForm.ERROR_BANNER, expectError));
      return;
    }

    await actor.attemptsTo(Wait.forSelector(LoginForm.DASHBOARD_TITLE));
    await actor.asks(Element.toBe.visible(LoginForm.DASHBOARD_TITLE));
  }
}
