import {
  createValuesScreen,
  type NavigationView,
  type ValuesScreen,
  type ViewName,
} from '../features/values/ValuesScreen';
import { createFriendCompareScreen } from '../features/friends/FriendCompareScreen';
import { createFriendsScreen } from '../features/friends/FriendsScreen';
import { hasCompassData, type AccountSession } from '../shared/compass-data';
import { displayName } from '../shared/friends';
import { createMainContent, MAIN_CONTENT_ID } from '../shared/components/MainContent';
import { errorMessage } from '../shared/errors';
import { browserStorage } from '../shared/storage';
import '../shared/styles/global.css';
import { createAccountApi } from './account-api';
import { accountRequest, createAccountStorage } from './accounts';
import { createAccountScreen, type AccountMode } from './AccountScreen';
import { clearDeviceCompass, readDeviceCompass } from './device-compass';
import { createProfileScreen } from './ProfileScreen';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('Application root is missing.');
const root = app;

const header = document.createElement('header');
header.className = 'site-header';
header.innerHTML = `
  <a class="skip-link" href="#${MAIN_CONTENT_ID}">Skip to main content</a>
  <div class="site-header__inner">
    <a class="brand" href="./" aria-label="Life Compass home">
      <svg class="brand__mark" viewBox="0 0 40 40" fill="none" aria-hidden="true"><circle cx="20" cy="20" r="17" stroke="currentColor" stroke-width="1.4"/><path d="m26 12-3 11-9 5 3-11 9-5Z" fill="currentColor"/><path d="m20 20 6-8-3 11-3-3Z" fill="#f7f8f2"/></svg>
      <span>Life Compass</span>
    </a>
    <nav class="site-nav" aria-label="Your compass" hidden></nav>
    <div class="account-controls" hidden></div>
  </div>
`;
const controls = header.querySelector<HTMLDivElement>('.account-controls')!;
const nav = header.querySelector<HTMLElement>('.site-nav')!;
// The header stays at the top of the window; scrolling to something, such as a day on the calendar, leaves
// room for it.
new ResizeObserver(() => {
  document.documentElement.style.setProperty('--header-height', `${header.getBoundingClientRect().height}px`);
}).observe(header);

function headerButton(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = label;
  button.addEventListener('click', onClick);
  return button;
}

/**
 * The values screen the navigation leads to, and how to show it again from another screen, such as the
 * profile; none while signing in.
 */
let compass: { readonly screen: ValuesScreen; readonly show: () => void } | undefined;
/** The view the values screen shows, whether or not that screen is on display. */
let compassView: ViewName = 'explore';

const navButtons: Record<NavigationView, HTMLButtonElement> = {
  'my-values': headerButton('My values', 'text-button nav-button', () => navigate('my-values')),
  'check-in': headerButton('Daily check-in', 'text-button nav-button', () => navigate('check-in')),
};
nav.append(navButtons['my-values'], navButtons['check-in']);

/** Opens a view from the navigation, which shows only while there is a compass to lead to. */
function navigate(view: NavigationView): void {
  compass!.show();
  compass!.screen.open(view);
}

/** Shows the navigation once values are confirmed, marking the view on display. */
function updateNavigation(): void {
  const showing = compass !== undefined && root.contains(compass.screen.element);
  nav.hidden = !compass || compass.screen.coreValues().length === 0;
  for (const [view, button] of Object.entries(navButtons)) {
    if (showing && view === compassView) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
}

/** Keeps the navigation in step as the values screen changes view. */
function onView(view: ViewName): void {
  compassView = view;
  updateNavigation();
}

/**
 * Puts a new screen below the header, from the top, as a page change would; with `focus`, also moves
 * focus to its heading.
 */
function display(screen: HTMLElement, focus: boolean): void {
  root.replaceChildren(header, screen);
  updateNavigation();
  window.scrollTo(0, 0);
  if (focus) screen.querySelector<HTMLElement>('section:not([hidden]) h1')?.focus({ preventScroll: true });
}

/** The values of someone not signed in. Kept while they visit the account screen, so nothing is lost. */
let guest: { screen: ValuesScreen; lifetime: AbortController } | undefined;

function showGuest(focus: boolean): void {
  if (!guest) {
    const lifetime = new AbortController();
    const screen = createValuesScreen({
      signal: lifetime.signal,
      onCreateAccount: () => showAccountForm('signup'),
      onView,
    });
    guest = { screen, lifetime };
  }
  const { screen } = guest;
  compass = { screen, show: () => showGuest(true) };
  header.querySelector('.account-feedback')?.remove();
  controls.replaceChildren(
    headerButton('Sign in', 'text-button', () => showAccountForm('signin')),
    headerButton('Create account', 'primary-button', () => showAccountForm('signup')),
  );
  controls.hidden = false;
  display(screen.element, focus);
}

function showAccountForm(mode: AccountMode): void {
  controls.hidden = true;
  compass = undefined;
  const screen = createAccountScreen({ mode, onSignIn: signedIn, onBack: () => showGuest(true) });
  display(screen, true);
}

// The compass built before signing in moves into an account that has none. An account's own compass
// is never replaced; the one on this device then stays there.
function signedIn(session: AccountSession): void {
  // Notes and check-ins edited but not yet saved are part of what the user built, so they move too.
  guest?.screen.saveDrafts();
  guest?.lifetime.abort();
  guest = undefined;
  const device = readDeviceCompass(browserStorage());
  const onDevice = hasCompassData(device);
  const moving = onDevice && !hasCompassData(session.data);
  showAccount(moving ? { ...session, data: device } : session, {
    focus: true,
    moving,
    keptOnDevice: onDevice && !moving,
  });
}

interface AccountView {
  readonly focus: boolean;
  /** The session's data came from this device and still needs saving to the account. */
  readonly moving?: boolean;
  /** A compass on this device was left there because the account already has one. */
  readonly keptOnDevice?: boolean;
}

function showAccount(session: AccountSession, { focus, moving = false, keptOnDevice = false }: AccountView): void {
  const lifetime = new AbortController();
  const api = createAccountApi(session.accountId);
  let name = session.name;
  /** Tidies up the screen showing, such as its compasses, once another is shown. */
  let leave = (): void => undefined;
  /** Shows a signed-in screen below the save feedback, focused, after tidying up the one it replaces. */
  function showScreen(next: HTMLElement, onLeave: () => void = () => undefined): void {
    leave();
    leave = onLeave;
    display(next, true);
  }
  const profile = headerButton('', 'text-button profile-button', () =>
    showScreen(
      createProfileScreen({
        email: session.email,
        name,
        saveName: api.saveName,
        onSaved(saved) {
          name = saved;
          labelProfile();
        },
        onBack: showValues,
      }),
    ),
  );
  /** The profile button shows the person's name, or their email until they give one. */
  function labelProfile(): void {
    profile.textContent = displayName({ name, email: session.email });
    profile.setAttribute('aria-label', `Your profile: ${profile.textContent}`);
  }
  labelProfile();
  const friends = headerButton('Friends', 'text-button friends-button', () => {
    const friendsScreen = createFriendsScreen({
      api,
      onOverview: (overview) => showFriendRequests(overview.incoming.length),
      onCompare(friend) {
        const compare = createFriendCompareScreen({
          friend,
          ownValues: values.coreValues(),
          ownAverage: values.average,
          ownNote: values.note,
          onBack: () => showScreen(friendsScreen),
        });
        showScreen(compare.element, compare.disconnect);
      },
      onBack: showValues,
    });
    showScreen(friendsScreen);
  });
  /** Shows on the Friends button how many people are asking to be friends, if any. */
  function showFriendRequests(count: number): void {
    const badge = document.createElement('span');
    badge.className = 'notification-badge';
    badge.textContent = String(count);
    friends.replaceChildren('Friends', ...(count > 0 ? [badge] : []));
    if (count > 0)
      friends.setAttribute('aria-label', `Friends, ${count} ${count === 1 ? 'request' : 'requests'} waiting`);
    else friends.removeAttribute('aria-label');
  }
  showFriendRequests(session.friendRequests);
  const logout = headerButton('Log out', 'text-button logout-button', logOut);
  controls.hidden = false;
  controls.replaceChildren(profile, friends, logout);

  const feedback = document.createElement('div');
  feedback.className = 'account-feedback';
  feedback.innerHTML = '<p role="status"></p><button type="button" class="text-button" hidden>Retry save</button>';
  const message = feedback.querySelector('p')!;
  const retry = feedback.querySelector('button')!;
  /** Errors stand out; confirmations and other news do not. */
  function showMessage(text: string, isError = false): void {
    message.textContent = text;
    feedback.classList.toggle('is-error', isError);
  }
  let waitingToMove = moving;
  const account = createAccountStorage(session, (status, error) => {
    retry.hidden = status !== 'failed';
    showMessage(status === 'failed' ? errorMessage(error) : '', status === 'failed');
    // Only once the account holds it is the compass removed from this device.
    if (status === 'saved' && waitingToMove) {
      waitingToMove = false;
      clearDeviceCompass(browserStorage());
      showMessage('Your compass is now saved to your account.');
    }
  });
  const values = createValuesScreen({ account, signal: lifetime.signal, onView });
  const screen = values.element;
  account.discardInitializationWrites();
  compass = { screen: values, show: showValues };
  // Save news shows in the header, so it stays in view with it.
  header.append(feedback);
  display(screen, focus);
  /** Back from the profile or friends to the values, as they were left. */
  function showValues(): void {
    showScreen(screen);
  }
  if (moving) {
    account.stageAll();
    void account.save();
  } else if (keptOnDevice) {
    showMessage(
      'Your account already has a compass, so it is shown here. The one you made before signing in stays on this device.',
    );
  }

  retry.addEventListener('click', () => void account.save());
  window.addEventListener(
    'beforeunload',
    (event) => {
      if (account.hasPendingChanges()) event.preventDefault();
    },
    { signal: lifetime.signal },
  );

  /** Saves what is left to save, then signs out, back to the values kept on this device. */
  function logOut(): void {
    // The screen showing, which may be the profile or friends, waits meanwhile.
    const shown = root.querySelector('main')!;
    logout.disabled = true;
    shown.inert = true;
    void (async () => {
      try {
        const saved = await account.save();
        if (!saved && !window.confirm('Some changes could not be saved. Log out anyway?')) return;
        await account.logout();
        leave();
        lifetime.abort();
        showGuest(true);
      } catch (error) {
        showMessage(errorMessage(error), true);
      } finally {
        logout.disabled = false;
        shown.inert = false;
      }
    })();
  }
}

const loading = createMainContent('account-screen');
loading.innerHTML = '<p role="status"></p><button type="button" class="text-button" hidden>Try again</button>';
const status = loading.querySelector('p')!;
const retry = loading.querySelector('button')!;

async function loadSession(): Promise<void> {
  status.textContent = 'Checking your session…';
  retry.hidden = true;
  try {
    const session = await accountRequest<AccountSession | null>('session');
    if (session) showAccount(session, { focus: false });
    else showGuest(false);
  } catch (error) {
    status.textContent = errorMessage(error);
    retry.hidden = false;
  }
}

root.replaceChildren(header, loading);
retry.addEventListener('click', () => void loadSession());
void loadSession();
