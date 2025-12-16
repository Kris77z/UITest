import { Actor, Task } from '@testla/screenplay';
import { Click, Fill, Wait, Element } from '@testla/screenplay-playwright/web';

type DropdownData = {
  query: string;
  optionText: string | RegExp;
};

export class DropdownSearch extends Task {
  private static TRIGGER = '[data-testid="dropdown-trigger"]'; // TODO: 替换为真实选择器
  private static INPUT = '[data-testid="dropdown-search"]'; // TODO: 替换为真实选择器
  private static OPTION = '[data-testid="dropdown-option"]'; // TODO: 替换为真实选择器
  private static EMPTY = '[data-testid="dropdown-empty"]'; // TODO: 替换为真实选择器
  private static SELECTION = '[data-testid="dropdown-selection"]'; // TODO: 替换为真实选择器

  private constructor(private readonly data: DropdownData) {
    super();
  }

  static select(data: DropdownData) {
    return new DropdownSearch(data);
  }

  public async performAs(actor: Actor): Promise<void> {
    await actor.attemptsTo(
      Click.on(DropdownSearch.TRIGGER),
      Wait.forSelector(DropdownSearch.INPUT),
      Fill.in(DropdownSearch.INPUT, this.data.query),
    );

    await actor.attemptsTo(Wait.forSelector(DropdownSearch.OPTION));
    await actor.attemptsTo(Click.on(`${DropdownSearch.OPTION} >> text=${this.data.optionText}`));

    await actor.asks(Element.toHave.text(DropdownSearch.SELECTION, this.data.optionText));
  }
}


