import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { chromium } from 'playwright';
const base = process.env.TEST_BASE_URL || 'http://localhost:3000';
const browser = await chromium.launch();
const id = randomBytes(4).toString('hex'),
  password = randomBytes(18).toString('hex');
const alpha = await browser.newContext({ timezoneId: 'Asia/Kolkata', locale: 'en-US' }),
  beta = await browser.newContext({ timezoneId: 'Australia/Sydney', locale: 'en-US' }),
  external = await browser.newContext();
async function post(ctx, path, data) {
  const r = await ctx.request.post(base + path, { data, headers: { Origin: base } });
  assert.ok(r.ok(), path + ' ' + r.status() + ' ' + (await r.text()));
  return r.json();
}
async function register(ctx, name) {
  await post(ctx, '/api/auth', { mode: 'register', username: name + id, password, name });
}
async function workspace(ctx) {
  return (await ctx.request.get(base + '/api/schedule')).json();
}
const call = (action, fields) => post(alpha, '/api/schedule', { action, ...fields });
const waitFor = async (fn, timeout = 15000) => {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await fn()) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  assert.fail('Timed out waiting for browser state');
};
try {
  await register(alpha, 'planner');
  await register(beta, 'guest');
  assert.equal((await external.request.get(base + '/api/schedule')).status(), 401);
  const guest = await external.newPage();
  await guest.goto(base + '/?view=upcoming');
  const guestCalendar = guest.getByRole('region', { name: 'Schedule' });
  await guestCalendar.getByRole('heading', { name: 'Your calendar' }).waitFor();
  await guestCalendar.getByRole('button', { name: 'Sign in', exact: true }).click();
  const signIn = guest.getByRole('dialog', { name: 'Welcome back' });
  await signIn.getByRole('textbox', { name: 'Username' }).waitFor();
  await signIn.getByRole('button', { name: 'Close dialog' }).click();
  await guest
    .getByRole('group', { name: 'Meeting views' })
    .getByRole('button', { name: 'Meetings', exact: true })
    .click();
  await guest.getByRole('heading', { name: 'No meetings yet' }).waitFor();
  await guest.close();
  const a = await alpha.newPage(),
    b = await beta.newPage();
  await a.setViewportSize({ width: 990, height: 724 });
  await a.goto(base + '/');
  const launch = a.locator('#start');
  const schedule = a.getByRole('region', { name: 'Schedule' });
  const views = a.getByRole('group', { name: 'Meeting views' });
  const meetingsView = views.getByRole('button', { name: 'Meetings', exact: true });
  const meetingSections = a.getByRole('group', { name: 'Meetings sections' });
  const openMeetingSection = async (name) => {
    if ((await meetingsView.getAttribute('aria-pressed')) !== 'true') await meetingsView.click();
    await meetingSections.getByRole('button', { name, exact: true }).click();
  };
  await schedule.getByRole('combobox', { name: 'Calendar view' }).waitFor();
  assert.equal(
    await schedule.getByRole('button', { name: 'Schedule meeting', exact: true }).count(),
    0,
  );
  await schedule.getByText('Search and time zone', { exact: true }).click();
  await schedule.getByLabel('Display time zone').waitFor();
  await schedule.getByText('Search and time zone', { exact: true }).click();
  await schedule
    .getByRole('button', { name: /^Schedule on / })
    .first()
    .click();
  await a.getByRole('dialog', { name: 'Schedule meeting' }).waitFor();
  await a.getByRole('button', { name: 'Close dialog' }).click();
  await views.getByRole('button', { name: 'Invitations' }).click();
  await schedule.getByRole('heading', { name: 'No invitations yet' }).waitFor();
  await schedule.getByRole('link', { name: 'Create booking link' }).click();
  await launch.getByLabel('Meeting title').waitFor();
  await schedule.getByRole('button', { name: 'Sent' }).click();
  await schedule.getByRole('heading', { name: 'No sent invitations' }).waitFor();
  await openMeetingSection('Upcoming');
  await schedule.getByRole('heading', { name: 'Your schedule is clear' }).waitFor();
  await schedule.getByRole('button', { name: 'Schedule a meeting' }).click();
  await a.getByRole('dialog', { name: 'Schedule meeting' }).waitFor();
  await a.getByRole('button', { name: 'Close dialog' }).click();
  await launch.getByRole('button', { name: 'Schedule', exact: true }).click();
  await launch.getByLabel('Meeting name').fill('Quick home meeting');
  const inviteField = launch.getByLabel('Invite by email or @username');
  const inviteDraft = 'planner@example.test, @guest' + id;
  await inviteField.fill(inviteDraft);
  await launch.getByRole('button', { name: 'Date', exact: true }).click();
  await a.getByRole('button', { name: 'Tomorrow', exact: true }).click();
  await launch.getByRole('button', { name: 'Time', exact: true }).click();
  await a.getByRole('listbox', { name: 'Hour' }).getByRole('option', { name: '06' }).click();
  await a.getByRole('listbox', { name: 'Minute' }).getByRole('option', { name: '00' }).click();
  await a.getByRole('listbox', { name: 'Period' }).getByRole('option', { name: 'AM' }).click();
  await a.getByRole('button', { name: 'Use 06:00 AM' }).click();
  assert.equal(await inviteField.inputValue(), inviteDraft);
  await inviteField.clear();
  await launch.getByRole('button', { name: 'Schedule meeting', exact: true }).click();
  await launch.getByRole('heading', { name: 'Meeting scheduled' }).waitFor();
  await openMeetingSection('Upcoming');
  await schedule.getByRole('button', { name: /^Quick home meeting/ }).waitFor();
  assert.equal(new URL(a.url()).pathname, '/');
  assert.equal(await a.getByRole('link', { name: 'Booking Links', exact: true }).count(), 0);
  await a.getByRole('banner').getByRole('button', { name: 'planner', exact: true }).click();
  const account = a.getByRole('dialog', { name: 'Your account' });
  await account.waitFor();
  assert.deepEqual(await account.getByRole('button').allTextContents(), ['', 'Sign out']);
  assert.equal(await account.getByRole('link').count(), 0);
  await account.getByRole('button', { name: 'Close dialog' }).click();
  assert.equal(await views.getByRole('button', { name: 'Booking link', exact: true }).count(), 0);
  await launch.getByRole('button', { name: 'Invite', exact: true }).click();
  await launch.getByRole('heading', { name: 'Let guests pick a time' }).waitFor();
  assert.equal(await launch.getByText('Have a meeting link? Join a meeting').count(), 0);
  assert.equal(await launch.getByLabel('Meeting link or code').count(), 0);
  await alpha.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
  await a.bringToFront();
  assert.equal(await launch.getByLabel('Your name').inputValue(), 'planner');
  await launch.getByLabel('Your name').fill('Studio host');
  await launch.getByLabel('Meeting title').fill('Project kickoff');
  assert.equal(await launch.getByText('Share a link for a 30-minute meeting.').count(), 0);
  await launch.getByRole('spinbutton', { name: 'Calendar duration in minutes' }).fill('60');
  await launch.getByRole('button', { name: 'Create booking link' }).click();
  await launch.getByRole('heading', { name: 'Invite link copied' }).waitFor();
  assert.equal(await a.getByRole('dialog').count(), 0);
  const inviteUrl = await launch.getByLabel('Invite link').inputValue();
  assert.match(inviteUrl, /\/book\/~invite-[\w-]{32}$/);
  assert.equal(await a.evaluate(() => navigator.clipboard.readText()), inviteUrl);
  await a.evaluate(() => navigator.clipboard.writeText('test value'));
  await launch.getByRole('button', { name: 'Copy again' }).click();
  await launch.getByText('Copied to clipboard.', { exact: true }).waitFor();
  assert.equal(await a.evaluate(() => navigator.clipboard.readText()), inviteUrl);
  const inviteContext = await browser.newContext({
    timezoneId: 'Australia/Perth',
    locale: 'en-US',
  });
  try {
    const fallbackPage = await inviteContext.newPage();
    await fallbackPage.addInitScript(() => {
      const resolvedOptions = Intl.DateTimeFormat.prototype.resolvedOptions;
      Intl.DateTimeFormat.prototype.resolvedOptions = function () {
        const options = resolvedOptions.call(this);
        return options.timeZone === 'Australia/Perth'
          ? { ...options, timeZone: undefined }
          : options;
      };
    });
    await fallbackPage.goto(inviteUrl);
    await fallbackPage
      .getByRole('combobox', { name: 'Time zone', exact: true })
      .getByText('Sydney', { exact: true })
      .waitFor();
    await fallbackPage.getByRole('listbox', { name: 'Hour', exact: true }).waitFor();
    await fallbackPage.close();

    const attendee = await inviteContext.newPage();
    await attendee.setViewportSize({ width: 390, height: 844 });
    await attendee.goto(inviteUrl);
    await attendee.getByRole('heading', { name: 'Project kickoff' }).waitFor();
    await attendee.getByText('Hosted by Studio host').waitFor();
    const timeZone = attendee.getByRole('combobox', { name: 'Time zone', exact: true });
    await timeZone.getByText('Perth', { exact: true }).waitFor();
    await timeZone.press('End');
    const zoneMenu = attendee.getByRole('listbox', { name: 'Time zone', exact: true });
    await zoneMenu.getByRole('option', { name: /Perth.*Your device/ }).waitFor();
    assert.equal(
      await zoneMenu.getByRole('option', { name: /Perth/ }).getAttribute('aria-selected'),
      'true',
    );
    await timeZone.press('Enter');
    await timeZone.getByText('UTC', { exact: true }).waitFor();
    await timeZone.click();
    await zoneMenu.getByRole('option', { name: /Perth/ }).click();
    await timeZone.getByText('Perth', { exact: true }).waitFor();
    await timeZone.click();
    await zoneMenu.getByRole('option', { name: /Sydney/ }).click();
    await timeZone.getByText('Sydney', { exact: true }).waitFor();
    await attendee.getByRole('listbox', { name: 'Hour', exact: true }).waitFor();
    assert.equal(await attendee.getByText('30 minutes', { exact: true }).count(), 0);
    await attendee.evaluate(() => {
      window.bookingNotes = [];
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (...args) {
        window.bookingNotes.push(this.frequency.value);
        return start.apply(this, args);
      };
    });
    assert.equal(await attendee.getByRole('button', { name: 'Booking sounds' }).count(), 0);
    await attendee.getByRole('button', { name: 'Next month' }).click();
    const dates = attendee.getByRole('group', { name: 'Available dates' });
    await dates
      .getByRole('button', { name: /^Saturday,/ })
      .first()
      .click();
    await dates
      .getByRole('button', { name: /^Sunday,/ })
      .first()
      .click();
    const hourWheel = attendee.getByRole('listbox', { name: 'Hour' });
    const nextHour = hourWheel.getByRole('option').nth(1);
    await nextHour.waitFor();
    await hourWheel.evaluate((node) => {
      node.scrollTop = node.firstElementChild.offsetHeight;
    });
    await waitFor(() => attendee.evaluate(() => window.bookingNotes.includes(392)));
    assert.equal(await nextHour.getAttribute('aria-selected'), 'true');
    assert.ok(
      await attendee.evaluate(
        () => window.bookingNotes.filter((note) => Math.abs(note - 587.33) < 0.01).length >= 2,
      ),
    );
    await hourWheel.press('ArrowDown');
    const useTime = attendee.getByRole('button', { name: /^Use \d{2}:\d{2} [AP]M/ });
    const typedTime = (await useTime.innerText()).replace(/^Use /, '').trim();
    const timeInput = attendee.getByRole('textbox', { name: 'Type a time' });
    await timeInput.fill('25:99');
    await attendee.getByText(/^Enter an available time/).waitFor();
    assert.equal(await useTime.isEnabled(), false);
    await timeInput.fill(typedTime);
    await attendee.getByText('Add a short note', { exact: true }).click();
    await attendee.getByLabel('Note for the host').fill('Bring the rollout plan.');
    await useTime.click();
    await waitFor(() => attendee.evaluate(() => window.bookingNotes.includes(659.25)));
    await attendee.getByRole('button', { name: 'Sign in to book' }).click();
    const login = attendee.getByRole('dialog', { name: 'Welcome back' });
    await login.getByLabel('Username', { exact: true }).fill('guest' + id);
    await login.getByLabel('Password', { exact: true }).fill(password);
    await login.getByRole('button', { name: 'Sign in', exact: true }).click();
    assert.equal(
      await attendee.getByLabel('Note for the host').inputValue(),
      'Bring the rollout plan.',
    );
    await attendee.getByRole('button', { name: 'Confirm booking' }).click();
    const celebration = attendee.locator('[data-booking-celebration]');
    await celebration.waitFor();
    assert.equal(await celebration.getAttribute('aria-hidden'), 'true');
    await attendee.getByText('Added to both Playground Meet calendars.').waitFor();
    await attendee.getByText('Hosted by Studio host').waitFor();
    const home = attendee.getByRole('link', { name: 'Go to home', exact: true });
    assert.equal(await home.getAttribute('href'), '/');
    await attendee.getByText('Returning home in 3 seconds.', { exact: true }).waitFor();
    const receiptUrl = attendee.url();
    await attendee.waitForURL((url) => url.pathname === '/', { timeout: 10000 });
    await attendee.goto(receiptUrl);
    await attendee.getByText('Added to both Playground Meet calendars.').waitFor();
    assert.equal(await celebration.count(), 0);
    assert.equal(
      await attendee.getByText('Returning home in 3 seconds.', { exact: true }).count(),
      0,
    );
    const guestSchedule = await workspace(inviteContext);
    const hostSchedule = await workspace(alpha);
    const scheduledLink = hostSchedule.events.find((entry) => entry.title === 'Project kickoff');
    assert.ok(scheduledLink);
    assert.equal(scheduledLink.minutes, 60);
    assert.equal(scheduledLink.guestNote, 'Bring the rollout plan.');
    assert.equal(
      guestSchedule.events.find((entry) => entry.id === scheduledLink.id)?.answer,
      'accepted',
    );
    assert.equal(guestSchedule.events.find((entry) => entry.id === scheduledLink.id)?.minutes, 60);
    assert.ok(hostSchedule.notices.some((notice) => notice.room === scheduledLink.id));
    assert.ok(guestSchedule.notices.some((notice) => notice.room === scheduledLink.id));
    await attendee.goto(inviteUrl);
    await attendee.getByRole('heading', { name: 'Meeting already booked' }).waitFor();
  } finally {
    await inviteContext.close();
  }
  await a.goto(base + '/schedule/booking');
  await schedule.getByRole('heading', { name: 'Weekly availability' }).waitFor();
  assert.equal(
    await schedule
      .getByRole('group', { name: 'Working days' })
      .getByRole('button', { pressed: true })
      .count(),
    7,
  );
  assert.equal(await schedule.getByLabel('From', { exact: true }).inputValue(), '00:00');
  assert.equal(await schedule.getByLabel('Until', { exact: true }).inputValue(), '00:00');
  assert.ok(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await a.goto(base + '/schedule?new=1');
  assert.equal(new URL(a.url()).pathname, '/');
  await a.getByLabel('Meeting title', { exact: true }).fill('Studio review');
  const tomorrow = new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10);
  await a.getByLabel('Date', { exact: true }).fill(tomorrow);
  await a.getByLabel('Start time').fill('13:30');
  await a.getByLabel('Invite people').fill('@guest' + id + ', outside@example.test');
  await a
    .getByRole('dialog')
    .getByRole('button', { name: 'Schedule meeting', exact: true })
    .click();
  const review = a.getByRole('dialog', { name: 'Studio review' });
  await review.waitFor();
  const event = (await workspace(alpha)).events.find((e) => e.title === 'Studio review');
  assert.ok(event?.id);
  await b.goto(base + '/schedule/invitations');
  await b.getByRole('button', { name: /^Studio review/ }).click();
  await b.getByRole('button', { name: 'Accept', exact: true }).click();
  await waitFor(async () =>
    (await workspace(alpha)).events
      .find((item) => item.id === event.id)
      ?.invites.some((i) => i.response === 'accepted'),
  );
  await b.getByRole('button', { name: 'Close dialog' }).click();
  await b
    .getByRole('group', { name: 'Meeting views' })
    .getByRole('button', { name: 'Calendar' })
    .click();
  const calendarView = b.getByRole('combobox', { name: 'Calendar view' });
  for (const name of ['Day', 'Week']) {
    await calendarView.click();
    await b.getByRole('option', { name, exact: true }).click();
    assert.equal(await calendarView.textContent(), name);
  }
  await calendarView.press('Home');
  await calendarView.press('Enter');
  assert.equal(await calendarView.textContent(), 'Month');
  await calendarView.press('Enter');
  await calendarView.press('Escape');
  assert.equal(await calendarView.getAttribute('aria-expanded'), 'false');
  await a.reload();
  await a.goto(base + '/schedule?event=' + event.id);
  await review.getByText('Accepted', { exact: true }).waitFor();
  await review.getByText('Share or export').click();
  await waitFor(() =>
    review
      .locator('.cal-share-actions img')
      .evaluateAll(
        (icons) =>
          icons.length === 4 && icons.every((icon) => icon.complete && icon.naturalWidth > 0),
      ),
  );
  const download = a.waitForEvent('download');
  await review.getByRole('button', { name: 'Apple Calendar / ICS' }).click();
  assert.equal((await download).suggestedFilename(), event.id + '.ics');
  await review.getByText('Private notes', { exact: true }).click();
  await review.getByRole('textbox', { name: 'Private notes' }).fill('Private rehearsal notes');
  await review.getByRole('button', { name: 'Save notes' }).click();
  await review.getByText('Notes saved.', { exact: true }).waitFor();
  assert.equal(
    (await workspace(alpha)).events.find((item) => item.id === event.id).note,
    'Private rehearsal notes',
  );
  assert.equal((await workspace(beta)).events.find((item) => item.id === event.id).note, '');
  await review.getByRole('button', { name: 'Cancel meeting', exact: true }).click();
  await review.getByRole('button', { name: 'Keep meeting' }).click();
  assert.equal(await review.getByRole('button', { name: 'Confirm cancellation' }).count(), 0);
  const join = review.getByRole('link', { name: 'Join meeting' });
  assert.equal(await join.getAttribute('href'), '/playground-meet/' + event.id);
  const room = await alpha.newPage();
  await room.goto(base + (await join.getAttribute('href')));
  await room.getByRole('heading', { name: /Join the meeting/ }).waitFor();
  await room.close();
  const prof = (await workspace(alpha)).profile;
  await call('profile', {
    profile: {
      ...prof,
      name: 'Studio host',
      published: true,
      buffer: 10,
      days: [1, 2, 3, 4, 5, 6, 7],
      zone: 'Australia/Sydney',
    },
  });
  await a.goto(base + '/schedule/booking');
  await a.getByRole('heading', { name: 'Weekly availability' }).waitFor();
  for (const label of ['Public booking page', 'Meeting types', 'Booking rules']) {
    assert.equal(await a.getByText(label, { exact: true }).count(), 0);
  }
  await a.getByLabel('From', { exact: true }).fill('10:00');
  await a.getByLabel('Until', { exact: true }).fill('17:00');
  await a.getByRole('button', { name: 'Save availability' }).click();
  await a.getByText('Availability saved.', { exact: true }).waitFor();
  const savedProfile = await workspace(alpha);
  assert.equal(savedProfile.profile.open, '10:00');
  assert.equal(savedProfile.profile.close, '17:00');
  assert.equal(savedProfile.profile.published, true);
  assert.equal(savedProfile.profile.buffer, 10);
  assert.deepEqual(savedProfile.profile.types, prof.types);
  const publicPage = await external.newPage();
  await publicPage.emulateMedia({ reducedMotion: 'reduce' });
  await publicPage.setViewportSize({ width: 390, height: 844 });
  await publicPage.goto(base + '/book/' + encodeURIComponent(savedProfile.handle));
  await publicPage.getByRole('heading', { name: 'Meet with Studio host' }).waitFor();
  await publicPage.getByRole('button', { name: 'Next month' }).click();
  await publicPage
    .getByRole('group', { name: 'Available dates' })
    .locator('button:enabled')
    .last()
    .click();
  assert.ok(await publicPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await publicPage.getByRole('button', { name: /^Use \d{2}:\d{2} [AP]M/ }).click();
  await publicPage.getByLabel('Your name').fill('External guest');
  await publicPage.getByLabel('Email', { exact: true }).fill('guest@example.test');
  await publicPage.getByText('Add a short note', { exact: true }).click();
  await publicPage.getByLabel('Note for the host').fill('Bring the studio agenda.');
  await publicPage.getByRole('button', { name: 'Confirm booking' }).click();
  await publicPage.waitForURL('**/reservation#*');
  await publicPage.getByRole('button', { name: 'Stay here', exact: true }).click();
  await publicPage.getByText('Automatic return paused.', { exact: true }).waitFor();
  await publicPage.getByRole('link', { name: 'Open meeting' }).waitFor();
  assert.equal(await publicPage.locator('[data-booking-celebration]').count(), 0);
  await publicPage.getByText('Bring the studio agenda.').waitFor();
  const hostAfterBooking = await workspace(alpha);
  assert.ok(hostAfterBooking.events.some((item) => item.guestNote === 'Bring the studio agenda.'));
  assert.ok(
    hostAfterBooking.notices.some((notice) =>
      notice.message.includes('Booking confirmed · External guest'),
    ),
  );
  await a.goto(base + '/schedule/upcoming');
  await openMeetingSection('History');
  await a.locator('#recent').waitFor();
  assert.equal(await schedule.getByRole('button', { name: 'Notifications' }).count(), 0);
  await a.getByRole('banner').getByRole('button', { name: 'Notifications' }).click();
  await a.getByText('Reminder preferences', { exact: true }).click();
  await a.evaluate(() => {
    const orig = AudioNode.prototype.connect,
      start = OscillatorNode.prototype.start,
      stop = OscillatorNode.prototype.stop;
    window.calendarAudioTest = { last: 0, frequencies: [] };
    OscillatorNode.prototype.start = function (...args) {
      window.calendarAudioTest.frequencies.push(this.frequency.value);
      return start.apply(this, args);
    };
    AudioNode.prototype.connect = function (dest, ...rest) {
      if (dest instanceof AudioDestinationNode) {
        const analyser = this.context.createAnalyser();
        orig.call(this, analyser);
        window.calendarAudioTest.analyser = analyser;
      }
      return orig.call(this, dest, ...rest);
    };
    OscillatorNode.prototype.stop = function (t) {
      window.calendarAudioTest.last = Math.max(
        window.calendarAudioTest.last,
        t - this.context.currentTime,
      );
      return stop.call(this, t);
    };
  });
  await a.getByRole('button', { name: 'Preview', exact: true }).click();
  assert.ok(
    await a.evaluate(
      () => window.calendarAudioTest.last > 9.7 && window.calendarAudioTest.last < 10.1,
    ),
  );
  const peak = () =>
    a.evaluate(() => {
      const an = window.calendarAudioTest.analyser;
      if (!an) return 0;
      const samples = new Float32Array(an.fftSize);
      an.getFloatTimeDomainData(samples);
      return samples.reduce((s, x) => Math.max(s, Math.abs(x)), 0);
    });
  await waitFor(async () => (await peak()) > 0.001);
  await a.getByRole('button', { name: 'Stop', exact: true }).click();
  await waitFor(async () => (await peak()) < 0.0001);
  const sound = a.getByRole('combobox', { name: 'Alert sound' });
  for (const [option, hz] of [
    ['Twin bell', 659.25],
    ['Digital alarm', 784],
    ['Morning rise', 392],
  ]) {
    await sound.click();
    await a.getByRole('option', { name: option, exact: true }).click();
    await a.evaluate(() => {
      window.calendarAudioTest.frequencies = [];
    });
    await a.getByRole('button', { name: 'Preview', exact: true }).click();
    await waitFor(async () => (await peak()) > 0.001);
    assert.equal(await a.evaluate(() => window.calendarAudioTest.frequencies[0]), hz);
    await a.getByRole('button', { name: 'Stop', exact: true }).click();
  }
  await a.getByRole('button', { name: 'Save preferences' }).click();
  await a.getByText('Preferences saved.', { exact: true }).waitFor();
  assert.equal((await workspace(alpha)).preferences.sound, 'rise');
  const feed = await alpha.request.get(base + '/api/schedule?feed=1');
  assert.equal((await feed.json()).prefs.sound, 'rise');
  await a.getByRole('button', { name: 'Preview', exact: true }).click();
  await waitFor(async () => (await peak()) > 0.001);
  await a.getByText('Reminder preferences', { exact: true }).click();
  await waitFor(async () => (await peak()) < 0.0001);
  await a.getByRole('button', { name: 'Close dialog' }).click();
  const second = await alpha.newPage();
  await second.goto(base + '/schedule');
  await call('create', {
    title: 'Reminder check',
    start: Date.now() + 55000,
    minutes: 5,
    zone: 'UTC',
    reminders: [1],
  });
  await Promise.all([a.reload(), second.reload()]);
  await waitFor(
    async () =>
      (await a.locator('.cal-incoming').count()) +
        (await second.locator('.cal-incoming').count()) ===
      1,
  );
  const alerted = (await a.locator('.cal-incoming').count()) ? a : second;
  await alerted.getByLabel('Dismiss reminder').click();
  assert.equal(
    (await workspace(alpha)).notices.filter((n) => n.message.includes('In 1 min · Reminder check'))
      .length,
    1,
  );
  await a.setViewportSize({ width: 390, height: 844 });
  await a.goto(base + '/schedule');
  await a.getByRole('combobox', { name: 'Calendar view' }).waitFor();
  assert.ok(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await a.goto(base + '/');
  await views.getByRole('button', { name: 'Invitations' }).waitFor();
  assert.deepEqual(await views.getByRole('button').allTextContents(), [
    'Meetings',
    'Calendar',
    'Invitations',
  ]);
  assert.equal(
    await views.getByRole('button', { name: 'Calendar' }).getAttribute('aria-pressed'),
    'true',
  );
  await openMeetingSection('Upcoming');
  await schedule.getByRole('button', { name: /^Studio review/ }).waitFor();
  await openMeetingSection('History');
  await a.locator('#recent').waitFor();
  const recentResponse = await alpha.request.get(base + '/api/meetings?status=recent');
  assert.ok(recentResponse.ok());
  assert.ok(!(await recentResponse.json()).meetings.some((meeting) => meeting.id === event.id));
  await views.getByRole('button', { name: 'Calendar' }).click();
  await schedule.getByRole('combobox', { name: 'Calendar view' }).waitFor();
  const scheduled = schedule.getByRole('button', { name: /^Studio review.*Scheduled$/ });
  if (!(await scheduled.count()))
    await schedule.getByRole('button', { name: 'Next period' }).click();
  await scheduled.waitFor();
  assert.equal(await scheduled.getAttribute('data-status'), 'scheduled');
  await scheduled.click();
  assert.equal(await scheduled.getAttribute('aria-pressed'), 'true');
  const preview = schedule.locator('.cal-selection');
  await preview.getByRole('status').filter({ hasText: 'Studio review' }).waitFor();
  assert.equal(await preview.getAttribute('data-status'), 'scheduled');
  await preview.getByText('Scheduled', { exact: true }).waitFor();
  assert.ok(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await preview.getByRole('button', { name: 'Meeting details' }).click();
  await schedule.getByRole('dialog').getByRole('heading', { name: 'Studio review' }).waitFor();
  await a.keyboard.press('Escape');
  await preview.getByRole('button', { name: 'Close meeting preview' }).click();
  assert.equal(await scheduled.getAttribute('aria-pressed'), 'false');
  await call('edit', {
    ...event,
    id: event.id,
    title: 'Updated studio review',
    start: event.start + 60000,
    version: event.version,
    zone: 'UTC',
    invites: [],
  });
  await a.evaluate(() => window.dispatchEvent(new Event('calendar-updated')));
  const updated = schedule.getByRole('button', { name: /^Updated studio review.*Scheduled$/ });
  await updated.click();
  await preview.getByRole('button', { name: 'Cancel meeting', exact: true }).click();
  const updatedReview = a.getByRole('dialog', { name: 'Updated studio review' });
  await updatedReview.getByRole('button', { name: 'Confirm cancellation' }).click();
  await updatedReview.getByText('Meeting cancelled and removed from your calendar.').waitFor();
  await updatedReview.getByRole('button', { name: 'Close dialog' }).click();
  await schedule
    .getByRole('button', { name: /^Updated studio review/ })
    .waitFor({ state: 'detached' });
  assert.equal((await workspace(alpha)).events.find((e) => e.id === event.id).calendarHidden, true);
  const recipientEvent = (await workspace(beta)).events.find((e) => e.id === event.id);
  assert.equal(recipientEvent.info.cancelled, true);
  assert.equal(recipientEvent.calendarHidden, false);
  await b.goto(base + '/');
  const recipientCalendar = b.getByRole('region', { name: 'Schedule' });
  await recipientCalendar.getByRole('combobox', { name: 'Calendar view' }).waitFor();
  const cancelled = recipientCalendar.getByRole('button', {
    name: /^Updated studio review.*Cancelled$/,
  });
  const advanceRecipientCalendar = !(await cancelled.count());
  if (advanceRecipientCalendar)
    await recipientCalendar.getByRole('button', { name: 'Next period' }).click();
  await cancelled.waitFor();
  assert.equal(await cancelled.getAttribute('data-status'), 'cancelled');
  await cancelled.click();
  await recipientCalendar.getByRole('button', { name: 'Remove from calendar' }).click();
  await cancelled.waitFor({ state: 'detached' });
  assert.equal((await workspace(beta)).events.find((e) => e.id === event.id).calendarHidden, true);
  await b.reload();
  await recipientCalendar.getByRole('combobox', { name: 'Calendar view' }).waitFor();
  if (advanceRecipientCalendar)
    await recipientCalendar.getByRole('button', { name: 'Next period' }).click();
  assert.equal(await cancelled.count(), 0);
  await a.getByRole('banner').getByRole('button', { name: 'planner', exact: true }).click();
  await account.getByRole('button', { name: 'Sign out', exact: true }).click();
  await account.waitFor({ state: 'hidden' });
  await a.getByRole('banner').getByRole('button', { name: 'Sign in', exact: true }).waitFor();
  assert.equal((await alpha.request.get(base + '/api/schedule')).status(), 401);
  console.log(
    'PASS browser scheduling, RSVP, private calendar, calendar views, room prejoin, ICS, external booking, reminders, mobile layout, rescheduling, cancellation and personal calendar removal',
  );
} finally {
  await browser.close();
}
