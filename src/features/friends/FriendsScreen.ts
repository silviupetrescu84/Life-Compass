import { createMainContent } from '../../shared/components/MainContent';
import { EMAIL_MAX_LENGTH } from '../../shared/credentials';
import { errorMessage } from '../../shared/errors';
import { displayName, type Friend, type FriendsChange, type FriendsOverview, type Person } from '../../shared/friends';

/** The friends API, as the account offers it; each call answers with friends as they are after it. */
export interface FriendsApi {
  readonly friends: () => Promise<FriendsChange>;
  readonly requestFriend: (email: string) => Promise<FriendsChange>;
  readonly accept: (requesterId: number) => Promise<FriendsChange>;
  readonly decline: (requesterId: number) => Promise<FriendsChange>;
  readonly cancel: (email: string) => Promise<FriendsChange>;
  readonly remove: (friendId: number) => Promise<FriendsChange>;
}

export interface FriendsScreenOptions {
  readonly api: FriendsApi;
  /** Called with friends as they are after each load or change, such as to count the requests waiting. */
  readonly onOverview: (overview: FriendsOverview) => void;
  /** Shows a friend's values beside one's own. */
  readonly onCompare: (friend: Friend) => void;
  readonly onBack: () => void;
}

const button = (label: string, className: string, onClick: () => void): HTMLButtonElement => {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = className;
  element.textContent = label;
  element.addEventListener('click', onClick);
  return element;
};

/** A person's name, with their email below it. */
function who(person: Person): HTMLElement {
  const element = document.createElement('div');
  element.className = 'person';
  element.innerHTML = '<p class="person__name"></p><p class="person__email"></p>';
  element.querySelector('.person__name')!.textContent = displayName(person);
  element.querySelector('.person__email')!.textContent = person.email;
  element.querySelector<HTMLElement>('.person__email')!.hidden = !person.name;
  return element;
}

// Friends, found by email: asking, answering, and leading to each friend's values beside one's own. Friends
// see each other's values, how they live them on average, and their notes on the values both hold.
export function createFriendsScreen({ api, onOverview, onCompare, onBack }: FriendsScreenOptions): HTMLElement {
  const screen = createMainContent('friends-screen');
  screen.innerHTML = `
    <section class="friends-page" aria-labelledby="friends-title">
    <button type="button" class="text-button friends-back">Back to my values</button>
    <div class="introduction compass-introduction">
      <p class="eyebrow">FRIENDS</p>
      <h1 id="friends-title" tabindex="-1">Friends</h1>
      <p class="introduction__description">Add friends by their email. Once they accept, you can compare your values, how you each live them, and what you each wrote about the values you share. What you did each day and when you checked in stay private.</p>
    </div>
    <form class="friend-form">
      <label for="friend-email">Friend’s email</label>
      <div class="add-form__row">
        <input id="friend-email" type="email" autocomplete="off" maxlength="${EMAIL_MAX_LENGTH}" required />
        <button type="submit" class="primary-button">Send request</button>
      </div>
    </form>
    <p class="friends-status" role="status"></p>
    <div class="friends-error" role="alert"><p></p><button type="button" class="text-button" hidden>Try again</button></div>
    <div class="friends-lists" hidden>
      <section class="friends-section" aria-labelledby="friends-incoming-title">
        <h2 id="friends-incoming-title">Asking to be your friend</h2>
        <ul class="friends-incoming"></ul>
      </section>
      <section class="friends-section" aria-labelledby="friends-list-title">
        <h2 id="friends-list-title">Your friends</h2>
        <ul class="friends-list"></ul>
        <p class="friends-empty">No friends yet. Send a request to someone you know.</p>
      </section>
      <section class="friends-section" aria-labelledby="friends-outgoing-title">
        <h2 id="friends-outgoing-title">Waiting for an answer</h2>
        <ul class="friends-outgoing"></ul>
      </section>
    </div>
    </section>
  `;
  const form = screen.querySelector('form')!;
  const email = screen.querySelector<HTMLInputElement>('#friend-email')!;
  const status = screen.querySelector<HTMLElement>('.friends-status')!;
  const error = screen.querySelector<HTMLElement>('.friends-error p')!;
  const retry = screen.querySelector<HTMLButtonElement>('.friends-error button')!;
  const lists = screen.querySelector<HTMLElement>('.friends-lists')!;
  const incoming = screen.querySelector<HTMLUListElement>('.friends-incoming')!;
  const friendsList = screen.querySelector<HTMLUListElement>('.friends-list')!;
  const outgoing = screen.querySelector<HTMLUListElement>('.friends-outgoing')!;
  screen.querySelector('.friends-back')!.addEventListener('click', onBack);

  /**
   * Runs a call to the friends API, with every control waiting for it, then shows friends as they are after
   * it and `done`'s message. A call that fails says why, and a failed load offers to try again.
   */
  function run(call: () => Promise<FriendsChange>, done: (change: FriendsChange) => string, isLoad = false): void {
    screen.inert = true;
    error.textContent = '';
    retry.hidden = true;
    void call()
      .then((change) => {
        render(change.overview);
        onOverview(change.overview);
        status.textContent = done(change);
      })
      .catch((reason: unknown) => {
        status.textContent = '';
        error.textContent = errorMessage(reason);
        retry.hidden = !isLoad;
      })
      .finally(() => {
        screen.inert = false;
      });
  }
  const load = () => run(api.friends, () => '', true);
  retry.addEventListener('click', load);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const address = email.value.trim();
    run(
      () => api.requestFriend(address),
      ({ outcome, overview }) => {
        email.value = '';
        const friend = overview.friends.find((item) => item.email === address.toLowerCase());
        return outcome === 'friends' && friend
          ? `${displayName(friend)} had asked too, so you are now friends.`
          : `Request sent to ${address}. They will see it when they sign in with that email.`;
      },
    );
  });

  function friendItem(friend: Friend): HTMLLIElement {
    const item = document.createElement('li');
    item.className = 'friend';
    const name = displayName(friend);
    const compare = button('Compare values', 'secondary-button', () => onCompare(friend));
    compare.setAttribute('aria-label', `Compare values with ${name}`);
    const remove = button('Remove', 'text-button', () => {
      if (!window.confirm(`Remove ${name} from your friends? You will no longer see each other’s values.`)) return;
      run(
        () => api.remove(friend.accountId),
        () => `You and ${name} are no longer friends.`,
      );
    });
    remove.setAttribute('aria-label', `Remove ${name}`);
    const actions = document.createElement('div');
    actions.className = 'friend__actions';
    actions.append(compare, remove);
    item.append(who(friend), actions);
    return item;
  }

  function requestItem(person: Person): HTMLLIElement {
    const item = document.createElement('li');
    item.className = 'friend-request';
    const name = displayName(person);
    const accept = button('Accept', 'primary-button', () =>
      run(
        () => api.accept(person.accountId),
        () => `You and ${name} are now friends.`,
      ),
    );
    accept.setAttribute('aria-label', `Accept ${name}`);
    const decline = button('Decline', 'text-button', () =>
      run(
        () => api.decline(person.accountId),
        () => `You declined ${name}’s request.`,
      ),
    );
    decline.setAttribute('aria-label', `Decline ${name}`);
    const actions = document.createElement('div');
    actions.className = 'friend__actions';
    actions.append(accept, decline);
    item.append(who(person), actions);
    return item;
  }

  function sentItem(address: string): HTMLLIElement {
    const item = document.createElement('li');
    item.className = 'friend-request';
    const text = document.createElement('p');
    text.className = 'person__name';
    text.textContent = address;
    const cancel = button('Cancel', 'text-button', () =>
      run(
        () => api.cancel(address),
        () => `Your request to ${address} is cancelled.`,
      ),
    );
    cancel.setAttribute('aria-label', `Cancel the request to ${address}`);
    item.append(text, cancel);
    return item;
  }

  function render(overview: FriendsOverview): void {
    lists.hidden = false;
    incoming.replaceChildren(...overview.incoming.map(requestItem));
    friendsList.replaceChildren(...overview.friends.map(friendItem));
    outgoing.replaceChildren(...overview.outgoing.map(sentItem));
    incoming.closest('section')!.hidden = overview.incoming.length === 0;
    outgoing.closest('section')!.hidden = overview.outgoing.length === 0;
    screen.querySelector<HTMLElement>('.friends-empty')!.hidden = overview.friends.length > 0;
  }

  status.textContent = 'Loading your friends…';
  load();
  return screen;
}
