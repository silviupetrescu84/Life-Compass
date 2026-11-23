import { persistenceNote } from '../../shared/storage';

export interface SaveBarOptions {
  /** Tells this save bar apart from others, such as "notes-save". */
  readonly className: string;
  /** Names what is changed but not saved, such as "Unsaved changes to Love."; empty when nothing is. */
  readonly unsavedText: () => string;
  /** Shown when nothing is unsaved and there is no save to report. */
  readonly idleText?: () => string;
  readonly save: () => void;
  readonly isPersistenceAvailable: () => boolean;
  /** What is being saved, for storage messages such as "Your notes will last for this visit only." */
  readonly subject: string;
  /** Saves to the signed-in account after saving locally; without it, saving is on this device. */
  readonly saveToAccount?: () => Promise<boolean>;
}

// One Save button with a status line that names what is unsaved, then confirms the save or explains
// storage problems.
export function createSaveBar({
  className,
  unsavedText,
  idleText = () => '',
  save,
  isPersistenceAvailable,
  subject,
  saveToAccount,
}: SaveBarOptions) {
  const element = document.createElement('div');
  element.className = `compass-save ${className}`;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'primary-button';
  button.textContent = 'Save';
  const status = document.createElement('p');
  status.className = 'storage-note';
  status.setAttribute('role', 'status');
  element.append(button, status);
  let result = '';

  // Only write on change so screen readers announce each new state once, not every keystroke.
  function update(): void {
    const unsaved = unsavedText();
    let text = isPersistenceAvailable() ? idleText() : persistenceNote(false, subject);
    if (unsaved) text = unsaved;
    else if (result) text = result;
    if (status.textContent !== text) status.textContent = text;
  }

  button.addEventListener('click', () => {
    save();
    if (saveToAccount) {
      button.disabled = true;
      result = 'Saving…';
      update();
      void saveToAccount().then((saved) => {
        button.disabled = false;
        // A failed save is explained above the page, with a way to retry.
        result = saved ? 'Saved to your account.' : 'Not saved to your account yet.';
        update();
      });
    } else {
      result = persistenceNote(isPersistenceAvailable(), subject);
      update();
    }
  });

  return {
    element,
    /** Updates the status after edits or when the screen is shown again. */
    refresh(): void {
      result = '';
      update();
    },
  };
}
