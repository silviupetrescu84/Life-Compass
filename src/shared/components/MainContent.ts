/** The id of the page's main landmark, which the header's skip link targets. */
export const MAIN_CONTENT_ID = 'main-content';

/** Each screen replaces the page's single main landmark, so every screen creates it the same way. */
export function createMainContent(...modifiers: string[]): HTMLElement {
  const main = document.createElement('main');
  main.id = MAIN_CONTENT_ID;
  main.classList.add('main-content', ...modifiers);
  return main;
}
